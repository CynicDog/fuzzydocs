// SPDX-License-Identifier: Apache-2.0
// The dictionary's map of meaning: every word of the folder's space of meaning (LSA) worth a place, at once, in 3D.
// The words are the dictionary's concepts (a term's names folded into one) and the folder's strongest words (the
// longest rows of V Σ), MAP_WORDS of them. With "Show all terms" (off at first), every other term of the dictionary
// is there too: one the folder's text does not name as a word of the space (its names absent, or of several words),
// placed by its names and definitions (the corpus's placeTerm, a query's place) on the same directions, so the rest
// stay where they were, and drawn as a ring, not a dot; their vectors are seen along their three main directions (domain/relevance's
// principalAxes, a PCA of the words' unit vectors, which spreads them better than the space's own first three
// directions, the first of which is mostly how common a word is), a fourth direction as each word's colour (blue −,
// red +), as a term's own map of its words colours them (./space.js). The places are the same each time.
//
// A field of stars: every word always there. One word is the focal point, at first the dictionary's term with the
// strongest loading in the space (the longest row of V Σ): the camera turns round it (a drag whirls the field round
// it, the wheel zooms); its nearest glow, joined to it by faint spokes with their cosines, drawn as a term's map draws
// them; every other star is fainter and smaller the less alike it is to the focal word and the farther from the
// camera. A word clicked becomes the focal point: the camera's pivot flies to it, and only the light changes. A word
// typed is jumped to; a term double-clicked opens its page. Under the map, what is known of the focal word
// (./mapdetail.js, drawn by the page's `detail`): its nearest terms, where it is used, its IT meta.
//
// A frame projects every word at once into typed arrays (domain/graph's projectPoints) and draws them far to near in
// MAP_BANDS slices of depth, each slice's words gathered by colour into one path: a few dozen calls for thousands of
// words. Frames are drawn only while something moves; while it moves, only the focal point and its nearest are named.

import { createCamera, lerpCamera, projection, projectPoints } from "../../domain/graph/index.js";
import { placeOnAxes, principalAxes } from "../../domain/relevance/index.js";
import { esc } from "../app/index.js";
import { bindOrbit, drawGizmo, fitCanvas, lessMotion } from "../orbit/index.js";
import { spColour } from "./space.js";

/* the folder's words placed beside the dictionary's terms; the nearest a focal point is joined to; the words named
   nearest the camera at rest */
const MAP_WORDS = 1800, MAP_NEAR = 12, MAP_NAMED = 6, MAP_TERMS = 10;
const MAP_FLY_MS = 600, MAP_IDLE_MS = 140, MAP_BANDS = 6, MAP_HUES = 11, MAP_GLOW = 4;
const MAP_SANS = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
const MAP_MONO = 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
const CONCEPT = "∷";
/* a word worth a place: not a code, not a number, more than a letter (as the corpus's explainNear keeps) */
const mapWordKept = (t) => t.startsWith(CONCEPT) || (!/\d{3,}/.test(t) && !/^[\d.,e+-]+$/i.test(t) && t.length > 1);
const mapEase = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

/* the scene of a space, for a dictionary: made once */
const mapMade = new WeakMap();
/* the focal point and the camera, kept while the page is drawn again */
let mapKept = null;
/* "Show all terms": the terms the folder's text does not name on the map too; off at first, kept while the page is open */
let mapAll = false;

/**
 * Every word of the map: its key, name and term, its unit vector, its place (all but the farthest twentieth within a
 * radius of 1) and its colour (−1 to 1).
 * @param {any} c the corpus
 * @param {any[]} terms the dictionary's terms
 * @param {boolean} [all] every term: those the folder does not name too, placed by their names and definitions
 */
export function meaningScene(c, terms, all = false) {
  const lsa = c && c.lsa;
  if (!lsa) return null;
  const was = mapMade.get(lsa);
  if (was && was.terms === terms && was.scenes[all ? 1 : 0]) return was.scenes[all ? 1 : 0];
  /* the map with every term: the folder's map, and the other terms put on it by its own directions */
  if (all) {
    const base = meaningScene(c, terms, false), scene = { ...base, nodes: [...base.nodes], index: new Map(base.index) };
    for (const name of ["X", "Y", "Z", "C", "V"]) scene[name] = base[name].slice();
    for (const t of terms || []) {
      if (scene.index.has(CONCEPT + t.id)) continue;
      const vec = c.placeTerm ? c.placeTerm(t) : null;
      if (vec) scenePut(scene, Float64Array.from(vec), { key: CONCEPT + t.id, j: -1, name: t.name, term: t, len: 0, placed: true });
    }
    mapMade.get(lsa).scenes[1] = scene;
    return scene;
  }
  const k = lsa.k, byId = new Map((terms || []).map((t) => [t.id, t]));
  const lengthOf = (j) => { let s = 0; for (let x = 0; x < k; x++) s += (lsa.termVecs[j * k + x] * lsa.sigma[x]) ** 2; return s; };
  const concepts = [], words = [];
  for (const [key, j] of lsa.terms) {
    if (key.startsWith(CONCEPT)) { const t = byId.get(Number(key.slice(1))); if (t) concepts.push({ key, j, name: t.name, term: t, len: lengthOf(j) }); }
    else if (mapWordKept(key)) words.push({ key, j, name: key, term: null, len: lengthOf(j) });
  }
  const strongest = (a, b) => b.len - a.len || (a.key < b.key ? -1 : 1);
  const nodes = [...concepts.sort(strongest), ...words.sort(strongest).slice(0, MAP_WORDS)];
  const N = nodes.length, V = new Float32Array(N * k);
  nodes.forEach((nd, i) => {
    let s = 0;
    for (let x = 0; x < k; x++) { const v = lsa.termVecs[nd.j * k + x] * lsa.sigma[x]; V[i * k + x] = v; s += v * v; }
    const l = Math.sqrt(s) || 1;
    for (let x = 0; x < k; x++) V[i * k + x] /= l;
  });
  const { at, spread, mean, axes } = principalAxes(V, N, k, 4);
  /* scaled so that all but the farthest twentieth lie within 1, the far ones drawn in (r^0.75) */
  const r = Array.from({ length: N }, (_x, i) => Math.hypot(at[i * 4], at[i * 4 + 1], at[i * 4 + 2])).sort((a, b) => a - b);
  const r95 = r[Math.floor(N * 0.95)] || 1;
  const c4 = Array.from({ length: N }, (_x, i) => Math.abs(at[i * 4 + 3])).sort((a, b) => a - b)[Math.floor(N * 0.95)] || 1;
  const X = new Float64Array(N), Y = new Float64Array(N), Z = new Float64Array(N), C = new Float32Array(N);
  const placeAt = (p, i) => {
    const d = Math.hypot(p[0], p[1], p[2]) / r95, s = d > 0 ? Math.pow(d, 0.75) / d / r95 : 0;
    X[i] = p[0] * s; Y[i] = p[1] * s; Z[i] = p[2] * s;
    C[i] = Math.max(-1, Math.min(1, p[3] / c4));
  };
  for (let i = 0; i < N; i++) placeAt([at[i * 4], at[i * 4 + 1], at[i * 4 + 2], at[i * 4 + 3]], i);
  const scene = { lsa, nodes, k, V, X, Y, Z, C, N, spread, index: new Map(nodes.map((n, i) => [n.key, i])), place: { mean, axes, r95, c4 } };
  mapMade.set(lsa, { terms, scenes: [scene, null] });
  return scene;
}

/** A vector put on a scene where its directions place it, as a node: its index. */
function scenePut(scene, v, node) {
  const k = scene.k, l = Math.hypot(...v) || 1;
  const grow = (a, n) => { const b = new (a.constructor)(n); b.set(a); return b; };
  const i = scene.N, { mean, axes, r95, c4 } = scene.place;
  scene.N++;
  for (const name of ["X", "Y", "Z", "C"]) scene[name] = grow(scene[name], scene.N);
  scene.V = grow(scene.V, scene.N * k);
  for (let c = 0; c < k; c++) scene.V[i * k + c] = v[c] / l;
  const p = placeOnAxes(v, mean, axes), d = Math.hypot(p[0], p[1], p[2]) / r95, s = d > 0 ? Math.pow(d, 0.75) / d / r95 : 0;
  scene.X[i] = p[0] * s; scene.Y[i] = p[1] * s; scene.Z[i] = p[2] * s;
  scene.C[i] = Math.max(-1, Math.min(1, p[3] / c4));
  scene.nodes.push(node);
  scene.index.set(node.key, i);
  return i;
}

/**
 * A word of the space (one typed): its index on the map, or, when the map has not got it, put on it where the map's
 * directions place it.
 * @returns {number} -1 when the space has not the word either
 */
export function sceneAdd(scene, word) {
  /* a word folded into a concept is the concept */
  const lsa = scene.lsa, key = lsa.fold.get(word) || word;
  if (scene.index.has(key)) return scene.index.get(key);
  const k = scene.k, j = lsa.terms.get(key);
  if (j === undefined || !mapWordKept(key)) return -1;
  return scenePut(scene, Float64Array.from({ length: k }, (_x, c) => lsa.termVecs[j * k + c] * lsa.sigma[c]), { key, j, name: key, term: null, len: 0 });
}

/**
 * Every word's cosine with one word of the map, and that word's nearest, nearest first.
 * @returns {{ cos: Float32Array, near: { i: number, cos: number }[] }}
 */
export function sceneNearest(scene, i, limit = MAP_NEAR) {
  const { V, k, N } = scene, cos = new Float32Array(N), out = [];
  for (let j = 0; j < N; j++) {
    let dot = 0;
    for (let x = 0; x < k; x++) dot += V[i * k + x] * V[j * k + x];
    cos[j] = dot;
    if (j !== i) out.push([j, dot]);
  }
  out.sort((a, b) => b[1] - a[1]);
  return { cos, near: out.slice(0, limit).map(([j, c]) => ({ i: j, cos: c })) };
}

/**
 * Mounts the map in `host`.
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ terms: any[], open: (id: number) => void, detail?: (el: HTMLElement, w: { key: string, name: string, term: any, near: { term: any, cos: number }[] }) => void }} o
 *   the dictionary's terms; a term's page opened; the focal word's cards drawn under the map
 */
export function mountMeaningMap(host, app, o) {
  const c = app.corpus, S = c ? meaningScene(c, o.terms, mapAll) : null;
  if (!S || !S.N) { host.innerHTML = `<p class="thint">${esc(app.t("map.none"))}</p>`; return; }
  host.innerHTML = `<div class="tmap"><div class="mmbar"><span class="thint mmsay" aria-live="polite"></span><span class="grow"></span>` +
    `<label class="mmall"><input type="checkbox"${mapAll ? " checked" : ""}> ${esc(app.t("map.all"))}</label>` +
    `<form class="mmfind"><input type="search" placeholder="${esc(app.t("map.find"))}" aria-label="${esc(app.t("map.find"))}"></form></div>` +
    `<canvas class="spmap mmcanvas" tabindex="0" role="img"></canvas><div class="mmdetail" aria-live="polite"></div></div>`;
  const canvas = /** @type {HTMLCanvasElement} */ (host.querySelector(".mmcanvas")), ctx = canvas.getContext("2d"), say = host.querySelector(".mmsay");
  const detailEl = /** @type {HTMLElement} */ (host.querySelector(".mmdetail"));
  let { N, X, Y, Z, C, nodes } = S, P = projection(N);
  /* the scene's arrays again, after a word was put on it */
  const sync = () => { ({ N, X, Y, Z, C, nodes } = S); if (P.sx.length !== N) P = projection(N); };
  let size = fitCanvas(canvas), colours = {};
  const fitZoom = () => Math.max(60, Math.min(size.w, size.h) * 0.42);
  const kept = mapKept && mapKept.lsa === S.lsa ? mapKept : null;
  let focus = kept ? S.index.get(kept.key) ?? 0 : 0, near = [], hover = -1, sim = new Float32Array(N);
  let cam = kept ? { ...kept.cam } : createCamera({ yaw: 0.6, pitch: -0.35, zoom: fitZoom(), tx: X[focus], ty: Y[focus], tz: Z[focus] });
  let flight = null, frame = 0, lastMove = 0, grabbed = false, idle = 0;
  const view = () => ({ cx: size.w / 2, cy: size.h / 2, radius: 1 });
  const request = () => { if (!frame) frame = requestAnimationFrame(tick); };
  const moving = () => grabbed || !!flight || performance.now() - lastMove < MAP_IDLE_MS;
  const remember = () => { mapKept = { lsa: S.lsa, key: nodes[focus].key, get cam() { return { ...cam }; } }; };

  /** A word made the focal point: the camera's pivot flies to it. */
  const setFocus = (i, animate = true) => {
    focus = i;
    ({ cos: sim, near } = sceneNearest(S, i));
    const to = { ...cam, tx: X[i], ty: Y[i], tz: Z[i], panX: 0, panY: 0 };
    if (!animate || lessMotion()) { cam = to; flight = null; }
    else flight = { from: { ...cam }, to, t0: performance.now() };
    canvas.setAttribute("aria-label", app.t("space.map3", { term: nodes[i].name }));
    say.textContent = "";
    remember();
    request();
    showDetail();
  };
  /* the focal word's cards: the dictionary's terms nearest it first */
  const showDetail = () => {
    if (!o.detail) return;
    const terms = [];
    for (let j = 0; j < N; j++) if (j !== focus && nodes[j].term) terms.push(j);
    terms.sort((a, b) => sim[b] - sim[a]);
    const nd = nodes[focus];
    o.detail(detailEl, { key: nd.key, name: nd.name, term: nd.term, placed: !!nd.placed, near: terms.slice(0, MAP_TERMS).map((j) => ({ term: nodes[j].term, cos: sim[j] })) });
  };
  /* a term among the cards: the map turned to it */
  detailEl.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-mm-focus]");
    if (!b) return;
    e.stopPropagation();
    const i = S.index.get(CONCEPT + b.dataset.mmFocus);
    if (i !== undefined && i !== focus) { setFocus(i); canvas.scrollIntoView({ block: "nearest", behavior: lessMotion() ? "auto" : "smooth" }); }
  });

  function tick() {
    frame = 0;
    if (!canvas.isConnected) return;
    if (flight) {
      const u = Math.min(1, (performance.now() - flight.t0) / MAP_FLY_MS);
      cam = lerpCamera(flight.from, flight.to, mapEase(u));
      if (u >= 1) flight = null;
    }
    draw();
    if (flight) request();
  }

  const readColours = () => {
    const cs = getComputedStyle(canvas), v = (n, f) => cs.getPropertyValue(n).trim() || f;
    colours = { ink: v("--ink", "#222"), dim: v("--dim", "#666"), faint: v("--faint", "#999"), panel: v("--panel", "#fff"), line: v("--line", "#ddd"), accent: v("--accent", "#3b7dd8") };
  };
  /* the depth of a word as a fade and a size: 1 the nearest shown, 0.3 the farthest; at or behind the eye, not drawn */
  let fmin = 1, frange = 0;
  const seen = (i) => P.z[i] > -2.2;
  const fade = (i) => (frange < 1e-4 ? 1 : 0.3 + 0.7 * Math.max(0, Math.min(1, (P.f[i] - fmin) / frange)));
  const zoomScale = () => Math.min(1.8, Math.max(0.7, Math.sqrt(cam.zoom / fitZoom())));
  const dotR = (i) => (nodes[i].term ? 3.4 : 2.4) * Math.min(2.5, P.f[i]) * zoomScale();
  const nearR = (i, cos) => (4 + cos * 3) * Math.min(2.5, P.f[i]);
  const hueOf = (q) => spColour((q / (MAP_HUES - 1)) * 2 - 1);
  /* how much a word stands out: by its cosine with the focal word, 0 (unrelated) to 1, in MAP_GLOW steps */
  const glow = (i) => Math.max(0, Math.min(1, (sim[i] - 0.15) / 0.6));
  const glowStep = (i) => Math.round(glow(i) * (MAP_GLOW - 1));

  function draw() {
    size = fitCanvas(canvas);
    readColours();
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    projectPoints(cam, view(), X, Y, Z, N, P);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < N; i++) if (seen(i)) { lo = Math.min(lo, P.f[i]); hi = Math.max(hi, P.f[i]); }
    fmin = Number.isFinite(lo) ? lo : 1;
    frange = Number.isFinite(hi) ? hi - lo : 0;
    const motion = moving(), lit = new Set([focus, ...near.map((x) => x.i)]);
    /* every other word a star, far to near in slices of depth, each slice's gathered by colour and by how alike it is
       to the focal word: fainter and smaller the farther in depth (a fog) and the less alike */
    const bands = Array.from({ length: MAP_BANDS }, () => new Map()), rings = Array.from({ length: MAP_BANDS }, () => new Map());
    for (let i = 0; i < N; i++) {
      if (!seen(i) || lit.has(i)) continue;
      const x = P.sx[i], y = P.sy[i];
      if (x < -10 || y < -10 || x > size.w + 10 || y > size.h + 10) continue;
      const b = frange < 1e-4 ? MAP_BANDS - 1 : Math.min(MAP_BANDS - 1, Math.floor(((P.f[i] - fmin) / frange) * MAP_BANDS)), q = Math.round(((C[i] + 1) / 2) * (MAP_HUES - 1));
      const g = glowStep(i), key = g * MAP_HUES + q, into = nodes[i].placed ? rings : bands;
      let path = into[b].get(key);
      if (!path) { path = new Path2D(); into[b].set(key, path); }
      const r = dotR(i) * (0.8 + (0.6 * g) / (MAP_GLOW - 1));
      path.moveTo(x + r, y);
      path.arc(x, y, r, 0, Math.PI * 2);
    }
    bands.forEach((band, b) => {
      const fog = 0.25 + (0.75 * (b + 0.5)) / MAP_BANDS;
      for (const [key, path] of band) {
        const g = Math.floor(key / MAP_HUES);
        ctx.globalAlpha = fog * (0.35 + (0.6 * g) / (MAP_GLOW - 1));
        ctx.fillStyle = hueOf(key % MAP_HUES);
        ctx.fill(path);
      }
      /* a term placed by its names and definitions, not named in the folder: a ring */
      ctx.lineWidth = 0.9;
      for (const [key, path] of rings[b]) {
        const g = Math.floor(key / MAP_HUES);
        ctx.globalAlpha = fog * (0.45 + (0.55 * g) / (MAP_GLOW - 1));
        ctx.strokeStyle = hueOf(key % MAP_HUES);
        ctx.stroke(path);
      }
    });
    /* the spokes from the focal point to its nearest, nearer the stronger, as a term's map draws them */
    const fx = P.sx[focus], fy = P.sy[focus];
    ctx.strokeStyle = colours.accent;
    ctx.lineCap = "round";
    for (const x of [...near].sort((a, b) => P.f[a.i] - P.f[b.i])) {
      if (!seen(x.i)) continue;
      ctx.globalAlpha = fade(x.i) * 0.45;
      ctx.lineWidth = (0.6 + 1.2 * x.cos) * 1.15;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(P.sx[x.i], P.sy[x.i]);
      ctx.stroke();
    }
    for (const x of [...near].sort((a, b) => P.f[a.i] - P.f[b.i])) {
      if (!seen(x.i)) continue;
      /* the focal word's nearest glow */
      ctx.globalAlpha = Math.max(0.35, fade(x.i));
      ctx.beginPath();
      ctx.arc(P.sx[x.i], P.sy[x.i], nearR(x.i, x.cos), 0, Math.PI * 2);
      ctx.fillStyle = ctx.shadowColor = spColour(C[x.i]);
      ctx.shadowBlur = motion ? 0 : 10;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2;
      ctx.strokeStyle = colours.panel;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (seen(focus)) {
      ctx.beginPath();
      ctx.arc(fx, fy, 9, 0, Math.PI * 2);
      ctx.fillStyle = colours.accent;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = colours.panel;
      ctx.stroke();
    }
    labels(motion, lit);
    drawGizmo(ctx, 40, size.h - 40, 20, cam, { ink: colours.ink, panel: colours.panel });
  }

  /* names: the focal point's under it; its nearest on pills with their cosines, outward from it, stacked so that none
     meets another; the hovered; at rest, the few nearest the camera */
  function labels(motion, lit) {
    const placed = [], free = (b) => !placed.some((p) => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1]);
    ctx.textBaseline = "middle";
    const fx = P.sx[focus], fy = P.sy[focus];
    if (seen(focus)) {
      ctx.font = `700 12px ${MAP_SANS}`;
      const w = ctx.measureText(nodes[focus].name).width;
      placed.push([fx - w / 2 - 4, fy + 14, fx + w / 2 + 4, fy + 32], [fx - 10, fy - 10, fx + 10, fy + 10]);
      ctx.fillStyle = colours.ink;
      ctx.textAlign = "center";
      ctx.fillText(nodes[focus].name, fx, fy + 24);
      ctx.textAlign = "start";
    }
    const pill = (i, name, cos, alpha, r) => {
      ctx.font = `500 12px ${MAP_SANS}`;
      const nw = ctx.measureText(name).width;
      ctx.font = `10.5px ${MAP_MONO}`;
      const cw = cos === null ? 0 : ctx.measureText(cos.toFixed(2)).width + 6, w = nw + cw + 18;
      const px = P.sx[i], py = P.sy[i], right = px >= fx;
      /* outward from the focal point; else shifted up or down a row, with a leader; else on the other side */
      let box = null;
      for (const side of [right, !right]) {
        for (const dy of [0, -22, 22, -44, 44]) {
          const lx = side ? px + r + 6 : px - r - 6 - w, b = [lx, py - 10 + dy, lx + w, py + 10 + dy];
          if (b[0] < 2 || b[2] > size.w - 2 || b[1] < 2 || b[3] > size.h - 2 || !free(b)) continue;
          box = { b, side, dy };
          break;
        }
        if (box) break;
      }
      if (!box) return;
      placed.push(box.b);
      ctx.globalAlpha = alpha;
      if (box.dy) {
        ctx.strokeStyle = colours.faint;
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(box.side ? box.b[0] : box.b[2], py + box.dy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(box.b[0], box.b[1], w, 20, 10);
      else ctx.rect(box.b[0], box.b[1], w, 20);
      ctx.fillStyle = colours.panel;
      ctx.fill();
      ctx.strokeStyle = i === hover ? colours.accent : colours.line;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = colours.ink;
      ctx.font = `500 12px ${MAP_SANS}`;
      ctx.fillText(name, box.b[0] + 9, box.b[1] + 10.5);
      if (cos !== null) { ctx.fillStyle = colours.dim; ctx.font = `10.5px ${MAP_MONO}`; ctx.fillText(cos.toFixed(2), box.b[0] + 9 + nw + 6, box.b[1] + 10.5); }
      ctx.globalAlpha = 1;
    };
    for (const x of [...near].sort((a, b) => b.cos - a.cos)) if (seen(x.i)) pill(x.i, nodes[x.i].name, x.cos, Math.max(0.45, fade(x.i)), nearR(x.i, x.cos));
    if (hover >= 0 && !lit.has(hover) && seen(hover)) pill(hover, nodes[hover].name, null, 1, dotR(hover));
    if (motion) return;
    const nearest = [];
    for (let i = 0; i < N; i++) if (seen(i) && !lit.has(i) && i !== hover && P.sx[i] > 0 && P.sy[i] > 0 && P.sx[i] < size.w && P.sy[i] < size.h) nearest.push(i);
    /* the few that stand out most: near the camera and alike the focal word */
    nearest.sort((a, b) => P.f[b] * (0.3 + glow(b)) - P.f[a] * (0.3 + glow(a)));
    for (const i of nearest.slice(0, MAP_NAMED)) pill(i, nodes[i].name, null, 0.75, dotR(i));
  }

  const nodeAt = (sx, sy) => {
    let best = -1, bestD = Infinity;
    const lit = new Set([focus, ...near.map((x) => x.i)]);
    for (let i = 0; i < N; i++) {
      if (!seen(i)) continue;
      const r = (lit.has(i) ? 8 : dotR(i)) + 4, dx = P.sx[i] - sx, dy = P.sy[i] - sy, d = dx * dx + dy * dy;
      if (d <= r * r && d < bestD) { best = i; bestD = d; }
    }
    return best;
  };
  const moved = () => {
    lastMove = performance.now();
    flight = null;
    request();
    clearTimeout(idle);
    idle = setTimeout(request, MAP_IDLE_MS + 20);
  };
  bindOrbit(canvas, {
    camera: () => cam,
    view,
    changed: moved,
    grabbed: (on) => { grabbed = on; canvas.classList.toggle("dragging", on); if (!on) moved(); },
    tap: (sx, sy) => { const i = nodeAt(sx, sy); if (i >= 0 && i !== focus) setFocus(i); },
    hover: (sx, sy) => { const i = nodeAt(sx, sy); canvas.classList.toggle("over", i >= 0); if (i !== hover) { hover = i; request(); } },
    double: (sx, sy) => { const i = nodeAt(sx, sy), t = nodes[i >= 0 ? i : focus].term; if (t) o.open(t.id); },
    zoomMin: 20,
    zoomMax: 40000,
  });
  canvas.addEventListener("pointerleave", () => { if (hover >= 0) { hover = -1; request(); } });
  /* every term, or the folder's: the map made again, its focal point kept when it is still there */
  host.querySelector(".mmall input").addEventListener("change", (e) => { mapAll = /** @type {HTMLInputElement} */ (e.target).checked; mountMeaningMap(host, app, o); });
  host.querySelector(".mmfind").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = /** @type {HTMLInputElement} */ (host.querySelector(".mmfind input")), word = input.value.trim();
    if (!word) return;
    /* a term by its name, a word of the map by its own, else the word as the corpus reads it */
    const low = word.toLowerCase(), t = o.terms.find((x) => x.name.toLowerCase() === low || (x.korean || "").toLowerCase() === low);
    let i = t ? S.index.get(CONCEPT + t.id) : undefined;
    /* a term of the dictionary the folder's map has not: said so, not another word put in its place */
    if (t && i === undefined && !mapAll) { say.textContent = app.t("map.notInFolder", { word: t.name }); return; }
    if (i === undefined) i = nodes.findIndex((n) => n.name.toLowerCase() === low);
    if (i === undefined || i < 0) { const ex = c.explainNear(word, 1); i = ex ? sceneAdd(S, ex.base.term) : -1; sync(); }
    if (i >= 0) { input.value = ""; setFocus(i); return; }
    say.textContent = app.t("map.notFound", { word });
  });
  new ResizeObserver(() => request()).observe(canvas);
  setFocus(focus, false);
  /* for the tests: the focal point, its nearest on the screen, the camera, a frame's cost */
  canvas.mapProbe = () => ({ all: mapAll, n: N, terms: nodes.filter((x) => x.term).length, placed: nodes.filter((x) => x.placed).length, firstPlaced: (nodes.find((x) => x.placed) || { name: "" }).name, focus: nodes[focus].name, term: nodes[focus].term ? nodes[focus].term.id : -1, focusPlaced: !!nodes[focus].placed, at: [X[focus], Y[focus], Z[focus]], cam: { ...cam }, moving: !!flight, near: near.map((x) => ({ name: nodes[x.i].name, cos: x.cos, x: P.sx[x.i], y: P.sy[x.i] })), drawTimed: () => { const t = performance.now(); draw(); return performance.now() - t; } });
}
