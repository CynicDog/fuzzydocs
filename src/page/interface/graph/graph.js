// SPDX-License-Identifier: Apache-2.0
// The graph, in three shapes the toolbar switches between, every node moving to its new place over half a second, as a
// D3 transition does:
// - Network: a force layout; topics and folders, either or both, as rounded outlines behind their nodes. Groups are
//   kept apart.
// - Tree (D3's indented tree with an arc diagram): every folder and file a row, indented by depth, each file with its
//   heaviest words; relations as arcs along a rail on the left; a folder row folds and unfolds.
// - Radial (D3's hierarchical edge bundling): files on a circle grouped by topic, by folder, or by topic and then
//   folder, relations bundled through the groups they are in.
// In every shape a node is its family's colour (Word sky, Excel green, PowerPoint carrot, text violet, CSV/TSV amber)
// with its type's letter once large enough, sized by how related it is; an edge is coloured from one end's family to
// the other's, wider and stronger the more alike; a near copy dashed, a link with an arrow. Hovering or selecting a
// document brings it and its neighbours forward and puts the word each edge is most about on it; hovering an edge says
// why the two are related. Labels are a budget, none over another. A dot grid, a floating toolbar, the legend and a
// minimap; under it, how alike two documents must be and how many links each keeps. Dragging empty space pans, the
// wheel zooms (scrolls, in the tree, which moves only up and down). Nothing is dragged about but the view.
// With the graph focused, the arrow keys go from the selected document to its neighbours, Esc clears, + and - zoom, 0
// fits. The network can be seen in 3D (graph3d.js), turned by a drag. The tree's levels are the folders, or, while the
// side panel shows the business terms, each document's strongest term under its subject area and subject.

import { basisPath, bundlePoints, communities, createLayout, groupCircles, layoutReheat, layoutRun, layoutStep, radialLayout, railArc, setCompact, setGroups, TREE_INDENT, TREE_LEFT, TREE_RAIL, TREE_ROW, treeLayout } from "../../domain/graph/index.js";
import { termsOf } from "../../domain/text/index.js";
import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc, familyClass, folderOf, termDocs } from "../app/index.js";
import { createGraph3d } from "./graph3d.js";
import { drawRoundHull } from "./hulls.js";

const FAMILY_VAR = { word: "--doc-word", excel: "--doc-excel", powerpoint: "--doc-ppt", pdf: "--doc-pdf", sql: "--doc-sql", chat: "--doc-chat", image: "--doc-image", text: "--doc-text", data: "--doc-data", none: "--doc-none" };
const GLYPH = { word: "W", excel: "X", powerpoint: "P", pdf: "A", sql: "Q", chat: "✦", image: "▣", text: "T", data: "▦", none: "" };
const FRAME_BUDGET = 6;
const R_MIN = 5, R_MAX = 12.5;
const EASE_MS = 180, FLY_MS = 380, SHAPE_MS = 520, BORN_MS = 420, PULSE_MS = 900;
const LABEL_TOP = 30;
/* the most links drawn in a frame behind the lit ones, the strongest in view first, and the most lit ones */
const EDGE_BUDGET = 2500, LIT_BUDGET = 900;
/* behind the lit ones, each document's strongest few links only: with thousands of documents and no cap on links,
   every link drawn is ink without meaning; in the tree and on the circle, where long links pile up, fewer still */
const BACK_PER_NODE = 3, BACK_PER_ROW = 2;
/* a selected document lights its strongest few neighbours, not all: the popup's Related lists every one */
const FOCUS_NEIGHBOURS = 12;
/* lit at once by a keyword, a search or a group: each document lights its strongest few links among them, one in the
   tree and on the circle, where long links pile into a wall; and only so many in all */
const LIT_PER_NODE = 3, LIT_PER_ROW = 1, LIT_MANY = 240, LIT_MANY_ROWS = 60;
const SANS = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';

/** A colour as [r, g, b] from "#rrggbb" or "rgb(...)". */
function rgbOf(s) {
  const t = String(s).trim();
  if (t.startsWith("#")) {
    const h = t.length === 4 ? t.slice(1).split("").map((c) => c + c).join("") : t.slice(1, 7);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const m = t.match(/\d+(\.\d+)?/g);
  return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
}
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const easeOutBack = (u) => 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2);

/** The point at t of a cubic Bézier. */
function cubicAt(t, a, b, c, d) {
  const s = 1 - t;
  return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d;
}

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ min: number, k: number }} values the settings, of which the graph's foot shows and sets two
 */
export function mountGraph(app, values) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("graph"));
  const ctx = canvas.getContext("2d");
  const mini = /** @type {HTMLCanvasElement} */ (document.getElementById("gmini"));
  const mctx = mini.getContext("2d");
  const tip = document.getElementById("gtip"), note = document.getElementById("gnote"), empty = document.getElementById("gempty");
  const legend = document.getElementById("glegend"), clearBtn = document.getElementById("gclear");
  const groupsSeg = document.getElementById("ggroups"), groupsLabel = document.getElementById("ggroupslbl"), tune = document.getElementById("gtune"), labelsBtn = document.getElementById("glabels"), compactBtn = document.getElementById("gcompact"), shapeSeg = document.getElementById("gshape"), dimsSeg = document.getElementById("gdims");
  const live = document.createElement("div");
  live.className = "sr";
  live.setAttribute("aria-live", "polite");
  canvas.after(live);

  let L = null, radius = new Float32Array(0), importance = new Float32Array(0), rank = [], rankAt = new Int32Array(0);
  let alpha = new Float32Array(0), alphaTo = new Float32Array(0);
  /* where each node is drawn: the layout's place in Network, the tree's or the circle's in the others */
  let px = new Float64Array(0), py = new Float64Array(0), hidden = new Uint8Array(0);
  let colours = {}, rgb = {}, dark = false;
  let view = { k: 1, tx: 0, ty: 0 }, size = { w: 0, h: 0, dpr: 1 };
  let hover = -1, hoverEdge = null, frame = 0, follow = true, cycle = -1, active = null, flight = null, lastT = 0;
  /* topics and folders are grouped by independently; with both, folders are groups within topics; both remembered */
  const groupsKept = String(values.groups ?? "topics").split(",");
  const groupBy = { topics: groupsKept.includes("topics"), folders: groupsKept.includes("folders") };
  let topicOf = new Int32Array(0), topicNames = [], dirOf = new Int32Array(0), dirNames = [], showLabels = true, compact = false;
  let shape = ["network", "tree", "radial"].includes(values.shape) ? values.shape : "network", tree = null, radial = null, bundles = new Map(), tween = null, born = 0;
  /* the tree's folded rows, by what its levels are: the folders, or the business terms (while the side panel shows them) */
  const foldedBy = { folders: new Set(), terms: new Set() };
  let treeBy = "folders", folded = foldedBy.folders, termTree = null;
  /* the network in 2D or 3D, remembered */
  let dims = values.dims === "3d" ? "3d" : "2d", g3 = null;
  const is3d = () => shape === "network" && !!g3 && g3.on();
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const readColours = () => {
    const cs = getComputedStyle(document.documentElement);
    const v = (name) => cs.getPropertyValue(name).trim();
    colours = { ...Object.fromEntries(Object.entries(FAMILY_VAR).map(([f, n]) => [f, v(n)])), edge: v("--edge"), accent: v("--accent"), bg: v("--bg"), panel: v("--panel"), ink: v("--ink"), dim: v("--dim"), faint: v("--faint"), mark: v("--mark"), grid: v("--grid"), line: v("--line") };
    rgb = Object.fromEntries(Object.entries(colours).map(([k, c]) => [k, rgbOf(c)]));
    dark = (rgb.bg[0] + rgb.bg[1] + rgb.bg[2]) / 3 < 100;
  };
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    size = { w: r.width, h: r.height, dpr: window.devicePixelRatio || 1 };
    canvas.width = Math.max(1, Math.round(r.width * size.dpr));
    canvas.height = Math.max(1, Math.round(r.height * size.dpr));
    if (!(follow && fit(false))) request();
  };
  const toScreen = (i) => [px[i] * view.k + view.tx, py[i] * view.k + view.ty];
  const toWorld = (sx, sy) => [(sx - view.tx) / view.k, (sy - view.ty) / view.k];
  const w2s = (x, y) => [x * view.k + view.tx, y * view.k + view.ty];
  /* which documents the filters show, kept as an array: the frame asks it for every node and link */
  let vis = new Uint8Array(0);
  const refreshVisible = () => { vis = app.corpus ? Uint8Array.from(app.corpus.docs, (_d, i) => (app.visible(i) ? 1 : 0)) : new Uint8Array(0); };
  const shown = (i) => vis[i] === 1 && !hidden[i];
  /* the links strongest first, so a frame that cannot draw them all draws the ones that matter; and those it drew, with
     their paths, for the pointer to find */
  let edgeOrder = [], drawnEdges = [];
  /** the document picked last, and when: its ring widens for PULSE_MS */
  let pulse = null;
  /* a node grows in when a folder is read, the most related first */
  const grow = (i) => {
    if (!born) return 1;
    const u = (performance.now() - born - Math.min(600, rankAt[i] * 4)) / BORN_MS;
    return u <= 0 ? 0 : u >= 1 ? 1 : Math.max(0, easeOutBack(u));
  };
  const screenR = (i) => Math.max(2.5, radius[i] * Math.min(1.7, Math.max(0.6, Math.sqrt(view.k)))) * grow(i);

  /* where every node is meant to be in the current shape */
  const targetOf = () => {
    if (shape === "tree" && tree) return { x: tree.x, y: tree.y, hidden: tree.hidden };
    if (shape === "radial" && radial) return { x: radial.x, y: radial.y, hidden: radial.hidden };
    return { x: L.x, y: L.y, hidden: new Uint8Array(L.n) };
  };
  /** Moves every node toward its place in the current shape: at once, or eased over SHAPE_MS. */
  const reshape = (animate) => {
    if (!L) return;
    const t = targetOf();
    hidden = t.hidden;
    if (!animate || reduced()) { tween = null; px = Float64Array.from(t.x); py = Float64Array.from(t.y); }
    else tween = { fx: Float64Array.from(px), fy: Float64Array.from(py), t0: performance.now() };
    request();
  };
  const placeNodes = () => {
    if (!L) return;
    const t = targetOf();
    if (tween) {
      const u = Math.min(1, (performance.now() - tween.t0) / SHAPE_MS), e = easeInOut(u);
      for (let i = 0; i < L.n; i++) { px[i] = tween.fx[i] + (t.x[i] - tween.fx[i]) * e; py[i] = tween.fy[i] + (t.y[i] - tween.fy[i]) * e; }
      if (u >= 1) tween = null;
    } else if (shape === "network") { px.set(L.x); py.set(L.y); }
  };

  /** The world box of what is shown, with room for the tree's labels and arcs and the circle's labels. */
  const boxOf = (ids) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, any = false;
    const t = targetOf();
    for (const i of ids || [...Array(L.n).keys()]) {
      if (!app.visible(i) || t.hidden[i]) continue;
      any = true;
      x0 = Math.min(x0, t.x[i] - radius[i]); x1 = Math.max(x1, t.x[i] + radius[i]);
      y0 = Math.min(y0, t.y[i] - radius[i]); y1 = Math.max(y1, t.y[i] + radius[i]);
    }
    if (shape === "tree" && tree && !ids) {
      for (const r of tree.rows) { y0 = Math.min(y0, r.y - TREE_ROW / 2); y1 = Math.max(y1, r.y + TREE_ROW / 2); x1 = Math.max(x1, TREE_LEFT + r.depth * TREE_INDENT); }
      any = any || tree.rows.length > 0;
      x0 = Math.min(x0, TREE_RAIL - Math.min(260, (y1 - y0) * 0.55 + 10) * 0.75);
      x1 += 420;
    } else if (shape === "radial" && radial) {
      const pad = radial.radius * 0.45 + 60;
      x0 -= pad; x1 += pad; y0 -= pad * 0.5; y1 += pad * 0.5;
    }
    return any ? { x0, y0, x1, y1 } : null;
  };
  /** The view that frames `ids` (all shown nodes when null); null when there is nothing to frame. */
  /* how much of the canvas's right side the popup covers, in px (0 when it is closed) */
  const coveredRight = () => {
    const r = document.getElementById("reader");
    if (!r || r.hidden || getComputedStyle(r).display === "none") return 0;
    const a = r.getBoundingClientRect(), c = canvas.getBoundingClientRect();
    if (!a.width || a.left >= c.right || a.right <= c.left) return 0;
    return Math.max(0, Math.min(c.right, a.right) - Math.max(c.left, a.left) + 16);
  };
  const frameOf = (ids, maxK = 4) => {
    if (!L || !L.n || !size.w || !size.h) return null;
    const b = boxOf(ids);
    if (!b) return null;
    const pad = 60, w = ids ? Math.max(size.w * 0.4, size.w - coveredRight()) : size.w;
    let k = Math.min(maxK, Math.max(0.05, Math.min((w - pad * 2) / Math.max(1, b.x1 - b.x0), (size.h - pad * 2) / Math.max(1, b.y1 - b.y0))));
    /* a long tree is read from its top, at a size its rows can be read at */
    if (shape === "tree" && !ids) k = Math.max(k, Math.min(1, (size.w - pad * 2) / Math.max(1, b.x1 - b.x0)));
    const ty = shape === "tree" && !ids && (b.y1 - b.y0) * k > size.h - pad * 2 ? pad - b.y0 * k : size.h / 2 - ((b.y0 + b.y1) / 2) * k;
    return { k, tx: shape === "tree" && tree ? treeTx(k) : w / 2 - ((b.x0 + b.x1) / 2) * k, ty };
  };
  /* the tree moves only up and down: across, it sits a little left of the middle (the popup is at the top right), or
     at its left edge when it is wider than the view; up and down, it stops at its first and last rows */
  const treeTx = (k) => {
    const b = boxOf(null), pad = 60;
    if (!b) return view.tx;
    return Math.max(pad - b.x0 * k, size.w * 0.38 - ((b.x0 + b.x1) / 2) * k);
  };
  const treeTy = (ty, k) => {
    const b = boxOf(null), pad = 60;
    if (!b) return ty;
    const top = pad - b.y0 * k, bottom = size.h - pad - b.y1 * k;
    return bottom >= top ? top : Math.min(top, Math.max(bottom, ty));
  };
  function fit(animate = true) {
    if (is3d()) return g3.fit(animate);
    const to = frameOf(null);
    if (!to) return false;
    fly(to, animate);
    return true;
  }
  function fly(to, animate) {
    if (!animate || reduced()) { view = to; flight = null; request(); return; }
    flight = { from: { ...view }, to, t0: performance.now() };
    request();
  }

  /* what is lit: what a search or a keyword matches (and the edges among them), else the selected document and its
     neighbours; hovering only names a node, it lights nothing */
  const activeSet = () => {
    const c = app.corpus;
    if (!c) return null;
    if (app.state.link) return new Set([app.state.link.a, app.state.link.b]);
    if (app.state.group && app.state.linkWord) {
      /* a word of the group: the ends of its links that share it */
      const g = new Set(app.state.group.members), w = app.state.linkWord, out = new Set();
      for (const e of c.edges) if (g.has(e.a) && g.has(e.b) && e.why.includes(w)) { out.add(e.a); out.add(e.b); }
      return out;
    }
    if (app.state.group) return new Set(app.state.group.members);
    if (app.state.matches) return new Set([...app.state.matches, ...(app.state.selected >= 0 ? [app.state.selected] : [])]);
    const at = app.state.selected;
    if (at < 0) return null;
    return new Set([at, ...c.neighbours(at).slice(0, FOCUS_NEIGHBOURS).map((x) => x.doc)]);
  };
  const retarget = () => {
    if (!L) return;
    active = activeSet();
    const m = app.state.matches;
    for (let i = 0; i < L.n; i++) alphaTo[i] = active ? (active.has(i) ? 1 : m ? 0.12 : 0.1) : 1;
    if (reduced()) alpha.set(alphaTo);
    request();
  };

  const request = () => { if (!frame) frame = requestAnimationFrame(tick); };
  function tick(t) {
    frame = 0;
    if (!L) { draw(); return; }
    let moving = false;
    const t0 = performance.now();
    if (shape === "network" && (L.alpha >= 0.001 || L.alphaTarget > 0)) {
      do moving = layoutStep(L);
      while (moving && performance.now() - t0 < FRAME_BUDGET);
    }
    placeNodes();
    if (follow && moving) {
      if (is3d()) g3.fit(false);
      else { const to = frameOf(null); if (to) view = to; }
    }
    const busy3 = is3d() && g3.step(performance.now());
    const dt = lastT ? Math.min(64, t - lastT) : 16;
    lastT = t;
    let easing = false;
    const step = Math.min(1, dt / EASE_MS);
    for (let i = 0; i < L.n; i++) {
      const d = alphaTo[i] - alpha[i];
      if (Math.abs(d) > 0.004) { alpha[i] += d * Math.max(step, 0.08); easing = true; } else alpha[i] = alphaTo[i];
    }
    if (flight) {
      const u = Math.min(1, (performance.now() - flight.t0) / FLY_MS), e = 1 - Math.pow(1 - u, 3);
      view = { k: flight.from.k + (flight.to.k - flight.from.k) * e, tx: flight.from.tx + (flight.to.tx - flight.from.tx) * e, ty: flight.from.ty + (flight.to.ty - flight.from.ty) * e };
      if (u >= 1) flight = null;
    }
    if (shape === "tree" && tree && !tween) { view.tx = treeTx(view.k); view.ty = treeTy(view.ty, view.k); }
    const growing = born && performance.now() - born < BORN_MS + 650;
    if (born && !growing) born = 0;
    draw();
    if (moving || easing || flight || tween || growing || busy3 || (pulse && performance.now() - pulse.t0 < PULSE_MS)) request();
    else lastT = 0;
  }

  function drawGrid(v = view, a = 1) {
    let gap = 24 * v.k;
    while (gap < 14) gap *= 2;
    ctx.fillStyle = colours.grid;
    ctx.globalAlpha = a;
    const ox = ((v.tx % gap) + gap) % gap, oy = ((v.ty % gap) + gap) % gap;
    for (let x = ox; x < size.w; x += gap) for (let y = oy; y < size.h; y += gap) ctx.fillRect(x - 0.9, y - 0.9, 1.8, 1.8);
    ctx.globalAlpha = 1;
  }

  /* Network: the groups as rounded outlines: topics (named by their heaviest words) or folders filled; with both,
     each topic's folders as dashed outlines inside it */
  /* the groupings on, in order; the first is outlined and kept apart, the second outlined within it */
  const groupings = () => [
    groupBy.topics && { of: topicOf, names: topicNames },
    groupBy.folders && { of: dirOf, names: dirNames },
  ].filter(Boolean);
  const primary = () => groupings()[0] || null;
  /** Each document's group within its group: the first two groupings on, together; null with fewer. */
  const subGroups = () => {
    const [a, b] = groupings();
    if (!b) return null;
    const ids = new Map(), names = [];
    const of = Int32Array.from(a.of, (g, i) => {
      if (g < 0 || b.of[i] < 0) return -1;
      const key = g + "/" + b.of[i];
      if (!ids.has(key)) { ids.set(key, ids.size); names.push(b.names[b.of[i]]); }
      return ids.get(key);
    });
    return { of, names };
  };

  function hullsOf(of) {
    const members = new Map();
    for (let i = 0; i < L.n; i++) {
      if (!shown(i)) continue;
      const g = of[i];
      if (g < 0) continue;
      if (!members.has(g)) members.set(g, []);
      members.get(g).push(i);
    }
    return members;
  }
  function drawGroups(labels) {
    if (!L || shape !== "network" || tween) return;
    const p = primary();
    if (!p) return;
    for (const [g, ids] of hullsOf(p.of)) {
      if (ids.length < 3) continue;
      const famCount = new Map();
      for (const i of ids) famCount.set(app.corpus.docs[i].family, (famCount.get(app.corpus.docs[i].family) || 0) + 1);
      const fam = [...famCount].sort((a, b) => b[1] - a[1])[0][0];
      const faded = active ? ids.every((i) => !active.has(i)) : false;
      const margin = Math.max(...ids.map(screenR)) + 16;
      drawRoundHull(ctx, ids.map(toScreen), margin, { colour: colours[fam] || colours.edge, fill: faded ? 0.025 : dark ? 0.1 : 0.07, rim: faded ? 0.05 : 0.3 });
      const name = p.names[g];
      if (name && !faded) {
        let top = Infinity, cx = 0;
        for (const i of ids) { const [x, y] = toScreen(i); cx += x; top = Math.min(top, y); }
        labels.push({ text: name, x: cx / ids.length, y: top - margin - 10, group: true, priority: 3 });
      }
    }
    const subs = subGroups();
    if (!subs) return;
    const subName = subs.names;
    for (const [g, members] of hullsOf(subs.of)) {
      if (members.length < 2) continue;
      const faded = active ? members.every((i) => !active.has(i)) : false;
      if (faded) continue;
      const margin = Math.max(...members.map(screenR)) + 7;
      drawRoundHull(ctx, members.map(toScreen), margin, { colour: colours.dim, fill: 0, rim: 0.45 });
      if (view.k >= 0.7) {
        let bottom = -Infinity, cx = 0;
        for (const i of members) { const [x, y] = toScreen(i); cx += x; bottom = Math.max(bottom, y); }
        labels.push({ text: subName[g], x: cx / members.length, y: bottom + margin + 8, group: true, folder: true, priority: 2.2 });
      }
    }
  }

  /* each edge's path on screen, in its shape: a gentle curve, a rail arc, or a bundle */
  function edgeGeometry(e) {
    const [ax, ay] = toScreen(e.a), [bx, by] = toScreen(e.b);
    if (shape === "tree" && tree) {
      if (Math.abs(py[e.a] - py[e.b]) < 0.5) return null;
      const arc = railArc(py[e.a], py[e.b]).map((v, i) => (i % 2 ? v * view.k + view.ty : v * view.k + view.tx));
      return { kind: "cubic", p: arc, mid: [cubicAt(0.5, arc[0], arc[2], arc[4], arc[6]), cubicAt(0.5, arc[1], arc[3], arc[5], arc[7])] };
    }
    if (shape === "radial" && radial && !tween) {
      const sp = worldGeometry(e).pts.map(([x, y]) => w2s(x, y));
      return { kind: "basis", p: basisPath(sp), pts: sp, mid: sp[Math.floor(sp.length / 2)] };
    }
    const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay;
    const bend = ((e.a + e.b) % 2 ? 1 : -1) * 0.12;
    const cx = mx - dy * bend, cy = my + dx * bend;
    return { kind: "quad", p: [ax, ay, cx, cy, bx, by], mid: [0.25 * ax + 0.5 * cx + 0.25 * bx, 0.25 * ay + 0.5 * cy + 0.25 * by] };
  }
  function tracePath(g) {
    ctx.beginPath();
    if (g.kind === "quad") {
      ctx.moveTo(g.p[0], g.p[1]);
      ctx.quadraticCurveTo(g.p[2], g.p[3], g.p[4], g.p[5]);
    } else if (g.kind === "cubic") {
      ctx.moveTo(g.p[0], g.p[1]);
      ctx.bezierCurveTo(g.p[2], g.p[3], g.p[4], g.p[5], g.p[6], g.p[7]);
    } else {
      for (const c of g.p) {
        if (c[0] === "M") ctx.moveTo(c[1], c[2]);
        else if (c[0] === "L") ctx.lineTo(c[1], c[2]);
        else ctx.bezierCurveTo(c[1], c[2], c[3], c[4], c[5], c[6]);
      }
    }
  }

  /* each link's path in the graph's own units, with its box: a gentle curve, a rail arc, or a bundle (kept, as the
     circle does not move) */
  function worldGeometry(e) {
    const ax = px[e.a], ay = py[e.a], bx = px[e.b], by = py[e.b];
    if (shape === "tree" && tree) {
      if (Math.abs(ay - by) < 0.5) return null;
      const p = railArc(ay, by);
      return { kind: "cubic", p, box: [p[2], Math.min(ay, by), TREE_RAIL, Math.max(ay, by)] };
    }
    if (shape === "radial" && radial && !tween) {
      let g = bundles.get(e);
      if (!g) {
        const pts = bundlePoints(radial.chain(e.a), radial.chain(e.b));
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        g = { kind: "basis", p: basisPath(pts), pts, box: [x0, y0, x1, y1] };
        bundles.set(e, g);
      }
      return g;
    }
    const dx = bx - ax, dy = by - ay, bend = ((e.a + e.b) % 2 ? 1 : -1) * 0.12;
    const cx = (ax + bx) / 2 - dy * bend, cy = (ay + by) / 2 + dx * bend;
    return { kind: "quad", p: [ax, ay, cx, cy, bx, by], box: [Math.min(ax, bx, cx), Math.min(ay, by, cy), Math.max(ax, bx, cx), Math.max(ay, by, cy)] };
  }
  function tracePathOn(c, g) {
    if (g.kind === "quad") { c.moveTo(g.p[0], g.p[1]); c.quadraticCurveTo(g.p[2], g.p[3], g.p[4], g.p[5]); }
    else if (g.kind === "cubic") { c.moveTo(g.p[0], g.p[1]); c.bezierCurveTo(g.p[2], g.p[3], g.p[4], g.p[5], g.p[6], g.p[7]); }
    else {
      for (const m of g.p) {
        if (m[0] === "M") c.moveTo(m[1], m[2]);
        else if (m[0] === "L") c.lineTo(m[1], m[2]);
        else c.bezierCurveTo(m[1], m[2], m[3], m[4], m[5], m[6]);
      }
    }
  }
  /* lit: the hovered or picked link; among what is lit, each link, but for a selected document only its own */
  const isLit = (e) => {
    if (hoverEdge === e || app.state.link === e) return true;
    if (!active || !active.has(e.a) || !active.has(e.b)) return false;
    if (app.state.group && app.state.linkWord) return e.why.includes(app.state.linkWord);
    const sel = app.state.selected;
    return sel < 0 || !!app.state.matches || !!app.state.group || e.a === sel || e.b === sel;
  };
  const familyOf = (d) => (app.corpus.docs[d].unreadable ? "none" : app.corpus.docs[d].family);

  /* the links behind: the strongest in view, up to the budget, gathered by colour, strength and fade into a few paths,
     each stroked once, in the graph's units */
  function drawBackEdges() {
    drawnEdges = [];
    const minW = app.corpus.edgeMin || 0.15, k = view.k;
    const [wx0, wy0] = toWorld(-20, -20), [wx1, wy1] = toWorld(size.w + 20, size.h + 20);
    const buckets = new Map(), per = shape === "network" ? (vis.length > 600 ? BACK_PER_NODE - 1 : BACK_PER_NODE) : BACK_PER_ROW, drawnAt = new Uint8Array(vis.length);
    /* bundles on the circle overlap the more the more documents there are: fainter, down to a third */
    const thin = Math.max(0.35, Math.min(1, Math.sqrt(300 / Math.max(1, vis.reduce((n, v) => n + v, 0)))));
    const onScreen = (i) => { const y = py[i] * k + view.ty; return y > -20 && y < size.h + 20; };
    let n = 0;
    for (const e of edgeOrder) {
      if (!vis[e.a] || !vis[e.b]) continue;
      if (shape !== "tree" && (hidden[e.a] || hidden[e.b])) continue;
      if (isLit(e)) continue;
      /* a link is drawn for an end that has not had its few yet; in the tree, an end on screen */
      if (shape === "tree") {
        const roomA = onScreen(e.a) && drawnAt[e.a] < per, roomB = onScreen(e.b) && drawnAt[e.b] < per;
        if (!roomA && !roomB) continue;
      } else if (drawnAt[e.a] >= per && drawnAt[e.b] >= per) continue;
      if (e.kind === "similar" && e.weight < minW * 2 && k < 0.9 && shape === "network") continue;
      const fade = Math.min(alpha[e.a], alpha[e.b]) * Math.min(grow(e.a), grow(e.b));
      /* plain blending, fainter on a dark ground: added up, crossing links would burn to white */
      const a = (shape === "radial" ? (0.08 + 0.4 * e.weight) * thin : 0.07 + 0.33 * e.weight) * fade * (dark ? 0.7 : 1);
      if (a < 0.02) continue;
      const g = worldGeometry(e);
      if (!g) continue;
      const b = g.box;
      if (b[2] < wx0 || b[0] > wx1 || b[3] < wy0 || b[1] > wy1) continue;
      drawnEdges.push([e, g]);
      drawnAt[e.a]++;
      drawnAt[e.b]++;
      const fa = familyOf(e.a), fb = familyOf(e.b), qa = Math.max(1, Math.round(a * 20)), qw = Math.round(e.weight * 6);
      const key = (fa < fb ? fa + fb : fb + fa) + qa + "|" + qw + (e.kind === "same" ? "d" : "");
      let bk = buckets.get(key);
      if (!bk) {
        const ca = rgb[fa] || rgb.edge, cb = rgb[fb] || rgb.edge;
        bk = { path: new Path2D(), colour: rgba([(ca[0] + cb[0]) >> 1, (ca[1] + cb[1]) >> 1, (ca[2] + cb[2]) >> 1], qa / 20), width: shape === "radial" ? 0.4 + 0.15 * qw : 0.45 + (0.9 * qw) / 6, dash: e.kind === "same" };
        buckets.set(key, bk);
      }
      tracePathOn(bk.path, g);
      if (++n >= EDGE_BUDGET) break;
    }
    ctx.setTransform(size.dpr * k, 0, 0, size.dpr * k, size.dpr * view.tx, size.dpr * view.ty);
    for (const bk of buckets.values()) {
      ctx.strokeStyle = bk.colour;
      ctx.lineWidth = bk.width / k;
      ctx.setLineDash(bk.dash ? [5 / k, 4 / k] : []);
      ctx.stroke(bk.path);
    }
    ctx.setLineDash([]);
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
  }

  /* the lit links: the selection's, a search's, the one hovered or picked; each from one end's colour to the other's */
  let litDrawn = [];
  function drawLitEdges(pills) {
    litDrawn = [];
    if (!active && !hoverEdge && !app.state.link) return;
    /* many lit at once (a keyword, a search, a group): the selected document keeps its own few, every other document
       its strongest one or few, and in the tree only rows on screen */
    const sel = app.state.selected, many = !!active && !app.state.link && (!!app.state.matches || !!app.state.group);
    const per = shape === "network" ? LIT_PER_NODE : LIT_PER_ROW, budget = many ? (shape === "network" ? LIT_MANY : LIT_MANY_ROWS) : LIT_BUDGET;
    const litAt = new Uint8Array(vis.length), k = view.k;
    const onScreen = (i) => { const y = py[i] * k + view.ty; return y > -20 && y < size.h + 20; };
    let n = 0, own = 0;
    for (const e of edgeOrder) {
      if (!isLit(e)) continue;
      if (!vis[e.a] || !vis[e.b]) continue;
      if (shape !== "tree" && (hidden[e.a] || hidden[e.b])) continue;
      if (many && hoverEdge !== e) {
        if (sel >= 0 && (e.a === sel || e.b === sel)) {
          if (own >= FOCUS_NEIGHBOURS) continue;
          own++;
        } else {
          if (litAt[e.a] >= per || litAt[e.b] >= per) continue;
          if (shape === "tree" && !onScreen(e.a) && !onScreen(e.b)) continue;
        }
        litAt[e.a]++;
        litAt[e.b]++;
      }
      const picked = app.state.link === e;
      const fade = Math.min(alpha[e.a], alpha[e.b]) * Math.min(grow(e.a), grow(e.b));
      const a = 0.8 * fade;
      if (a < 0.02) continue;
      const wg = worldGeometry(e);
      if (!wg) continue;
      drawnEdges.push([e, wg]);
      const g = edgeGeometry(e);
      const [ax, ay] = toScreen(e.a), [bx, by] = toScreen(e.b);
      const ca = rgb[familyOf(e.a)] || rgb.edge, cb = rgb[familyOf(e.b)] || rgb.edge;
      const grad = ctx.createLinearGradient(ax, ay, bx, by);
      grad.addColorStop(0, rgba(ca, a));
      grad.addColorStop(1, rgba(cb, a));
      ctx.strokeStyle = grad;
      ctx.lineWidth = (shape === "radial" ? 0.5 + 1 * e.weight : 0.6 + 1.2 * e.weight) * 1.15 * (hoverEdge === e || picked ? 1.5 : 1);
      ctx.setLineDash(e.kind === "same" ? [5, 4] : []);
      tracePath(g);
      ctx.stroke();
      ctx.setLineDash([]);
      if (e.kind === "link" && g.kind === "quad" && (e.from === e.a || e.from === e.b)) {
        const to = e.from === e.b ? [ax, ay, e.a] : [bx, by, e.b];
        const ang = Math.atan2(to[1] - g.p[3], to[0] - g.p[2]), rr = screenR(to[2]) + 2;
        const qx = to[0] - Math.cos(ang) * rr, qy = to[1] - Math.sin(ang) * rr;
        ctx.beginPath();
        ctx.moveTo(qx, qy);
        ctx.lineTo(qx - Math.cos(ang - 0.45) * 7, qy - Math.sin(ang - 0.45) * 7);
        ctx.lineTo(qx - Math.cos(ang + 0.45) * 7, qy - Math.sin(ang + 0.45) * 7);
        ctx.closePath();
        ctx.fillStyle = rgba(e.from === e.b ? ca : cb, Math.min(1, a + 0.2));
        ctx.fill();
      }
      /* the word the edge is most about, on the selection's edges */
      if (pills && (e.why.length || e.kind === "link")) pills.push({ text: e.kind === "link" && !e.why.length ? "↔ link" : e.why[0], x: g.mid[0], y: g.mid[1], pill: true, priority: 2.5, alpha: fade, weight: e.kind === "link" ? 2 : e.weight });
      litDrawn.push(e);
      if (++n >= budget) break;
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function drawNode(i, x, y, r) {
    const doc = app.corpus.docs[i], a = alpha[i];
    const sel = i === app.state.selected, hov = i === hover, match = app.state.matches && app.state.matches.has(i) && !active;
    ctx.globalAlpha = a;
    if (doc.unreadable) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = colours.panel;
      ctx.fill();
      ctx.setLineDash([3, 2]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = colours.none;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      return;
    }
    const c = rgb[doc.family] || rgb.none;
    if (sel || hov) { ctx.shadowColor = rgba(c, 0.85); ctx.shadowBlur = sel ? 18 : 10; }
    if (match) {
      ctx.beginPath();
      ctx.arc(x, y, r + 5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb.mark, dark ? 0.55 : 0.9);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = colours[doc.family];
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = sel ? 2.5 : 1.5;
    ctx.strokeStyle = sel ? colours.ink : colours.bg;
    ctx.stroke();
    if (r >= 8.5) {
      ctx.fillStyle = dark ? "rgba(10,12,16,.82)" : "rgba(255,255,255,.95)";
      ctx.font = `700 ${Math.round(r * 0.95)}px ${SANS}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(GLYPH[doc.family] || "", x, y + 0.5);
      ctx.textAlign = "start";
    }
    ctx.globalAlpha = 1;
  }

  /* Tree: the guides from each row to its folder, the rail with a dot a file, the folder rows */
  /* where the last frame wrote folders' names, for the tests */
  let folderLabelsAt = [];
  function drawTreeRows() {
    if (!tree || shape !== "tree" || tween) return;
    const k = view.k, top = -view.ty / k - TREE_ROW, bottom = (size.h - view.ty) / k + TREE_ROW;
    const [railX] = w2s(TREE_RAIL, 0);
    ctx.strokeStyle = rgba(rgb.line, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    const parents = [];
    for (const r of tree.rows) {
      parents[r.depth] = r;
      if (r.y < top || r.y > bottom || r.depth === 0 || !parents[r.depth - 1]) continue;
      const p = parents[r.depth - 1];
      const [gx, gy0] = w2s(TREE_LEFT + p.depth * TREE_INDENT, p.y + 7);
      const [nx, gy1] = w2s(TREE_LEFT + r.depth * TREE_INDENT - 8, r.y);
      ctx.moveTo(gx, gy0);
      ctx.lineTo(gx, gy1);
      ctx.lineTo(nx, gy1);
    }
    ctx.stroke();
    if (tree.rows.length) {
      const [, ry0] = w2s(0, tree.rows[0].y), [, ry1] = w2s(0, tree.rows[tree.rows.length - 1].y);
      ctx.strokeStyle = rgba(rgb.line, 1);
      ctx.beginPath();
      ctx.moveTo(railX, ry0);
      ctx.lineTo(railX, ry1);
      ctx.stroke();
    }
    const fs = Math.max(9, Math.min(13, 12.5 * Math.sqrt(k)));
    ctx.textBaseline = "middle";
    /* zoomed out, rows are shorter than a line of text: folders' names take turns, the outer folders first and the
       selected document's own folders before all, each only where no name stands within a line of it */
    const rowPx = TREE_ROW * k, line = fs + 3, named = new Set();
    if (rowPx < line) {
      const sel = app.state.selected, own = new Set();
      if (sel >= 0) { const parts = treeParts(sel); for (let n = 1; n <= parts.length; n++) own.add(parts.slice(0, n).join(treeSep())); }
      const taken = new Set();
      const free = (y) => { const b = Math.floor(y / line); return !taken.has(b) && !taken.has(b - 1) && !taken.has(b + 1); };
      const cands = tree.rows.filter((r) => r.kind === "folder" && r.y >= top && r.y <= bottom);
      cands.sort((a, b) => (own.has(b.path) ? 1 : 0) - (own.has(a.path) ? 1 : 0) || a.depth - b.depth || a.y - b.y);
      for (const r of cands) {
        const [, sy] = w2s(0, r.y);
        if (!free(sy)) continue;
        taken.add(Math.floor(sy / line));
        named.add(r);
      }
    }
    folderLabelsAt = [];
    for (const r of tree.rows) {
      if (r.y < top || r.y > bottom) continue;
      if (r.kind !== "file" && rowPx < line && !named.has(r)) continue;
      const [, sy] = w2s(0, r.y);
      if (r.kind !== "file") folderLabelsAt.push(sy);
      if (r.kind === "file") {
        const d = app.corpus.docs[r.doc];
        ctx.globalAlpha = alpha[r.doc];
        ctx.fillStyle = d.unreadable ? colours.none : colours[d.family];
        ctx.beginPath();
        ctx.arc(railX, sy, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        continue;
      }
      const [fx] = w2s(TREE_LEFT + r.depth * TREE_INDENT, 0);
      ctx.fillStyle = colours.dim;
      ctx.font = `600 ${fs}px ${SANS}`;
      const label = (r.folded ? "▸ " : "▾ ") + r.name;
      ctx.fillText(label, fx - 6, sy);
      const w = ctx.measureText(label).width;
      ctx.font = `${fs - 1.5}px ${SANS}`;
      ctx.fillStyle = colours.faint;
      ctx.fillText(" " + r.count, fx - 6 + w, sy);
    }
  }

  /* Radial: the groups' arcs just inside the circle (a second level thinner, inside the first), the files' names
     outside it */
  function drawRadialRing() {
    if (!radial || shape !== "radial" || tween) return;
    const [cx, cy] = w2s(0, 0);
    for (const f of radial.groups) {
      if (f.depth > 2) continue;
      ctx.strokeStyle = rgba(rgb.dim, f.depth === 1 ? 0.55 : 0.3);
      ctx.lineWidth = f.depth === 1 ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4, radial.radius * view.k - (f.depth === 1 ? 16 : 22)), f.a0 + 0.012, f.a1 - 0.012);
      ctx.stroke();
    }
  }
  /* a group's name on the circle: a topic's words, or a folder's name */
  const groupLabel = (name) => {
    if (name.startsWith("\u0001")) return topicNames[Number(name.slice(1))] || "";
    return name;
  };

  function drawLabels(list) {
    const placed = [];
    const overlaps = (b) => placed.some((p) => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0);
    list.sort((a, b) => b.priority - a.priority);
    ctx.textBaseline = "middle";
    for (const l of list) {
      if (l.rotate !== undefined) { drawRotated(l); continue; }
      ctx.font = l.folder ? `500 10px ${SANS}` : l.group ? `600 11px ${SANS}` : l.pill ? `600 10.5px ${SANS}` : l.chip ? `10.5px ${SANS}` : `${l.bold ? 600 : 500} 12.5px ${SANS}`;
      const text = l.text.length > 40 ? l.text.slice(0, 38) + "…" : l.text;
      const shownText = l.group && !l.folder ? text.toUpperCase() : text;
      const w = ctx.measureText(shownText).width;
      const h = l.pill || l.chip ? 15 : 18;
      const x0 = l.group || l.pill ? l.x - w / 2 - 6 : l.x, y0 = l.y - h / 2;
      const box = { x0, y0, x1: x0 + w + 12, y1: y0 + h };
      if (box.x1 < 0 || box.x0 > size.w || box.y1 < 0 || box.y0 > size.h) continue;
      if (!l.must && !l.row && overlaps(box)) continue;
      placed.push(box);
      ctx.globalAlpha = l.alpha ?? 1;
      if (!l.group) {
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(box.x0, box.y0, box.x1 - box.x0, h, h / 2);
        else ctx.rect(box.x0, box.y0, box.x1 - box.x0, h);
        ctx.fillStyle = l.chip ? rgba(rgb.line, dark ? 0.55 : 0.6) : rgba(rgb.panel, dark ? 0.86 : 0.9);
        ctx.fill();
        if (l.pill) { ctx.lineWidth = 1; ctx.strokeStyle = rgba(rgb.line, 1); ctx.stroke(); }
        if (l.bold) { ctx.lineWidth = 1; ctx.strokeStyle = rgba(rgb.ink, 0.35); ctx.stroke(); }
      }
      ctx.fillStyle = l.group || l.pill || l.chip ? colours.dim : colours.ink;
      ctx.fillText(shownText, box.x0 + 6, l.y + 0.5);
      ctx.globalAlpha = 1;
    }
  }
  /* a radial label: along its angle, outward, turned on the left half so it reads left to right */
  function drawRotated(l) {
    ctx.save();
    ctx.globalAlpha = l.alpha ?? 1;
    ctx.translate(l.x, l.y);
    const flip = Math.cos(l.rotate) < 0;
    ctx.rotate(flip ? l.rotate + Math.PI : l.rotate);
    ctx.font = `${l.bold || l.group ? 600 : 500} ${l.group ? 11 : 11.5}px ${SANS}`;
    ctx.fillStyle = l.group ? colours.dim : colours.ink;
    /* outward from the circle, or (a folder's name) inward from just inside it */
    const out = l.inward ? flip : !flip;
    ctx.textAlign = out ? "left" : "right";
    ctx.textBaseline = "middle";
    const text = l.text.length > 34 ? l.text.slice(0, 32) + "…" : l.text;
    ctx.fillText(l.group ? text.toUpperCase() : text, out ? l.gap : -l.gap, 0);
    ctx.restore();
  }

  function nodeLabels(order, labels) {
    const sel = app.state.selected;
    if (shape === "tree" && tree && !tween) {
      const fs = TREE_ROW * view.k;
      for (const r of tree.rows) {
        if (r.kind !== "file") continue;
        const i = r.doc;
        const [x, y] = toScreen(i);
        if (y < -20 || y > size.h + 20) continue;
        /* rows too small to read are named only when selected */
        if (fs < 13 && i !== sel) continue;
        const name = app.corpus.docs[i].name;
        labels.push({ text: name, x: x + screenR(i) + 5, y, bold: i === sel, row: true, priority: 2, alpha: Math.max(alpha[i], 0.25) });
        if (fs >= 18 && !app.corpus.docs[i].unreadable) {
          ctx.font = `500 12.5px ${SANS}`;
          let cx = x + screenR(i) + 5 + Math.min(ctx.measureText(name.length > 40 ? name.slice(0, 38) + "…" : name).width, 320) + 20;
          ctx.font = `10.5px ${SANS}`;
          for (const [t] of app.keywords(i, treeWords)) {
            labels.push({ text: t, x: cx, y, chip: true, row: true, priority: 1, alpha: Math.max(alpha[i], 0.25) });
            cx += ctx.measureText(t).width + 18;
          }
        }
      }
      return;
    }
    if (shape === "radial" && radial && !tween) {
      const [cx, cy] = w2s(0, 0), R = radial.radius * view.k;
      /* files' names take turns around the circle: the selected and the hovered first, then what is lit, then the most
         related; each only where no other name stands within 11 px along the circle; zooming in spreads them */
      const step = 11 / Math.max(1, R), placed = [];
      const free = (a) => placed.every((t) => Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t))) >= step);
      const turn = (i) => (i === sel || i === hover ? 3 : active && active.has(i) ? 2 : 1) * 1e6 + importance[i];
      for (const i of [...order].sort((a, b) => turn(b) - turn(a))) {
        if (active && !active.has(i) && i !== hover) continue;
        const [x, y] = toScreen(i);
        if (x < -40 || y < -40 || x > size.w + 40 || y > size.h + 40) continue;
        const a = Math.atan2(y - cy, x - cx), must = i === sel || i === hover;
        if (!must && !free(a)) continue;
        placed.push(a);
        labels.push({ text: app.corpus.docs[i].name, x, y, rotate: a, gap: screenR(i) + 5, bold: i === sel, priority: 1, alpha: Math.max(alpha[i], 0.25) });
        if (placed.length > 400) break;
      }
      /* a group's name inside the circle where its arc has room for a line of text, the largest first, none on another;
         cut to what the radius leaves; zooming in brings the rest */
      const r = Math.max(8, R - 30), line = 15 / Math.max(1, r), taken = [];
      const clash = (a) => taken.some((t) => Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t))) < line);
      for (const f of [...radial.groups].filter((g) => g.depth === 1).sort((a, b) => b.a1 - b.a0 - (a.a1 - a.a0))) {
        if ((f.a1 - f.a0) * r < 15) continue;
        const mid = (f.a0 + f.a1) / 2;
        if (clash(mid)) continue;
        taken.push(mid);
        const max = Math.max(4, Math.floor((r * 0.55) / 7.5)), name = groupLabel(f.name);
        labels.push({ text: name.length > max ? name.slice(0, max - 1) + "…" : name, x: cx + r * Math.cos(mid), y: cy + r * Math.sin(mid), rotate: mid, gap: 0, group: true, inward: true, priority: 3 });
      }
      return;
    }
    const shownRank = rank.filter((i) => shown(i));
    const topSet = new Set(shownRank.slice(0, view.k < 0.45 ? 10 : LABEL_TOP));
    const cellOf = new Map();
    for (const i of shownRank) {
      const [x, y] = toScreen(i);
      if (x < 0 || y < 0 || x > size.w || y > size.h) continue;
      const key = Math.floor(x / 180) + "," + Math.floor(y / 70);
      if (!cellOf.has(key)) cellOf.set(key, i);
    }
    const spread = view.k >= 0.6 ? new Set(cellOf.values()) : new Set();
    for (const i of order) {
      const focus = i === sel || i === hover || (active && active.has(i));
      if (active && !active.has(i)) continue;
      if (!focus && !topSet.has(i) && !spread.has(i) && L.n > 40) continue;
      const [x, y] = toScreen(i), r = screenR(i);
      labels.push({ text: app.corpus.docs[i].name, x: x + r + 5, y, bold: i === sel, must: i === sel || i === hover, priority: i === sel || i === hover ? 4 : focus ? 2 : 1 + importance[i] / 1e6, alpha: Math.max(alpha[i], 0.2) });
    }
  }

  function draw() {
    if (!ctx) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    if (is3d() && L && app.corpus) { mini.hidden = true; g3.draw(); return; }
    drawGrid();
    if (!L || !app.corpus) { drawMini(); return; }
    const labels = [], pills = [];
    drawGroups(labels);
    drawTreeRows();
    drawRadialRing();
    drawBackEdges();
    const order = [];
    for (let i = 0; i < L.n; i++) if (shown(i)) order.push(i);
    order.sort((a, b) => alpha[a] - alpha[b] || importance[a] - importance[b]);
    drawLitEdges(pills);
    for (const i of order) {
      const [x, y] = toScreen(i), r = screenR(i);
      if (r <= 0.3 || x < -r - 40 || y < -r - 40 || x > size.w + r + 40 || y > size.h + r + 40) continue;
      drawNode(i, x, y, r);
    }
    /* the document just picked from elsewhere (a related document, the search, the side tree): a ring that widens and
       fades, so the eye finds where the view went */
    if (pulse && pulse.i === app.state.selected) {
      const f = (performance.now() - pulse.t0) / PULSE_MS;
      if (f < 1) {
        const [x, y] = toScreen(pulse.i), r = screenR(pulse.i);
        ctx.beginPath();
        ctx.arc(x, y, r + 4 + f * 26, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(rgb.accent || [200, 30, 50], 0.85 * (1 - f));
        ctx.lineWidth = 3 * (1 - f) + 1;
        ctx.stroke();
      }
    }
    if (showLabels) nodeLabels(order, labels);
    else if (app.state.selected >= 0 || hover >= 0) {
      const i = app.state.selected >= 0 ? app.state.selected : hover;
      const [x, y] = toScreen(i);
      labels.push({ text: app.corpus.docs[i].name, x: x + screenR(i) + 5, y, bold: true, must: true, priority: 4 });
    }
    /* the words of the selection's strongest edges only: uncapped, a document can have dozens */
    pills.sort((a, b) => b.weight - a.weight);
    drawLabels([...labels, ...pills.slice(0, 12)]);
    drawMini();
  }

  let miniFrame = null;
  function drawMini() {
    const w = mini.clientWidth, h = mini.clientHeight, dpr = window.devicePixelRatio || 1;
    mini.hidden = !L || L.n < 2;
    if (!w || !h || !L || L.n < 2) return;
    if (mini.width !== Math.round(w * dpr)) { mini.width = Math.round(w * dpr); mini.height = Math.round(h * dpr); }
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mctx.clearRect(0, 0, w, h);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < L.n; i++) {
      if (!shown(i)) continue;
      x0 = Math.min(x0, px[i]); x1 = Math.max(x1, px[i]); y0 = Math.min(y0, py[i]); y1 = Math.max(y1, py[i]);
    }
    if (!Number.isFinite(x0)) return;
    const pad = 8, k = Math.min((w - pad * 2) / Math.max(1, x1 - x0), (h - pad * 2) / Math.max(1, y1 - y0));
    const ox = pad + (w - pad * 2 - (x1 - x0) * k) / 2 - x0 * k, oy = pad + (h - pad * 2 - (y1 - y0) * k) / 2 - y0 * k;
    miniFrame = { k, ox, oy };
    for (let i = 0; i < L.n; i++) {
      if (!shown(i)) continue;
      const d = app.corpus.docs[i];
      mctx.fillStyle = d.unreadable ? colours.none : colours[d.family];
      mctx.globalAlpha = Math.max(0.3, alpha[i]);
      mctx.beginPath();
      mctx.arc(px[i] * k + ox, py[i] * k + oy, 1.8, 0, Math.PI * 2);
      mctx.fill();
    }
    mctx.globalAlpha = 1;
    const [wx0, wy0] = toWorld(0, 0), [wx1, wy1] = toWorld(size.w, size.h);
    mctx.strokeStyle = colours.accent;
    mctx.lineWidth = 1.5;
    mctx.strokeRect(wx0 * k + ox, wy0 * k + oy, (wx1 - wx0) * k, (wy1 - wy0) * k);
  }
  const miniMove = (e) => {
    if (!miniFrame) return;
    const r = mini.getBoundingClientRect();
    const wx = (e.clientX - r.left - miniFrame.ox) / miniFrame.k, wy = (e.clientY - r.top - miniFrame.oy) / miniFrame.k;
    follow = false;
    flight = null;
    view = { k: view.k, tx: size.w / 2 - wx * view.k, ty: size.h / 2 - wy * view.k };
    request();
  };
  mini.addEventListener("pointerdown", (e) => {
    mini.setPointerCapture(e.pointerId);
    miniMove(e);
    const move = (m) => miniMove(m);
    const up = () => { mini.removeEventListener("pointermove", move); mini.removeEventListener("pointerup", up); };
    mini.addEventListener("pointermove", move);
    mini.addEventListener("pointerup", up);
  });

  /* the topics (communities of the edges, named by their heaviest words) and the top folders; the layout keeps the
     groups shown apart, and the circle groups by them */
  const regroup = () => {
    const c = app.corpus;
    if (!c || !L) return;
    dirNames = [];
    const ids = new Map();
    dirOf = Int32Array.from(c.docs, (d) => {
      const top = d.path.includes("/") ? d.path.slice(0, d.path.indexOf("/")) : "";
      if (!top) return -1;
      if (!ids.has(top)) { ids.set(top, ids.size); dirNames.push(top); }
      return ids.get(top);
    });
    topicOf = communities(c.docs.length, c.edges);
    topicNames = [];
    const words = new Map();
    for (let i = 0; i < c.docs.length; i++) {
      const g = topicOf[i];
      if (!words.has(g)) words.set(g, new Map());
      for (const [t, w] of app.keywords(i, 8)) words.get(g).set(t, (words.get(g).get(t) || 0) + w);
    }
    for (const [g, m] of words) topicNames[g] = [...m].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t]) => t).join(" · ");
    applyGroups();
  };
  const applyGroups = () => {
    if (!L) return;
    const p = primary(), subs = subGroups();
    setGroups(L, p ? p.of : null, subs ? subs.of : null);
    layoutReheat(L, 0.5);
    reshapes();
    if (shape === "radial") reshape(true);
    request();
  };
  /* a document's groups, outermost first, as the toggles have them: its topic, its folders, or its topic and then its
     folders; the circle is laid out by them */
  const groupKeyOf = (i) => {
    const out = [];
    if (groupBy.topics && topicOf[i] >= 0) out.push("\u0001" + topicOf[i]);
    if (groupBy.folders) out.push(...app.corpus.docs[i].path.split("/").slice(0, -1));
    return out;
  };
  /* the tree's levels for a document: its folders; or, by the terms, its strongest term (the one whose names weigh most
     in it, by the index's TF-IDF of their words) under that term's subject area and subject, a document of no term
     under one row of its own */
  const treeSep = () => (treeBy === "terms" ? "\u001f" : "/");
  const termPartsOf = (i) => {
    const by = termDocs(app), c = app.corpus, none = app.t("graph.tree.noTerm");
    if (!by || !c) return [none];
    if (!termTree || termTree.by !== by) {
      const best = new Map();
      for (const t of app.state.glossary.terms) {
        const docs = by.get(t.id);
        if (!docs) continue;
        for (const [d, forms] of docs) {
          const v = c.index && c.index.vectors[d];
          let score = 0;
          for (const f of forms) {
            const words = termsOf(f);
            let sum = 0;
            for (const w of words) sum += (v && v.get(w)) || 0;
            score = Math.max(score, sum / Math.max(1, words.length));
          }
          const cur = best.get(d);
          if (!cur || score > cur[0]) best.set(d, [score, t]);
        }
      }
      termTree = { by, parts: new Map([...best].map(([d, [, t]]) => [d, [...t.path.filter(Boolean), t.name]])) };
    }
    return termTree.parts.get(i) || [none];
  };
  const treeParts = (i) => (treeBy === "terms" ? termPartsOf(i) : app.corpus.docs[i].path.split("/").slice(0, -1));
  const makeTree = () => treeLayout(app.corpus.docs, folded, (k) => app.visible(k), { partsOf: treeParts, sep: treeSep(), last: app.t("graph.tree.noTerm") });
  /* the tree's and the circle's places, made again when the filters, the folded folders or the groups change */
  const reshapes = () => {
    if (!app.corpus) return;
    const docs = app.corpus.docs;
    tree = makeTree();
    radial = radialLayout(docs, (i) => app.visible(i), groupKeyOf);
    bundles = new Map();
  };

  const rebuild = (keep) => {
    const c = app.corpus;
    refreshVisible();
    if (!c) { L = null; edgeOrder = []; renderChrome(); request(); return; }
    edgeOrder = [...c.edges].sort((x, y) => y.weight - x.weight);
    const old = keep && L && L.n === c.docs.length ? L : null;
    L = createLayout(c.docs.length, c.edges);
    if (old) { L.x.set(old.x); L.y.set(old.y); L.alpha = 0.5; }
    const wd = new Float32Array(c.docs.length);
    for (const e of c.edges) { wd[e.a] += e.weight; wd[e.b] += e.weight; }
    const maxW = Math.max(0.001, ...wd);
    importance = Float32Array.from(wd, (w, i) => w * 1000 + Math.log10(1 + c.docs[i].text.length));
    radius = Float32Array.from(c.docs, (d, i) => (d.unreadable ? R_MIN : R_MIN + (R_MAX - R_MIN) * Math.sqrt(wd[i] / maxW)));
    rank = [...Array(c.docs.length).keys()].sort((a, b) => importance[b] - importance[a] || a - b);
    rankAt = new Int32Array(c.docs.length);
    rank.forEach((d, k) => { rankAt[d] = k; });
    alpha = new Float32Array(c.docs.length).fill(1);
    alphaTo = new Float32Array(c.docs.length).fill(1);
    if (!old) { px = Float64Array.from(L.x); py = Float64Array.from(L.y); folded.clear(); born = reduced() ? 0 : performance.now(); }
    follow = !old;
    hover = -1;
    empty.hidden = c.docs.length > 0;
    reshapes();
    renderChrome();
    regroup();
    retarget();
    if (compact) setCompact(L, vis.slice());
    if (reduced() && shape === "network") layoutRun(L, 400);
    reshape(!!old);
    if (g3) g3.forget();
    if (follow) fit(false);
    /* 3D as left: the camera turns from the 2D view as the folder grows in */
    if (dims === "3d" && shape === "network" && g3 && !g3.on()) g3.enter(view);
    request();
  };
  const renderChrome = () => {
    const c = app.corpus;
    for (const b of groupsSeg.querySelectorAll("button")) b.setAttribute("aria-pressed", String(!!groupBy[b.dataset.groups]));
    for (const b of shapeSeg.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.shape === shape));
    for (const b of dimsSeg.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.dims === dims));
    dimsSeg.hidden = shape !== "network";
    groupsSeg.hidden = groupsLabel.hidden = shape === "tree";
    renderTune();
    labelsBtn.setAttribute("aria-pressed", String(showLabels));
    compactBtn.setAttribute("aria-pressed", String(compact));
    compactBtn.hidden = shape !== "network";
    if (!c) {
      empty.hidden = false;
      empty.textContent = app.t("graph.empty");
      note.textContent = "";
      legend.innerHTML = "";
      canvas.setAttribute("aria-label", app.t("graph.empty"));
      return;
    }
    const n = c.docs.length.toLocaleString(app.lang), m = c.edges.length.toLocaleString(app.lang);
    note.textContent = app.t(shape === "tree" ? "graph.note.tree" : "graph.note", { nodes: n, edges: m });
    canvas.setAttribute("aria-label", app.t("graph.label", { nodes: n, edges: m }));
    /* the legend is the types' filter: each type a toggle, its count beside it */
    const count = new Map();
    for (const d of c.docs) count.set(d.family, (count.get(d.family) || 0) + 1);
    const fams = FAMILIES.filter((f) => count.get(f));
    /* first, one toggle for every type at once: on when every type is shown */
    const allOn = fams.every((f) => app.state.families.has(f));
    legend.innerHTML = `<button type="button" class="ltype lall" data-family-all aria-pressed="${allOn}" title="${esc(app.t("graph.typeAll.why"))}"><span class="dot lalldot"></span>${esc(app.t("graph.typeAll"))}</button>` + fams.map((f) => `<button type="button" class="ltype" data-family="${f}" aria-pressed="${app.state.families.has(f)}" title="${esc(app.t("graph.typeToggle"))}"><span class="dot ${familyClass(f)}"></span>${esc(app.t("family." + f))}<span class="n">${count.get(f)}</span></button>`).join("") +
      (c.docs.some((d) => d.unreadable) ? `<span><span class="dot hollow"></span>${esc(app.t("family.none"))}</span>` : "");
    clearBtn.hidden = app.state.selected < 0;
  };

  const nodeAt = (sx, sy) => {
    if (!L) return -1;
    let best = -1, bestD = Infinity;
    for (let i = 0; i < L.n; i++) {
      if (!shown(i)) continue;
      const [x, y] = toScreen(i);
      const r = screenR(i) + 4;
      const d = (x - sx) * (x - sx) + (y - sy) * (y - sy);
      if (d <= r * r && d < bestD) { best = i; bestD = d; }
    }
    /* in the tree a click on a file's dot or name is that file; the rest of its row is not */
    if (best < 0 && shape === "tree" && tree && !tween) {
      const [, wy] = toWorld(sx, sy);
      const row = tree.rows[Math.round(wy / TREE_ROW)];
      if (row && row.kind === "file" && Math.abs(row.y - wy) < TREE_ROW / 2) {
        const [x] = toScreen(row.doc), r = screenR(row.doc), name = app.corpus.docs[row.doc].name;
        ctx.font = `500 12.5px ${SANS}`;
        const w = TREE_ROW * view.k >= 13 || row.doc === app.state.selected ? Math.min(ctx.measureText(name.length > 40 ? name.slice(0, 38) + "…" : name).width, 320) : 0;
        if (sx >= x - r - 4 && sx <= x + r + 5 + w + 4) best = row.doc;
      }
    }
    return best;
  };
  /** The tree's folder row under a point, or null. */
  const folderRowAt = (sx, sy) => {
    if (shape !== "tree" || !tree || tween) return null;
    const [, wy] = toWorld(sx, sy);
    const row = tree.rows[Math.round(wy / TREE_ROW)];
    if (!row || row.kind !== "folder" || Math.abs(row.y - wy) >= TREE_ROW / 2) return null;
    /* only on its name as written: from its fold mark to the end of its count */
    const [fx] = w2s(TREE_LEFT + row.depth * TREE_INDENT, 0), fs = Math.max(9, Math.min(13, 12.5 * Math.sqrt(view.k)));
    ctx.font = `600 ${fs}px ${SANS}`;
    let w = ctx.measureText((row.folded ? "▸ " : "▾ ") + row.name).width;
    ctx.font = `${fs - 1.5}px ${SANS}`;
    w += ctx.measureText(" " + row.count).width;
    return sx >= fx - 10 && sx <= fx - 6 + w + 4 ? row : null;
  };
  /** The group (in Network) whose outline holds a point, the smallest if several: its kind, name and members; or null. */
  const groupAt = (sx, sy) => {
    if (shape !== "network" || !L || !L.group || tween) return null;
    const p = primary();
    if (!p) return null;
    const [wx, wy] = toWorld(sx, sy);
    let best = null;
    for (const [g, c] of groupCircles(L, shown)) if (Math.hypot(wx - c.x, wy - c.y) <= c.r && (!best || c.r < best.c.r)) best = { g, c };
    if (!best) return null;
    return { kind: groupBy.topics ? "topic" : "folder", name: p.names[best.g] || "", members: best.c.ids.slice() };
  };
  /** The link nearest a point, within 6 pixels of its path, among those the last frame drew; or null. */
  const edgeAt = (sx, sy) => {
    if (!app.corpus) return null;
    const [wx, wy] = toWorld(sx, sy), tol = 6 / view.k;
    let best = null, bestD = tol * tol;
    for (const [e, g] of drawnEdges) {
      if (active && !(active.has(e.a) && active.has(e.b)) && app.state.link !== e) continue;
      const b = g.box;
      if (wx < b[0] - tol || wx > b[2] + tol || wy < b[1] - tol || wy > b[3] + tol) continue;
      let pts;
      if (g.kind === "quad") {
        pts = [];
        for (let t = 0; t <= 1.001; t += 0.1) { const u = 1 - t; pts.push([u * u * g.p[0] + 2 * u * t * g.p[2] + t * t * g.p[4], u * u * g.p[1] + 2 * u * t * g.p[3] + t * t * g.p[5]]); }
      } else if (g.kind === "cubic") {
        pts = [];
        for (let t = 0; t <= 1.001; t += 0.1) pts.push([cubicAt(t, g.p[0], g.p[2], g.p[4], g.p[6]), cubicAt(t, g.p[1], g.p[3], g.p[5], g.p[7])]);
      } else pts = g.pts;
      for (let k = 1; k < pts.length; k++) {
        const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
        const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((wx - x0) * dx + (wy - y0) * dy) / l2));
        const d = (x0 + t * dx - wx) ** 2 + (y0 + t * dy - wy) ** 2;
        if (d < bestD) { bestD = d; best = e; }
      }
    }
    return best;
  };
  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const placeTip = (sx, sy) => {
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(size.w - w - 8, sx + 16)) + "px";
    tip.style.top = Math.max(8, Math.min(size.h - h - 8, sy + 16)) + "px";
  };
  const showTip = (i, sx, sy) => {
    const d = app.corpus.docs[i], related = app.corpus.neighbours(i).length;
    const kw = d.unreadable ? "" : app.keywords(i, 4).map(([t]) => t).join(", ");
    tip.innerHTML = `<div class="tn"><span class="dot ${familyClass(d.family)}${d.unreadable ? " hollow" : ""}"></span><b>${esc(d.name)}</b></div><div class="tp">${esc(folderOf(d.path) || app.state.folderName)} · ${esc(app.t("family." + d.family))}</div>` +
      (d.unreadable ? `<div class="tp">${esc(app.t("why." + d.unreadable.why, { ext: d.ext, modern: d.ext + "x" }))}</div>` : `<div class="tp">${esc(app.t("graph.related", { n: related }))}${kw ? " · " + esc(kw) : ""}</div>`);
    placeTip(sx, sy);
  };
  const showEdgeTip = (e, sx, sy) => {
    const docs = app.corpus.docs, p = Math.round(e.weight * 100);
    const why = e.kind === "same" ? app.t("graph.same", { p }) : e.kind === "link" ? app.t("graph.link") : app.t("graph.alike", { p });
    tip.innerHTML = `<div class="tn"><b>${esc(docs[e.a].name)}</b>&nbsp;↔&nbsp;<b>${esc(docs[e.b].name)}</b></div><div class="tp">${esc(why)}</div>` +
      (e.why.length ? `<div class="tp">${esc(app.t("graph.shares", { terms: e.why.filter((t) => !app.hides(t)).join(", ") }))}</div>` : "");
    placeTip(sx, sy);
  };

  /* a drag moves the view (in the tree, only up and down); a click picks what is under it */
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (!L || is3d()) return;
    canvas.setPointerCapture(e.pointerId);
    const [sx, sy] = local(e);
    drag = { picked: nodeAt(sx, sy), sx, sy, tx: view.tx, ty: view.ty, moved: false };
    canvas.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!L || is3d()) return;
    const [sx, sy] = local(e);
    if (drag) {
      if (!drag.moved && Math.abs(sx - drag.sx) + Math.abs(sy - drag.sy) > 3) {
        drag.moved = true;
        follow = false;
        flight = null;
      }
      if (!drag.moved) return;
      if (shape !== "tree") view.tx = drag.tx + sx - drag.sx;
      view.ty = drag.ty + sy - drag.sy;
      tip.hidden = true;
      request();
      return;
    }
    const i = nodeAt(sx, sy);
    const edge = i < 0 ? edgeAt(sx, sy) : null;
    canvas.classList.toggle("over", i >= 0 || !!edge || !!folderRowAt(sx, sy));
    if (i !== hover) { hover = i; request(); }
    if (edge !== hoverEdge) { hoverEdge = edge; request(); }
    if (i >= 0) showTip(i, sx, sy);
    else if (edge) showEdgeTip(edge, sx, sy);
    else tip.hidden = true;
  });
  const endDrag = (e) => {
    if (!drag || is3d()) return;
    const d = drag;
    drag = null;
    canvas.classList.remove("dragging");
    if (d.moved) return;
    const [sx, sy] = local(e);
    const row = d.picked < 0 ? folderRowAt(sx, sy) : null;
    if (row) {
      if (folded.has(row.path)) folded.delete(row.path);
      else folded.add(row.path);
      /* at once: the rows below move up or down together, nothing else stirs */
      tree = makeTree();
      reshape(false);
      return;
    }
    /* a click on the canvas ends a search's or a keyword's highlight: what is clicked is what is lit */
    if (app.state.matches) app.setQuery("", null);
    /* a click on a link shows its two documents */
    if (d.picked < 0) {
      const edge = edgeAt(sx, sy);
      if (edge) { app.selectLink(edge); return; }
      /* in Network, a click inside a group's outline tells about the group */
      const grp = groupAt(sx, sy);
      if (grp) { app.selectGroup(grp); return; }
    }
    app.select(d.picked);
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", () => {
    drag = null;
    canvas.classList.remove("dragging");
  });
  canvas.addEventListener("pointerleave", () => {
 if (hover >= 0) { hover = -1; request(); } if (hoverEdge) { hoverEdge = null; request(); } tip.hidden = true; });
  canvas.addEventListener("wheel", (e) => {
    if (!L || is3d()) return;
    e.preventDefault();
    follow = false;
    flight = null;
    const [sx, sy] = local(e);
    /* in the tree the wheel scrolls; with Ctrl, or a pinch, it zooms */
    if (shape === "tree" && !e.ctrlKey) { view.ty -= e.deltaY * (e.deltaMode === 1 ? 20 : 1); request(); return; }
    zoomAt(sx, sy, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)), false);
  }, { passive: false });
  const zoomAt = (sx, sy, by, animate = true) => {
    const k = Math.min(8, Math.max(0.03, view.k * by));
    fly({ k, tx: sx - ((sx - view.tx) / view.k) * k, ty: sy - ((sy - view.ty) / view.k) * k }, animate);
  };
  canvas.addEventListener("keydown", (e) => {
    if (!L) return;
    const sel = app.state.selected;
    if (e.key === "Escape") { if (sel >= 0 || app.state.link) { e.preventDefault(); app.select(-1); } return; }
    if (e.key === "+" || e.key === "=") { e.preventDefault(); follow = false; zoomCentre(1.3); return; }
    if (e.key === "-") { e.preventDefault(); follow = false; zoomCentre(1 / 1.3); return; }
    if (e.key === "0") { e.preventDefault(); follow = true; fit(); return; }
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    if (sel < 0) {
      const first = rank.find((i) => shown(i));
      if (first !== undefined) app.select(first);
      return;
    }
    const near = app.corpus.neighbours(sel).filter((x) => shown(x.doc));
    if (!near.length) return;
    cycle = (e.key === "ArrowRight" || e.key === "ArrowDown" ? cycle + 1 : cycle - 1 + near.length) % near.length;
    app.select(near[cycle].doc);
  });
  clearBtn.addEventListener("click", () => app.select(-1));
  legend.addEventListener("click", (e) => {
    if (e.target.closest("button[data-family-all]")) {
      const fams = FAMILIES.filter((f) => app.corpus && app.corpus.docs.some((d) => d.family === f));
      const allOn = fams.every((f) => app.state.families.has(f));
      for (const f of fams) { if (allOn) app.state.families.delete(f); else app.state.families.add(f); }
      app.emit("filter");
      return;
    }
    const b = e.target.closest("button[data-family]");
    if (!b) return;
    const f = b.dataset.family;
    if (app.state.families.has(f)) app.state.families.delete(f);
    else app.state.families.add(f);
    app.emit("filter");
  });
  app.on("filter", renderChrome);

  /* a link found again is a new object: the one picked is dropped when the links change */
  app.on("edges", () => { if (app.state.link) app.select(-1); });
  document.getElementById("gfit").addEventListener("click", () => { follow = true; fit(); });
  document.getElementById("gzoomin").addEventListener("click", () => { follow = false; zoomCentre(1.3); });
  document.getElementById("gzoomout").addEventListener("click", () => { follow = false; zoomCentre(1 / 1.3); });
  groupsSeg.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-groups]");
    if (!b) return;
    groupBy[b.dataset.groups] = !groupBy[b.dataset.groups];
    values.groups = Object.keys(groupBy).filter((k) => groupBy[k]).join(",");
    app.actions.set("groups", values.groups);
    renderChrome();
    applyGroups();
    follow = true;
  });
  /* the foot's settings: how alike two documents must be, how many links each keeps (the last step no limit); in the
     Tree, how many keywords each file row shows */
  const K_NONE = 13;
  let treeWords = 3;
  function renderTune() {
    const minText = values.min.toFixed(2), kText = values.k ? String(values.k) : app.t("settings.k.none");
    tune.innerHTML = `<label title="${esc(app.t("settings.min.why"))}"><span>${esc(app.t("settings.min"))}</span><input type="range" min="0.05" max="0.6" step="0.05" value="${values.min}" data-set="min"><output>${minText}</output></label>` +
      `<label title="${esc(app.t("settings.k.why"))}"><span>${esc(app.t("settings.k"))}</span><input type="range" min="1" max="${K_NONE}" step="1" value="${values.k || K_NONE}" data-set="k"><output>${esc(kText)}</output></label>` +
      (shape === "tree" ? `<label title="${esc(app.t("graph.treeWords.why"))}"><span>${esc(app.t("graph.treeWords"))}</span><input type="range" min="1" max="10" step="1" value="${treeWords}" data-tree-words><output>${treeWords}</output></label>` : "");
  }
  tune.addEventListener("input", (e) => {
    const el = e.target;
    /* the Tree's keywords, drawn again as the slider moves */
    if (el.dataset && el.dataset.treeWords !== undefined) { treeWords = Number(el.value); el.nextElementSibling.textContent = String(treeWords); request(); return; }
    if (!el.dataset || !el.dataset.set) return;
    const v = Number(el.value);
    el.nextElementSibling.textContent = el.dataset.set === "min" ? v.toFixed(2) : v >= K_NONE ? app.t("settings.k.none") : String(v);
  });
  tune.addEventListener("change", (e) => {
    const el = e.target;
    if (!el.dataset || !el.dataset.set) return;
    const v = Number(el.value), name = el.dataset.set, to = name === "k" && v >= K_NONE ? 0 : v;
    values[name] = to;
    app.actions.set(name, to);
  });
  /** Switches the shape; every node moves to its place in it. */
  const setShape = (to) => {
    if (to === shape || !L) return;
    shape = to;
    values.shape = to;
    app.actions.set("shape", to);
    if (shape === "network") layoutReheat(L, 0.05);
    renderChrome();
    reshape(true);
    follow = true;
    if (shape === "network" && dims === "3d" && g3) {
      if (!g3.on()) g3.enter(view);
      g3.fit(true);
      return;
    }
    const frameTo = frameOf(null);
    if (frameTo) fly(frameTo, true);
  };
  /** Switches the network between 2D and 3D: the camera turns from the front and the depths lift, or the reverse. */
  function setDims(to) {
    if (to === dims || (to !== "2d" && to !== "3d")) return;
    dims = to;
    values.dims = to;
    app.actions.set("dims", to);
    renderChrome();
    if (!L || shape !== "network" || !g3) return;
    tip.hidden = true;
    if (to === "3d") { if (!g3.on()) g3.enter(view); return; }
    if (g3.on()) g3.leave((v) => { view = v; follow = false; request(); });
  }
  dimsSeg.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-dims]");
    if (b) setDims(b.dataset.dims);
  });
  const zoomCentre = (by) => (is3d() ? g3.zoomBy(by) : zoomAt(size.w / 2, size.h / 2, by));
  shapeSeg.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-shape]");
    if (b) setShape(b.dataset.shape);
  });
  labelsBtn.addEventListener("click", () => { showLabels = !showLabels; renderChrome(); request(); });
  /* Compact: the documents shown (of a folder, of some types) laid out again among themselves, nearer each other */
  const applyCompact = () => {
    if (!L) return;
    setCompact(L, compact ? vis.slice() : null);
    if (reduced()) layoutRun(L, 400);
  };
  compactBtn.addEventListener("click", () => {
    compact = !compact;
    applyCompact();
    renderChrome();
    follow = true;
    if (reduced()) fit(false);
    request();
  });

  const reveal = (i) => {
    if (!L || i < 0 || hidden[i]) return;
    if (is3d()) { g3.focus(i, [i, ...app.corpus.neighbours(i).slice(0, FOCUS_NEIGHBOURS).map((x) => x.doc)].filter((j) => app.visible(j))); return; }
    revealIds([i, ...app.corpus.neighbours(i).slice(0, FOCUS_NEIGHBOURS).map((x) => x.doc).filter((j) => !hidden[j])]);
  };
  const revealIds = (ids) => {
    if (!L) return;
    if (is3d()) { g3.reveal(ids); return; }
    /* the tree is not zoomed out to its far rows: the first is scrolled to the middle, at the size it is read at,
       unless it is near the middle already */
    if (shape === "tree" && tree) {
      const [, y] = toScreen(ids[0]);
      if (Math.abs(y - size.h / 2) < size.h * 0.08) return;
      follow = false;
      fly({ k: view.k, tx: view.tx, ty: view.ty + size.h / 2 - y }, true);
      return;
    }
    const right = size.w - Math.max(200, coveredRight());
    const inView = ids.every((j) => { const [x, y] = toScreen(j); return x > 40 && y > 40 && x < right && y < size.h - 40; });
    if (inView) return;
    const to = frameOf(ids, Math.max(view.k, shape === "tree" ? 1 : 1.6));
    if (to) { follow = false; fly(to, true); }
  };
  /* what a keyword or an answer lights is brought into view: framed in Network and on the circle (clear of the popup),
     the first lit row scrolled to in the Tree */
  const revealLit = (m) => {
    if (!L || !m || !m.size) return;
    const ids = [...m].filter((i) => app.visible(i) && !hidden[i]);
    if (!ids.length) return;
    if (is3d()) { g3.reveal(ids); return; }
    if (shape === "tree") { ids.sort((a, b) => py[a] - py[b]); revealIds(ids); return; }
    const right = size.w - coveredRight();
    if (ids.every((j) => { const [x, y] = toScreen(j); return x > 30 && y > 30 && x < right - 30 && y < size.h - 30; })) return;
    const to = frameOf(ids, Math.max(1, Math.min(2.2, view.k)));
    if (to) { follow = false; fly(to, true); }
  };
  /* the tree by the folders or by the business terms, as the side panel shows them */
  app.on("side", (to) => {
    const by = to === "terms" ? "terms" : "folders";
    if (by === treeBy) return;
    treeBy = by;
    folded = foldedBy[by];
    if (!app.corpus) return;
    tree = makeTree();
    if (shape !== "tree") return;
    reshape(true);
    follow = true;
    fit();
  });
  app.on("glossary", () => {
    termTree = null;
    if (treeBy !== "terms" || !app.corpus) return;
    tree = makeTree();
    if (shape === "tree") reshape(false);
  });

  /* the hovered and the clicked in 3D, told as in 2D */
  const hoverAt = (sx, sy, i, edge) => {
    canvas.classList.toggle("over", i >= 0 || !!edge);
    if (i !== hover) { hover = i; request(); }
    if (edge !== hoverEdge) { hoverEdge = edge; request(); }
    if (i >= 0) showTip(i, sx, sy);
    else if (edge) showEdgeTip(edge, sx, sy);
    else tip.hidden = true;
  };
  g3 = createGraph3d({
    app, canvas, ctx, sans: SANS, glyph: GLYPH, pulseMs: PULSE_MS,
    size: () => size, L: () => L, px: () => px, py: () => py, radius: () => radius, alpha: () => alpha, importance: () => importance, rank: () => rank, vis: () => vis,
    colours: () => colours, rgb: () => rgb, dark: () => dark, active: () => active, hover: () => hover, hoverEdge: () => hoverEdge, edgeOrder: () => edgeOrder, pulse: () => pulse,
    showLabels: () => showLabels, groupsOf: () => (shape === "network" ? primary() : null),
    shown, isLit, familyOf, grow, drawLabels, drawGrid, coveredRight, request, is3d,
    unfollow: () => { follow = false; tip.hidden = true; },
    hoverAt,
    tap: (i, edge) => {
      if (app.state.matches) app.setQuery("", null);
      if (i < 0 && edge) { app.selectLink(edge); return; }
      app.select(i);
    },
  });
  app.on("select", (i) => {
    /* a document selected anywhere (the search, the side tree, a card) is shown in the Tree: its folders opened */
    if (i >= 0 && app.corpus) {
      const parts = treeParts(i);
      let opened = false;
      for (let n = 1; n <= parts.length; n++) if (folded.delete(parts.slice(0, n).join(treeSep()))) opened = true;
      if (opened) {
        tree = makeTree();
        if (shape === "tree") reshape(false);
      }
    }
    resize();
    cycle = -1;
    clearBtn.hidden = i < 0;
    const grp = app.state.group;
    if (grp && app.corpus) {
      live.textContent = grp.name + ": " + app.t("reader.group.docs", { n: grp.members.length });
      clearBtn.hidden = false;
      retarget();
      return;
    }
    const link = app.state.link;
    if (link && app.corpus) {
      live.textContent = app.corpus.docs[link.a].name + " ↔ " + app.corpus.docs[link.b].name;
      clearBtn.hidden = false;
      retarget();
      revealIds([link.a, link.b]);
      return;
    }
    if (i >= 0 && app.corpus) {
      const near = app.corpus.neighbours(i);
      live.textContent = app.corpus.docs[i].name + ". " + app.t("graph.related", { n: near.length }) + (near.length ? ": " + near.slice(0, 5).map((x) => app.corpus.docs[x.doc].name).join(", ") : "");
    } else live.textContent = "";
    retarget();
    if (i >= 0) pulse = { i, t0: performance.now() };
    reveal(i);
  });
  app.on("corpus", () => rebuild(false));
  app.on("edges", () => { rebuild(true); renderTune(); });
  app.on("filter", () => { refreshVisible(); if (compact) { applyCompact(); follow = true; } reshapes(); reshape(true); if (!(follow && fit())) request(); });
  app.on("query", (_q, m, o) => { retarget(); if (o && o.reveal) revealLit(m); });
  /* the side panel's Expand all and Collapse all: every folder of the Tree opened, or folded */
  app.on("folders", (how) => {
    if (!app.corpus) return;
    folded.clear();
    if (how === "collapse") {
      for (let i = 0; i < app.corpus.docs.length; i++) {
        const parts = treeParts(i);
        for (let n = 1; n <= parts.length; n++) folded.add(parts.slice(0, n).join(treeSep()));
      }
    }
    tree = makeTree();
    if (shape !== "tree") return;
    reshape(false);
    follow = true;
    fit(false);
  });
  app.on("look", () => { readColours(); request(); });
  app.on("lang", renderChrome);
  app.on("privacy", request);
  app.on("resize", resize);
  app.on("view", (v) => { if (v === "graph") requestAnimationFrame(resize); });
  if (window.matchMedia) window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { readColours(); request(); });
  new ResizeObserver(resize).observe(canvas);
  readColours();
  renderChrome();
  return {
    fit,
    setShape,
    layout: () => L,
    view: () => view,
    shape: () => shape,
    screenOf: (i) => (L ? (is3d() ? g3.screenOf(i) : toScreen(i)) : null),
    /** 2D or 3D, and switching between them; the 3D camera. */
    dims: () => dims,
    setDims,
    is3d,
    camera: () => (g3 ? g3.camera() : null),
    depths: () => (g3 ? g3.depths() : []),
    /** What the tree's levels are: "folders" or "terms"; and its rows. */
    treeBy: () => treeBy,
    treeRows: () => (tree ? tree.rows.map((r) => ({ kind: r.kind, name: r.name, depth: r.depth, doc: r.doc, path: r.path })) : []),
    isHidden: (i) => !!hidden[i],
    /** Draws one frame now and says how long it took, in ms (for the benchmarks). */
    drawTimed: () => { const t0 = performance.now(); draw(); return performance.now() - t0; },
    edgeAtScreen: (sx, sy) => edgeAt(sx, sy),
    /** The screen y of each folder name the last frame wrote in the Tree. */
    folderLabels: () => folderLabelsAt.slice(),
    /** The lit links the last frame drew, as their ends. */
    litDrawn: () => litDrawn.map((e) => [e.a, e.b]),
    edgeMid: (e) => { const g = L ? edgeGeometry(e) : null; return g ? g.mid : null; },
    settled: () => !tween && !flight && !born && (shape !== "network" || (L && L.alpha < 0.01)) && !(is3d() && g3.busy()),
    groups: () => ({ by: { ...groupBy }, of: primary() ? primary().of : null, names: primary() ? primary().names : [], circles: () => (L ? [...groupCircles(L, shown).values()] : []) }),
    radial: () => radial,
  };
}
