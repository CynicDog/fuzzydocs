// SPDX-License-Identifier: Apache-2.0
// The graph: a circle a document, joined to the documents it shares words with. Its look follows what the research for
// it found in Cosmograph, sigma.js, Obsidian, Graphistry, Gephi and React Flow:
// - a node is its family's colour (Word sky, Excel green, PowerPoint carrot, text violet, CSV/TSV amber) with a ring of
//   the page's colour around it, sized by how much it is related (weighted degree, the largest 2.5 times the smallest),
//   with its type's letter inside once it is large enough on screen; a file that could not be read is a dashed ring;
// - an edge is a slight curve coloured from one end's family to the other's, wider and stronger the more alike the two
//   are; the weakest show only when zoomed in; a near copy is dashed, a link has an arrowhead;
// - labels are a budget: the most related documents, one more in each part of the screen, and the hovered and selected
//   ones, on translucent pills, none drawn over another;
// - hovering or selecting a document brings it and its neighbours forward and eases the rest back; selecting flies to
//   them;
// - groups (topics found by label propagation, or folders) are soft outlines behind their nodes, each named by its
//   heaviest words;
// - a faint dot grid behind; a floating toolbar; the legend; a minimap to move by.
// Dragging empty space pans, the wheel zooms about the pointer, dragging a document moves it. With the graph focused,
// the arrow keys go from the selected document to its neighbours, Esc clears, + and - zoom, 0 fits.

import { communities, createLayout, layoutReheat, layoutRun, layoutStep, softHull } from "../../domain/graph/index.js";
import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc, familyClass, folderOf } from "../app/index.js";

const FAMILY_VAR = { word: "--doc-word", excel: "--doc-excel", powerpoint: "--doc-ppt", text: "--doc-text", data: "--doc-data", none: "--doc-none" };
const GLYPH = { word: "W", excel: "X", powerpoint: "P", text: "T", data: "▦", none: "" };
const FRAME_BUDGET = 10;
const R_MIN = 5, R_MAX = 12.5;
const EASE_MS = 180, FLY_MS = 380;
const LABEL_TOP = 30;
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

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountGraph(app) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("graph"));
  const ctx = canvas.getContext("2d");
  const mini = /** @type {HTMLCanvasElement} */ (document.getElementById("gmini"));
  const mctx = mini.getContext("2d");
  const tip = document.getElementById("gtip"), note = document.getElementById("gnote"), empty = document.getElementById("gempty");
  const legend = document.getElementById("glegend"), clearBtn = document.getElementById("gclear");
  const groupsSeg = document.getElementById("ggroups"), labelsBtn = document.getElementById("glabels");
  const live = document.createElement("div");
  live.className = "sr";
  live.setAttribute("aria-live", "polite");
  canvas.after(live);

  let L = null, radius = new Float32Array(0), importance = new Float32Array(0), rank = [];
  let alpha = new Float32Array(0), alphaTo = new Float32Array(0);
  let colours = {}, rgb = {}, dark = false;
  let view = { k: 1, tx: 0, ty: 0 }, size = { w: 0, h: 0, dpr: 1 };
  let hover = -1, frame = 0, follow = true, cycle = -1, active = null, flight = null, lastT = 0;
  let groupMode = "topics", groupOf = new Int32Array(0), groupNames = [], showLabels = true;
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const readColours = () => {
    const cs = getComputedStyle(document.documentElement);
    const v = (name) => cs.getPropertyValue(name).trim();
    colours = { ...Object.fromEntries(Object.entries(FAMILY_VAR).map(([f, n]) => [f, v(n)])), edge: v("--edge"), accent: v("--accent"), bg: v("--bg"), panel: v("--panel"), ink: v("--ink"), dim: v("--dim"), mark: v("--mark"), grid: v("--grid") };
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
  const toScreen = (i) => [L.x[i] * view.k + view.tx, L.y[i] * view.k + view.ty];
  const toWorld = (sx, sy) => [(sx - view.tx) / view.k, (sy - view.ty) / view.k];
  const screenR = (i) => Math.max(2.5, radius[i] * Math.min(1.7, Math.max(0.6, Math.sqrt(view.k))));

  /** The view that frames `ids` (all shown nodes when null); null when there is nothing to frame. */
  const frameOf = (ids, maxK = 4) => {
    if (!L || !L.n || !size.w || !size.h) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, any = false;
    for (const i of ids || [...Array(L.n).keys()]) {
      if (!app.visible(i)) continue;
      any = true;
      x0 = Math.min(x0, L.x[i] - radius[i]); x1 = Math.max(x1, L.x[i] + radius[i]);
      y0 = Math.min(y0, L.y[i] - radius[i]); y1 = Math.max(y1, L.y[i] + radius[i]);
    }
    if (!any) return null;
    const pad = 70;
    const k = Math.min(maxK, Math.max(0.05, Math.min((size.w - pad * 2) / Math.max(1, x1 - x0), (size.h - pad * 2) / Math.max(1, y1 - y0))));
    return { k, tx: size.w / 2 - ((x0 + x1) / 2) * k, ty: size.h / 2 - ((y0 + y1) / 2) * k };
  };
  /** Frames every shown node; false when there is nothing to frame yet. */
  function fit(animate = true) {
    const to = frameOf(null);
    if (!to) return false;
    fly(to, animate);
    return true;
  }
  /** Moves the view to `to`, eased over FLY_MS, or at once. */
  function fly(to, animate) {
    if (!animate || reduced()) { view = to; flight = null; request(); return; }
    flight = { from: { ...view }, to, t0: performance.now() };
    request();
  }

  /* what is active: the selection's or the hovered node's neighbourhood; null when nothing is */
  const activeSet = () => {
    const c = app.corpus;
    const at = app.state.selected >= 0 ? app.state.selected : hover;
    if (at < 0 || !c) return null;
    return new Set([at, ...c.neighbours(at).map((x) => x.doc)]);
  };
  /* each node's target opacity: the active set at full, the rest eased back; a search marks what it matches */
  const retarget = () => {
    if (!L) return;
    active = activeSet();
    const m = app.state.matches;
    for (let i = 0; i < L.n; i++) alphaTo[i] = active ? (active.has(i) ? 1 : 0.1) : m ? (m.has(i) ? 1 : 0.14) : 1;
    if (reduced()) alpha.set(alphaTo);
    request();
  };

  const request = () => { if (!frame) frame = requestAnimationFrame(tick); };
  function tick(t) {
    frame = 0;
    if (!L) { draw(); return; }
    let moving = false;
    const t0 = performance.now();
    if (L.alpha >= 0.001 || L.alphaTarget > 0) {
      do moving = layoutStep(L);
      while (moving && performance.now() - t0 < FRAME_BUDGET);
      if (follow) { const to = frameOf(null); if (to) view = to; }
    }
    /* the opacities ease toward their targets */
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
    draw();
    if (moving || easing || flight) request();
    else lastT = 0;
  }

  /* the background: a dot grid that moves and scales with the graph */
  function drawGrid() {
    let gap = 24 * view.k;
    while (gap < 14) gap *= 2;
    ctx.fillStyle = colours.grid;
    const ox = ((view.tx % gap) + gap) % gap, oy = ((view.ty % gap) + gap) % gap;
    const r = 0.9;
    for (let x = ox; x < size.w; x += gap) for (let y = oy; y < size.h; y += gap) ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /* the groups' outlines and names */
  function drawGroups(labels) {
    if (groupMode === "off" || !L) return;
    const members = new Map();
    for (let i = 0; i < L.n; i++) {
      if (!app.visible(i)) continue;
      const g = groupOf[i];
      if (g < 0) continue;
      if (!members.has(g)) members.set(g, []);
      members.get(g).push(i);
    }
    for (const [g, ids] of members) {
      if (ids.length < 3) continue;
      const hull = softHull(ids.map((i) => [...toScreen(i), screenR(i)]), 22);
      if (!hull) continue;
      const famCount = new Map();
      for (const i of ids) famCount.set(app.corpus.docs[i].family, (famCount.get(app.corpus.docs[i].family) || 0) + 1);
      const fam = [...famCount].sort((a, b) => b[1] - a[1])[0][0];
      const c = rgb[fam] || rgb.edge;
      const faded = active ? ids.every((i) => !active.has(i)) : false;
      ctx.beginPath();
      ctx.moveTo(hull.start[0], hull.start[1]);
      for (const s of hull.curves) ctx.bezierCurveTo(s[0], s[1], s[2], s[3], s[4], s[5]);
      ctx.closePath();
      ctx.fillStyle = rgba(c, faded ? 0.025 : dark ? 0.09 : 0.065);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(c, faded ? 0.05 : 0.22);
      ctx.stroke();
      const name = groupNames[g];
      if (name && !faded) {
        let top = Infinity, cx = 0;
        for (const i of ids) { const [x, y] = toScreen(i); cx += x; top = Math.min(top, y - screenR(i)); }
        labels.push({ text: name, x: cx / ids.length, y: top - 22, group: true, priority: 3 });
      }
    }
  }

  function edgePath(e, ax, ay, bx, by) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay;
    const bend = ((e.a + e.b) % 2 ? 1 : -1) * 0.12;
    const cx = mx - dy * bend, cy = my + dx * bend;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(cx, cy, bx, by);
    return [cx, cy];
  }

  function drawEdges(top) {
    const docs = app.corpus.docs, minW = app.corpus.edgeMin || 0.15;
    const many = app.corpus.edges.length > 1500;
    if (dark) ctx.globalCompositeOperation = "lighter";
    for (const e of app.corpus.edges) {
      if (!app.visible(e.a) || !app.visible(e.b)) continue;
      const lit = !!(active && active.has(e.a) && active.has(e.b));
      if (lit !== top) continue;
      /* the weakest wait for zooming in, unless they are part of what is in focus */
      if (!lit && e.kind === "similar" && e.weight < minW * 2 && view.k < 0.9) continue;
      const fade = Math.min(alpha[e.a], alpha[e.b]);
      const a = (lit ? 0.75 : 0.1 + 0.45 * e.weight) * fade;
      if (a < 0.02) continue;
      const [ax, ay] = toScreen(e.a), [bx, by] = toScreen(e.b);
      const ca = rgb[docs[e.a].unreadable ? "none" : docs[e.a].family] || rgb.edge, cb = rgb[docs[e.b].unreadable ? "none" : docs[e.b].family] || rgb.edge;
      if (many && !lit) ctx.strokeStyle = rgba([(ca[0] + cb[0]) >> 1, (ca[1] + cb[1]) >> 1, (ca[2] + cb[2]) >> 1], a);
      else {
        const g = ctx.createLinearGradient(ax, ay, bx, by);
        g.addColorStop(0, rgba(ca, a));
        g.addColorStop(1, rgba(cb, a));
        ctx.strokeStyle = g;
      }
      ctx.lineWidth = (0.6 + 2.2 * e.weight) * (lit ? 1.25 : 1);
      ctx.setLineDash(e.kind === "same" ? [5, 4] : []);
      const [cx, cy] = edgePath(e, ax, ay, bx, by);
      ctx.stroke();
      ctx.setLineDash([]);
      if (e.kind === "link") {
        /* an arrowhead at the linked document's edge */
        const to = e.from === e.b ? [ax, ay, e.a] : [bx, by, e.b];
        const ang = Math.atan2(to[1] - cy, to[0] - cx), rr = screenR(to[2]) + 2;
        const px = to[0] - Math.cos(ang) * rr, py = to[1] - Math.sin(ang) * rr;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - Math.cos(ang - 0.45) * 7, py - Math.sin(ang - 0.45) * 7);
        ctx.lineTo(px - Math.cos(ang + 0.45) * 7, py - Math.sin(ang + 0.45) * 7);
        ctx.closePath();
        ctx.fillStyle = rgba(e.from === e.b ? ca : cb, Math.min(1, a + 0.2));
        ctx.fill();
      }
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
    if (sel || hov) {
      ctx.shadowColor = rgba(c, 0.85);
      ctx.shadowBlur = sel ? 18 : 10;
    }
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

  /* labels on pills, in order of priority, none over another */
  function drawLabels(list) {
    const placed = [];
    const overlaps = (b) => placed.some((p) => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0);
    list.sort((a, b) => b.priority - a.priority);
    ctx.textBaseline = "middle";
    for (const l of list) {
      ctx.font = l.group ? `600 11px ${SANS}` : `${l.bold ? 600 : 500} 12.5px ${SANS}`;
      const text = l.text.length > 40 ? l.text.slice(0, 38) + "…" : l.text;
      const shown = l.group ? text.toUpperCase() : text;
      const w = ctx.measureText(shown).width;
      const x0 = l.group ? l.x - w / 2 - 6 : l.x, y0 = l.y - 9;
      const box = { x0, y0, x1: x0 + w + 12, y1: y0 + 18 };
      if (box.x1 < 0 || box.x0 > size.w || box.y1 < 0 || box.y0 > size.h) continue;
      if (!l.must && overlaps(box)) continue;
      placed.push(box);
      ctx.globalAlpha = l.alpha ?? 1;
      if (!l.group) {
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(box.x0, box.y0, box.x1 - box.x0, 18, 9);
        else ctx.rect(box.x0, box.y0, box.x1 - box.x0, 18);
        ctx.fillStyle = rgba(rgb.panel, dark ? 0.78 : 0.82);
        ctx.fill();
        if (l.bold) { ctx.lineWidth = 1; ctx.strokeStyle = rgba(rgb.accent, 0.6); ctx.stroke(); }
      }
      ctx.fillStyle = l.group ? colours.dim : colours.ink;
      ctx.fillText(shown, box.x0 + 6, l.y + 0.5);
      ctx.globalAlpha = 1;
    }
  }

  function draw() {
    if (!ctx) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    drawGrid();
    if (!L || !app.corpus) { drawMini(); return; }
    const labels = [];
    drawGroups(labels);
    drawEdges(false);
    /* the nodes: faded ones first, the active ones on top */
    const order = [];
    for (let i = 0; i < L.n; i++) if (app.visible(i)) order.push(i);
    order.sort((a, b) => alpha[a] - alpha[b] || importance[a] - importance[b]);
    drawEdges(true);
    for (const i of order) {
      const [x, y] = toScreen(i), r = screenR(i);
      if (x < -r - 40 || y < -r - 40 || x > size.w + r + 40 || y > size.h + r + 40) continue;
      drawNode(i, x, y, r);
    }
    if (showLabels) {
      /* the budget: the most related, one a region of the screen, and the ones in focus */
      const sel = app.state.selected;
      const shownRank = rank.filter((i) => app.visible(i));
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
    } else if (app.state.selected >= 0 || hover >= 0) {
      const i = app.state.selected >= 0 ? app.state.selected : hover;
      const [x, y] = toScreen(i);
      labels.push({ text: app.corpus.docs[i].name, x: x + screenR(i) + 5, y, bold: true, must: true, priority: 4 });
    }
    drawLabels(labels);
    drawMini();
  }

  /* the minimap: every shown node as a dot, the view as a rectangle; a click or drag there moves the view */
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
      if (!app.visible(i)) continue;
      x0 = Math.min(x0, L.x[i]); x1 = Math.max(x1, L.x[i]); y0 = Math.min(y0, L.y[i]); y1 = Math.max(y1, L.y[i]);
    }
    if (!Number.isFinite(x0)) return;
    const pad = 8, k = Math.min((w - pad * 2) / Math.max(1, x1 - x0), (h - pad * 2) / Math.max(1, y1 - y0));
    const ox = pad + (w - pad * 2 - (x1 - x0) * k) / 2 - x0 * k, oy = pad + (h - pad * 2 - (y1 - y0) * k) / 2 - y0 * k;
    miniFrame = { k, ox, oy };
    for (let i = 0; i < L.n; i++) {
      if (!app.visible(i)) continue;
      const d = app.corpus.docs[i];
      mctx.fillStyle = d.unreadable ? colours.none : colours[d.family];
      mctx.globalAlpha = Math.max(0.3, alpha[i]);
      mctx.beginPath();
      mctx.arc(L.x[i] * k + ox, L.y[i] * k + oy, 1.8, 0, Math.PI * 2);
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

  /* the groups: topics by label propagation, or the top folders; each named by its heaviest words or its folder */
  const regroup = () => {
    const c = app.corpus;
    if (!c || !L) return;
    groupNames = [];
    if (groupMode === "folders") {
      const ids = new Map();
      groupOf = Int32Array.from(c.docs, (d) => {
        const top = d.path.includes("/") ? d.path.slice(0, d.path.indexOf("/")) : "";
        if (!top) return -1;
        if (!ids.has(top)) { ids.set(top, ids.size); groupNames.push(top); }
        return ids.get(top);
      });
    } else {
      groupOf = communities(c.docs.length, c.edges);
      const words = new Map();
      for (let i = 0; i < c.docs.length; i++) {
        const g = groupOf[i];
        if (!words.has(g)) words.set(g, new Map());
        for (const [t, w] of c.keywords(i, 8)) words.get(g).set(t, (words.get(g).get(t) || 0) + w);
      }
      for (const [g, m] of words) groupNames[g] = [...m].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t]) => t).join(" · ");
    }
    request();
  };

  const rebuild = (keep) => {
    const c = app.corpus;
    if (!c) { L = null; renderChrome(); request(); return; }
    const old = keep && L && L.n === c.docs.length ? L : null;
    L = createLayout(c.docs.length, c.edges);
    if (old) { L.x.set(old.x); L.y.set(old.y); L.alpha = 0.5; }
    const wd = new Float32Array(c.docs.length);
    for (const e of c.edges) { wd[e.a] += e.weight; wd[e.b] += e.weight; }
    const maxW = Math.max(0.001, ...wd);
    importance = Float32Array.from(wd, (w, i) => w * 1000 + Math.log10(1 + c.docs[i].text.length));
    radius = Float32Array.from(c.docs, (d, i) => (d.unreadable ? R_MIN : R_MIN + (R_MAX - R_MIN) * Math.sqrt(wd[i] / maxW)));
    rank = [...Array(c.docs.length).keys()].sort((a, b) => importance[b] - importance[a] || a - b);
    alpha = new Float32Array(c.docs.length).fill(1);
    alphaTo = new Float32Array(c.docs.length).fill(1);
    follow = !old;
    hover = -1;
    empty.hidden = c.docs.length > 0;
    renderChrome();
    regroup();
    retarget();
    if (reduced()) {
      layoutRun(L, 400);
      if (follow) fit(false);
    }
    request();
  };
  const renderChrome = () => {
    const c = app.corpus;
    for (const b of groupsSeg.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.groups === groupMode));
    labelsBtn.setAttribute("aria-pressed", String(showLabels));
    if (!c) {
      empty.hidden = false;
      empty.textContent = app.t("graph.empty");
      note.textContent = "";
      legend.innerHTML = "";
      canvas.setAttribute("aria-label", app.t("graph.empty"));
      return;
    }
    const n = c.docs.length.toLocaleString(app.lang), m = c.edges.length.toLocaleString(app.lang);
    note.textContent = app.t("graph.note", { nodes: n, edges: m });
    canvas.setAttribute("aria-label", app.t("graph.label", { nodes: n, edges: m }));
    const fams = FAMILIES.filter((f) => c.docs.some((d) => d.family === f && !d.unreadable));
    legend.innerHTML = fams.map((f) => `<span><span class="dot ${familyClass(f)}"></span>${esc(app.t("family." + f))}</span>`).join("") +
      (c.docs.some((d) => d.unreadable) ? `<span><span class="dot hollow"></span>${esc(app.t("family.none"))}</span>` : "");
    clearBtn.hidden = app.state.selected < 0;
  };

  /* picking: the nearest shown node under the pointer */
  const nodeAt = (sx, sy) => {
    if (!L) return -1;
    let best = -1, bestD = Infinity;
    for (let i = 0; i < L.n; i++) {
      if (!app.visible(i)) continue;
      const [x, y] = toScreen(i);
      const r = screenR(i) + 4;
      const d = (x - sx) * (x - sx) + (y - sy) * (y - sy);
      if (d <= r * r && d < bestD) { best = i; bestD = d; }
    }
    return best;
  };
  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const showTip = (i, sx, sy) => {
    if (i < 0) { tip.hidden = true; return; }
    const d = app.corpus.docs[i], related = app.corpus.neighbours(i).length;
    const kw = d.unreadable ? "" : app.corpus.keywords(i, 4).map(([t]) => t).join(", ");
    tip.innerHTML = `<div class="tn"><span class="dot ${familyClass(d.family)}${d.unreadable ? " hollow" : ""}"></span><b>${esc(d.name)}</b></div><div class="tp">${esc(folderOf(d.path) || app.state.folderName)} · ${esc(app.t("family." + d.family))}</div>` +
      (d.unreadable ? `<div class="tp">${esc(app.t("why." + d.unreadable.why, { ext: d.ext, modern: d.ext + "x" }))}</div>` : `<div class="tp">${esc(app.t("graph.related", { n: related }))}${kw ? " · " + esc(kw) : ""}</div>`);
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(size.w - w - 8, sx + 16)) + "px";
    tip.style.top = Math.max(8, Math.min(size.h - h - 8, sy + 16)) + "px";
  };

  let drag = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (!L) return;
    canvas.setPointerCapture(e.pointerId);
    const [sx, sy] = local(e);
    const i = nodeAt(sx, sy);
    drag = { i, sx, sy, tx: view.tx, ty: view.ty, moved: false };
    canvas.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!L) return;
    const [sx, sy] = local(e);
    if (drag) {
      if (!drag.moved && Math.abs(sx - drag.sx) + Math.abs(sy - drag.sy) > 3) {
        drag.moved = true;
        follow = false;
        flight = null;
        if (drag.i >= 0) { L.fixed[drag.i] = 1; layoutReheat(L, 0.15); L.alphaTarget = 0.1; }
      }
      if (!drag.moved) return;
      if (drag.i >= 0) {
        const [wx, wy] = toWorld(sx, sy);
        L.x[drag.i] = wx;
        L.y[drag.i] = wy;
      } else {
        view.tx = drag.tx + sx - drag.sx;
        view.ty = drag.ty + sy - drag.sy;
      }
      tip.hidden = true;
      request();
      return;
    }
    const i = nodeAt(sx, sy);
    canvas.classList.toggle("over", i >= 0);
    if (i !== hover) { hover = i; retarget(); }
    showTip(i, sx, sy);
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    canvas.classList.remove("dragging");
    if (d.i >= 0 && d.moved) { L.fixed[d.i] = 0; L.alphaTarget = 0; request(); }
    if (!d.moved) app.select(d.i);
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", () => { drag = null; canvas.classList.remove("dragging"); });
  canvas.addEventListener("pointerleave", () => { if (hover >= 0) { hover = -1; retarget(); } tip.hidden = true; });
  canvas.addEventListener("wheel", (e) => {
    if (!L) return;
    e.preventDefault();
    follow = false;
    flight = null;
    const [sx, sy] = local(e);
    zoomAt(sx, sy, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)), false);
  }, { passive: false });
  const zoomAt = (sx, sy, by, animate = true) => {
    const k = Math.min(8, Math.max(0.03, view.k * by));
    fly({ k, tx: sx - ((sx - view.tx) / view.k) * k, ty: sy - ((sy - view.ty) / view.k) * k }, animate);
  };
  canvas.addEventListener("keydown", (e) => {
    if (!L) return;
    const sel = app.state.selected;
    if (e.key === "Escape") { if (sel >= 0) { e.preventDefault(); app.select(-1); } return; }
    if (e.key === "+" || e.key === "=") { e.preventDefault(); follow = false; zoomAt(size.w / 2, size.h / 2, 1.3); return; }
    if (e.key === "-") { e.preventDefault(); follow = false; zoomAt(size.w / 2, size.h / 2, 1 / 1.3); return; }
    if (e.key === "0") { e.preventDefault(); follow = true; fit(); return; }
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    if (sel < 0) {
      const first = rank.find((i) => app.visible(i));
      if (first !== undefined) app.select(first);
      return;
    }
    const near = app.corpus.neighbours(sel).filter((x) => app.visible(x.doc));
    if (!near.length) return;
    cycle = (e.key === "ArrowRight" || e.key === "ArrowDown" ? cycle + 1 : cycle - 1 + near.length) % near.length;
    app.select(near[cycle].doc);
  });
  clearBtn.addEventListener("click", () => app.select(-1));
  document.getElementById("gfit").addEventListener("click", () => { follow = true; fit(); });
  document.getElementById("gzoomin").addEventListener("click", () => { follow = false; zoomAt(size.w / 2, size.h / 2, 1.3); });
  document.getElementById("gzoomout").addEventListener("click", () => { follow = false; zoomAt(size.w / 2, size.h / 2, 1 / 1.3); });
  groupsSeg.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-groups]");
    if (!b) return;
    groupMode = b.dataset.groups;
    renderChrome();
    regroup();
  });
  labelsBtn.addEventListener("click", () => { showLabels = !showLabels; renderChrome(); request(); });

  /* a selection flies to it and its neighbours, unless they are already in view */
  const reveal = (i) => {
    if (!L || i < 0) return;
    const ids = [i, ...app.corpus.neighbours(i).map((x) => x.doc)];
    const inView = ids.every((j) => { const [x, y] = toScreen(j); return x > 40 && y > 40 && x < size.w - 200 && y < size.h - 40; });
    if (inView) return;
    const to = frameOf(ids, Math.max(view.k, 1.6));
    if (to) { follow = false; fly(to, true); }
  };
  app.on("select", (i) => {
    /* the reader opening narrows the canvas: measure again before deciding what is in view */
    resize();
    cycle = -1;
    clearBtn.hidden = i < 0;
    if (i >= 0 && app.corpus) {
      const near = app.corpus.neighbours(i);
      live.textContent = app.corpus.docs[i].name + ". " + app.t("graph.related", { n: near.length }) + (near.length ? ": " + near.slice(0, 5).map((x) => app.corpus.docs[x.doc].name).join(", ") : "");
    } else live.textContent = "";
    retarget();
    reveal(i);
  });
  app.on("corpus", () => rebuild(false));
  app.on("edges", () => rebuild(true));
  app.on("filter", () => { if (!(follow && fit())) request(); });
  app.on("query", retarget);
  app.on("look", () => { readColours(); request(); });
  app.on("lang", renderChrome);
  app.on("resize", resize);
  app.on("view", (v) => { if (v === "graph") requestAnimationFrame(resize); });
  if (window.matchMedia) window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { readColours(); request(); });
  new ResizeObserver(resize).observe(canvas);
  readColours();
  renderChrome();
  return { fit, layout: () => L, view: () => view, screenOf: (i) => (L ? toScreen(i) : null), groups: () => ({ mode: groupMode, of: groupOf, names: groupNames }) };
}
