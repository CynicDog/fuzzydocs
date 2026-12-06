// SPDX-License-Identifier: Apache-2.0
// The network in 3D: each document where the force layout put it on the plane, and at a depth (domain/graph's
// layoutDepth) seeded by the first main direction of the space of meaning, so that documents about the same lie at
// about the same depth. Seen from the front the 3D graph is the 2D one: switching turns the camera from the front and
// lifts the depths out of the plane over TURN_MS, and back.
//
// A frame projects every node at once into typed arrays (domain/graph's projectPoints), then draws far to near in
// BANDS slices of depth, each slice's nodes gathered by colour and fade into one path, filled once and outlined once:
// a few dozen calls a frame, not a few thousand. Links are straight, gathered the same way by their colours and their
// fade with depth. Nearer is larger and stronger; farther smaller and fainter. While the view moves (a drag, the
// wheel, a flight) only each document's strongest link is drawn and no name but the selection's; IDLE_MS after it
// stops the whole frame is drawn once, with the names of the nearest and most related documents and the topics'.
// Nothing is drawn when nothing moves.

import { createCamera, layoutDepth, lerpCamera, perspective, projection, projectPoints, sceneBounds, zoomAbout } from "../../domain/graph/index.js";
import { bindOrbit, drawGizmo, lessMotion } from "../orbit/index.js";

/* the least a document or link away from the selection is drawn with in 3D, before the fade of depth */
const DIM3 = 0.25;
const TURN_MS = 650, FLY3_MS = 450, DEPTH_MS = 420, IDLE_MS = 140;
const BANDS = 8;
/* links behind the lit ones, at rest and while moving: the most drawn, and the most a document keeps */
const BACK3_IDLE = 3000, BACK3_MOVING = 900, PER3_IDLE = 3, PER3_MOVING = 1;
const LIT3_MANY = 240, LIT3_ALL = 900, OWN3 = 12, LABEL3_TOP = 30;
/** Where the camera rests in 3D: turned a little left, tipped a little down. */
const REST3 = { yaw: -0.5, pitch: 0.36 };
const ease3 = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const rgba3 = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/**
 * The 3D graph, drawn on the graph's canvas with the graph's state (`h`, read through its getters).
 * @param {any} h
 */
export function createGraph3d(h) {
  const { app, canvas, ctx } = h;
  let cam = createCamera(), mode = "2d", turn = null, flight = null, lastMove = 0, grabbed = false, idleTimer = 0;
  /* how far the depths are out of the plane, 0 (flat, 2D) to 1 */
  let lift = 0;
  /* the depths: made for a layout once it has settled (and before, for the place it had then), eased when made again */
  let depth = null, depthFrom = null, depthT0 = 0;
  let P = projection(0), Z = new Float64Array(0), Y = new Float64Array(0), sceneR = 1;
  let drawn = [];
  const size = () => h.size();
  const view = () => ({ cx: size().w / 2, cy: size().h / 2, radius: sceneR });
  const request = () => h.request();

  /* the seed of the depths: each document's place along the first main direction of the space of meaning (power
     iteration over the documents' vectors, centred), kept for the space it was made from */
  let seedOf = null;
  const seed = () => {
    const c = app.corpus, lsa = c && c.lsa;
    if (!lsa) return null;
    if (seedOf && seedOf.lsa === lsa) return seedOf.v;
    const k = lsa.k, n = lsa.docs.length / k, mean = new Float64Array(k);
    for (let d = 0; d < n; d++) for (let c2 = 0; c2 < k; c2++) mean[c2] += lsa.docs[d * k + c2] / n;
    let w = Float64Array.from({ length: k }, (_x, c2) => Math.sin(c2 * 12.9898) + 0.5);
    const s = new Float64Array(n);
    for (let it = 0; it < 30; it++) {
      for (let d = 0; d < n; d++) { let t = 0; for (let c2 = 0; c2 < k; c2++) t += (lsa.docs[d * k + c2] - mean[c2]) * w[c2]; s[d] = t; }
      const next = new Float64Array(k);
      for (let d = 0; d < n; d++) for (let c2 = 0; c2 < k; c2++) next[c2] += (lsa.docs[d * k + c2] - mean[c2]) * s[d];
      const l = Math.hypot(...next) || 1;
      w = next.map((x) => x / l);
    }
    seedOf = { lsa, v: s };
    return s;
  };
  const makeDepth = () => {
    const L = h.L();
    if (!L) return;
    const settled = L.alpha < 0.01, sd = seed();
    if (depth && depth.L === L && (depth.settled || !settled) && depth.n === L.n) return;
    const next = layoutDepth(L.x, L.y, app.corpus.edges, sd && sd.length === L.n ? sd : null);
    if (depth && depth.n === L.n && Z.length === L.n && !lessMotion()) { depthFrom = Float64Array.from(Z.subarray(0, L.n)); depthT0 = performance.now(); }
    else depthFrom = null;
    depth = { L, settled, n: L.n, z: next };
  };

  /* the camera that shows the 2D view as it is: from the front, the point at the canvas's centre looked at */
  const fromFlat = (v) => {
    const { w, h: hh } = size();
    return createCamera({ zoom: v.k, tx: (w / 2 - v.tx) / v.k, ty: (v.ty - hh / 2) / v.k, tz: 0 });
  };
  /** The 2D view this camera shows when seen from the front with the depths flat. */
  const toFlat = (c) => {
    const { w, h: hh } = size();
    return { k: c.zoom, tx: w / 2 + c.panX - c.tx * c.zoom, ty: hh / 2 + c.panY + c.ty * c.zoom };
  };

  /** Turns to 3D from the 2D view `v`. */
  const enter = (v) => {
    makeDepth();
    cam = fromFlat(v);
    mode = "3d";
    const to = { ...cam, ...REST3, zoom: cam.zoom * 0.92 };
    if (lessMotion()) { cam = to; lift = 1; turn = null; }
    else turn = { from: { ...cam }, to, lift0: lift, lift1: 1, t0: performance.now(), done: null };
    request();
  };
  /** Turns back to 2D; `done` is told the 2D view to take up once the camera faces front and the depths are flat. */
  const leave = (done) => {
    const to = { ...cam, yaw: 0, pitch: 0, tz: 0 };
    const finish = () => { mode = "2d"; lift = 0; turn = null; done(toFlat(cam)); };
    if (lessMotion()) { cam = to; finish(); return; }
    turn = { from: { ...cam }, to, lift0: lift, lift1: 0, t0: performance.now(), done: finish };
    request();
  };
  const fly = (to, animate = true) => {
    if (!animate || lessMotion()) { cam = to; flight = null; request(); return; }
    flight = { from: { ...cam }, to, t0: performance.now() };
    request();
  };
  const moved = () => {
    lastMove = performance.now();
    flight = null;
    h.unfollow();
    request();
    clearTimeout(idleTimer);
    idleTimer = setTimeout(request, IDLE_MS + 20);
  };

  /** Advances the turn, a flight and the depths' easing; true while any goes on. */
  const step = (now) => {
    let busy = false;
    if (turn) {
      const u = Math.min(1, (now - turn.t0) / TURN_MS), e = ease3(u);
      /* a drag during the turn takes the camera; the depths still lift */
      if (!turn.free) cam = lerpCamera(turn.from, turn.to, e);
      lift = turn.lift0 + (turn.lift1 - turn.lift0) * e;
      if (u >= 1) { const t = turn; turn = null; if (t.done) t.done(); }
      else busy = true;
    }
    if (flight) {
      const u = Math.min(1, (now - flight.t0) / FLY3_MS);
      cam = lerpCamera(flight.from, flight.to, 1 - Math.pow(1 - u, 3));
      if (u >= 1) flight = null;
      else busy = true;
    }
    if (depthFrom && now - depthT0 < DEPTH_MS) busy = true;
    return busy;
  };
  const moving = () => grabbed || !!turn || !!flight || performance.now() - lastMove < IDLE_MS;

  /* every node projected: x and y the layout's (y up), z its depth lifted out of the plane */
  const project = () => {
    const L = h.L(), px = h.px(), py = h.py(), n = L.n;
    makeDepth();
    if (P.sx.length !== n) { P = projection(n); Z = new Float64Array(n); Y = new Float64Array(n); }
    const z = depth.z, now = performance.now();
    const u = depthFrom ? Math.min(1, (now - depthT0) / DEPTH_MS) : 1, e = ease3(u);
    for (let i = 0; i < n; i++) { Y[i] = -py[i]; Z[i] = (depthFrom ? depthFrom[i] + (z[i] - depthFrom[i]) * e : z[i]) * lift; }
    if (u >= 1) depthFrom = null;
    sceneR = Math.max(1, sceneBounds(px, Y, depth.z, n, h.shown).r);
    projectPoints(cam, view(), px, Y, Z, n, P);
  };

  /** The camera that frames what is shown (or `ids`), looking at its middle. */
  const frameOf = (ids) => {
    const L = h.L();
    if (!L) return null;
    const px = h.px(), set = ids ? new Set(ids) : null;
    const b = sceneBounds(px, Y.length === L.n ? Y : Float64Array.from(h.py(), (v) => -v), Z.length === L.n ? Z : new Float64Array(L.n), L.n, (i) => h.shown(i) && (!set || set.has(i)));
    const { w, h: hh } = size(), room = Math.max(120, Math.min(w - (ids ? h.coveredRight() : 0), hh) * 0.4);
    const zoom = Math.min(ids ? Math.max(cam.zoom, 0.5) : 4, room / (b.r * perspective(-1)));
    return { ...cam, tx: b.x, ty: b.y, tz: b.z, zoom, panX: ids ? -Math.min(h.coveredRight() / 2, w * 0.2) : 0, panY: 0 };
  };
  const fit = (animate = true) => {
    const to = frameOf(null);
    if (!to) return false;
    /* framed while turning in: where the turn ends moves, not the camera */
    if (turn && !turn.free && !turn.done) { Object.assign(turn.to, { tx: to.tx, ty: to.ty, tz: to.tz, zoom: to.zoom * 0.92, panX: 0, panY: 0 }); return true; }
    fly(to, animate);
    return true;
  };

  const nodeR = (i) => Math.max(2, h.radius()[i] * Math.min(1.7, Math.max(0.6, Math.sqrt(cam.zoom))) * P.f[i] * h.grow(i));
  const nodeAt = (sx, sy) => {
    const L = h.L();
    if (!L || P.sx.length !== L.n) return -1;
    let best = -1, bestZ = Infinity;
    for (let i = 0; i < L.n; i++) {
      if (!h.shown(i)) continue;
      const r = nodeR(i) + 3, dx = P.sx[i] - sx, dy = P.sy[i] - sy;
      if (dx * dx + dy * dy <= r * r && P.z[i] < bestZ) { best = i; bestZ = P.z[i]; }
    }
    return best;
  };
  const edgeAt = (sx, sy) => {
    let best = null, bestD = 36;
    const active = h.active();
    for (const [e, ax, ay, bx, by] of drawn) {
      if (active && !(active.has(e.a) && active.has(e.b)) && app.state.link !== e) continue;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((sx - ax) * dx + (sy - ay) * dy) / l2));
      const d = (ax + t * dx - sx) ** 2 + (ay + t * dy - sy) ** 2;
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  };

  /* the depth of a node as a fade: 1 at the nearest shown, down to 0.3 at the farthest, eased in with the lift */
  let fmin = 1, frange = 0;
  const depthFade = (f) => (frange < 1e-4 ? 1 : 1 - (1 - (f - fmin) / frange) * 0.7 * lift);
  const bandOf = (f) => (frange < 1e-4 ? BANDS - 1 : Math.min(BANDS - 1, Math.floor(((f - fmin) / frange) * BANDS)));

  function drawBack(motion, n, vis) {
    const colours = h.rgb(), dark = h.dark(), alpha = h.alpha(), { w, h: hh } = size();
    const per = motion ? PER3_MOVING : PER3_IDLE, budget = motion ? BACK3_MOVING : BACK3_IDLE, at = new Uint8Array(n), buckets = new Map();
    let count = 0;
    for (const e of h.edgeOrder()) {
      if (!vis[e.a] || !vis[e.b] || h.isLit(e)) continue;
      if (at[e.a] >= per && at[e.b] >= per) continue;
      const ax = P.sx[e.a], ay = P.sy[e.a], bx = P.sx[e.b], by = P.sy[e.b];
      if ((ax < 0 && bx < 0) || (ax > w && bx > w) || (ay < 0 && by < 0) || (ay > hh && by > hh)) continue;
      const fade = Math.max(Math.min(alpha[e.a], alpha[e.b]), DIM3) * Math.min(h.grow(e.a), h.grow(e.b)) * depthFade((P.f[e.a] + P.f[e.b]) / 2);
      const a = (0.07 + 0.33 * e.weight) * fade * (dark ? 0.7 : 1);
      if (a < 0.02) continue;
      at[e.a]++;
      at[e.b]++;
      drawn.push([e, ax, ay, bx, by]);
      const fa = h.familyOf(e.a), fb = h.familyOf(e.b), qa = Math.max(1, Math.round(a * 20)), qw = Math.round(e.weight * 3);
      const key = (fa < fb ? fa + fb : fb + fa) + qa + "|" + qw + (e.kind === "same" ? "d" : "");
      let bk = buckets.get(key);
      if (!bk) {
        const ca = colours[fa] || colours.edge, cb = colours[fb] || colours.edge;
        bk = { path: new Path2D(), colour: rgba3([(ca[0] + cb[0]) >> 1, (ca[1] + cb[1]) >> 1, (ca[2] + cb[2]) >> 1], qa / 20), width: 0.5 + qw * 0.3, dash: e.kind === "same" };
        buckets.set(key, bk);
      }
      bk.path.moveTo(ax, ay);
      bk.path.lineTo(bx, by);
      if (++count >= budget) break;
    }
    for (const bk of buckets.values()) {
      ctx.strokeStyle = bk.colour;
      ctx.lineWidth = bk.width;
      ctx.setLineDash(bk.dash ? [5, 4] : []);
      ctx.stroke(bk.path);
    }
    ctx.setLineDash([]);
  }

  function drawLit(vis, pills, motion) {
    const active = h.active(), hoverEdge = h.hoverEdge();
    if (!active && !hoverEdge && !app.state.link) return;
    const colours = h.rgb(), alpha = h.alpha(), sel = app.state.selected;
    const many = !!active && !app.state.link && (!!app.state.matches || !!app.state.group);
    const budget = many ? LIT3_MANY : LIT3_ALL, litAt = new Uint8Array(vis.length);
    let count = 0, own = 0;
    for (const e of h.edgeOrder()) {
      if (!h.isLit(e) || !vis[e.a] || !vis[e.b]) continue;
      if (many && hoverEdge !== e) {
        if (sel >= 0 && (e.a === sel || e.b === sel)) { if (own >= OWN3) continue; own++; }
        else if (litAt[e.a] >= 3 || litAt[e.b] >= 3) continue;
        litAt[e.a]++;
        litAt[e.b]++;
      }
      const fade = Math.min(alpha[e.a], alpha[e.b]) * Math.min(h.grow(e.a), h.grow(e.b));
      const a = 0.85 * fade * (0.55 + 0.45 * depthFade((P.f[e.a] + P.f[e.b]) / 2));
      if (a < 0.02) continue;
      const ax = P.sx[e.a], ay = P.sy[e.a], bx = P.sx[e.b], by = P.sy[e.b];
      drawn.push([e, ax, ay, bx, by]);
      const ca = colours[h.familyOf(e.a)] || colours.edge, cb = colours[h.familyOf(e.b)] || colours.edge;
      const grad = ctx.createLinearGradient(ax, ay, bx, by);
      grad.addColorStop(0, rgba3(ca, a));
      grad.addColorStop(1, rgba3(cb, a));
      ctx.strokeStyle = grad;
      ctx.lineWidth = (0.6 + 1.2 * e.weight) * 1.15 * (hoverEdge === e || app.state.link === e ? 1.5 : 1) * Math.sqrt((P.f[e.a] + P.f[e.b]) / 2);
      ctx.setLineDash(e.kind === "same" ? [5, 4] : []);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      if (!motion && pills && (e.why.length || e.kind === "link")) pills.push({ text: e.kind === "link" && !e.why.length ? "↔ link" : e.why[0], x: (ax + bx) / 2, y: (ay + by) / 2, pill: true, priority: 2.5, alpha: fade, weight: e.kind === "link" ? 2 : e.weight });
      if (++count >= budget) break;
    }
    ctx.setLineDash([]);
  }

  function drawNodes(order, motion) {
    const colours = h.colours(), rgb = h.rgb(), alpha = h.alpha(), docs = app.corpus.docs, dark = h.dark(), { w, h: hh } = size();
    const sel = app.state.selected, hov = h.hover(), marks = app.state.matches && !h.active() ? app.state.matches : null;
    /* each band of depth, far first: its nodes gathered by colour and fade */
    const bands = Array.from({ length: BANDS }, () => new Map());
    const letters = [];
    for (const i of order) {
      if (i === sel || i === hov) continue;
      const x = P.sx[i], y = P.sy[i], r = nodeR(i);
      if (r <= 0.3 || x < -r - 20 || y < -r - 20 || x > w + r + 20 || y > hh + r + 20) continue;
      /* a document away from the selection is dimmed, never gone: 2D's dimming (0.1) times the fade of depth would
         round to nothing, and the documents behind the selection would vanish with their links */
      const unreadable = !!docs[i].unreadable, a = Math.max(0.05, Math.round(Math.max(alpha[i], DIM3) * depthFade(P.f[i]) * 20) / 20);
      const key = (unreadable ? "none" : docs[i].family) + "|" + a, band = bands[bandOf(P.f[i])];
      let bk = band.get(key);
      if (!bk) { bk = { path: new Path2D(), fam: unreadable ? "none" : docs[i].family, unreadable, a, marks: null }; band.set(key, bk); }
      bk.path.moveTo(x + r, y);
      bk.path.arc(x, y, r, 0, Math.PI * 2);
      if (marks && marks.has(i)) { if (!bk.marks) bk.marks = []; bk.marks.push([x, y, r]); }
      if (!motion && r >= 8.5 && !unreadable) letters.push([i, x, y, r, a]);
    }
    ctx.lineWidth = 1.2;
    for (const band of bands) {
      for (const bk of band.values()) {
        ctx.globalAlpha = bk.a;
        if (bk.marks) {
          ctx.fillStyle = rgba3(rgb.mark, dark ? 0.55 : 0.9);
          ctx.beginPath();
          for (const [x, y, r] of bk.marks) { ctx.moveTo(x + r + 5, y); ctx.arc(x, y, r + 5, 0, Math.PI * 2); }
          ctx.fill();
        }
        if (bk.unreadable) {
          ctx.fillStyle = colours.panel;
          ctx.fill(bk.path);
          ctx.setLineDash([3, 2]);
          ctx.strokeStyle = colours.none;
          ctx.stroke(bk.path);
          ctx.setLineDash([]);
          continue;
        }
        ctx.fillStyle = colours[bk.fam];
        ctx.fill(bk.path);
        ctx.strokeStyle = colours.bg;
        ctx.stroke(bk.path);
      }
    }
    ctx.globalAlpha = 1;
    if (letters.length) {
      ctx.fillStyle = dark ? "rgba(10,12,16,.82)" : "rgba(255,255,255,.95)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const [i, x, y, r, a] of letters) {
        ctx.globalAlpha = a;
        ctx.font = `700 ${Math.round(r * 0.95)}px ${h.sans}`;
        ctx.fillText(h.glyph[docs[i].family] || "", x, y + 0.5);
      }
      ctx.textAlign = "start";
      ctx.globalAlpha = 1;
    }
    /* the hovered and the selected, last, on top, as in 2D */
    for (const i of hov === sel ? [sel] : [hov, sel]) {
      if (i < 0 || !h.shown(i)) continue;
      const x = P.sx[i], y = P.sy[i], r = nodeR(i), doc = docs[i], c = rgb[doc.family] || rgb.none;
      ctx.globalAlpha = Math.max(0.4, alpha[i]);
      ctx.shadowColor = rgba3(c, 0.85);
      ctx.shadowBlur = i === sel ? 18 : 10;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = doc.unreadable ? colours.panel : colours[doc.family];
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = i === sel ? 2.5 : 1.5;
      ctx.strokeStyle = i === sel ? colours.ink : colours.bg;
      ctx.stroke();
      if (r >= 8.5 && !doc.unreadable) {
        ctx.fillStyle = dark ? "rgba(10,12,16,.82)" : "rgba(255,255,255,.95)";
        ctx.font = `700 ${Math.round(r * 0.95)}px ${h.sans}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(h.glyph[doc.family] || "", x, y + 0.5);
        ctx.textAlign = "start";
      }
      ctx.globalAlpha = 1;
    }
  }

  /* names: the selection's and the hovered always; at rest, what is lit, the most related of the nearer half, one a
     patch of the screen when zoomed in, and the topics at their members' middle */
  function labelsOf(order, motion, labels) {
    const sel = app.state.selected, hov = h.hover(), active = h.active(), docs = app.corpus.docs, alpha = h.alpha(), { w, h: hh } = size();
    const name = (i, must) => labels.push({ text: docs[i].name, x: P.sx[i] + nodeR(i) + 5, y: P.sy[i], bold: i === sel, must, priority: must ? 4 : active && active.has(i) ? 2 : 1 + h.importance()[i] / 1e6, alpha: Math.max(alpha[i], 0.2) * depthFade(P.f[i]) });
    for (const i of [sel, hov]) if (i >= 0 && h.shown(i)) name(i, true);
    if (motion || !h.showLabels()) return;
    const near = fmin + frange * 0.45, top = new Set();
    for (const i of h.rank()) { if (top.size >= LABEL3_TOP) break; if (h.shown(i) && P.f[i] >= near) top.add(i); }
    const cell = new Map();
    if (cam.zoom >= 0.6) for (const i of order) {
      if (P.f[i] < near || P.sx[i] < 0 || P.sy[i] < 0 || P.sx[i] > w || P.sy[i] > hh) continue;
      const key = Math.floor(P.sx[i] / 180) + "," + Math.floor(P.sy[i] / 70), j = cell.get(key);
      if (j === undefined || P.f[i] > P.f[j]) cell.set(key, i);
    }
    const spread = new Set(cell.values());
    for (const i of order) {
      if (i === sel || i === hov) continue;
      if (active && !active.has(i)) continue;
      if (!(active && active.has(i)) && !top.has(i) && !spread.has(i)) continue;
      name(i, false);
    }
    const g = h.groupsOf();
    if (!g || active) return;
    const sums = new Map();
    for (const i of order) {
      const k = g.of[i];
      if (k < 0) continue;
      const s = sums.get(k) || { x: 0, y: 0, top: Infinity, n: 0, f: 0 };
      s.x += P.sx[i]; s.f += P.f[i]; s.n++; s.top = Math.min(s.top, P.sy[i]);
      sums.set(k, s);
    }
    for (const [k, s] of sums) if (s.n >= 3 && g.names[k]) labels.push({ text: g.names[k], x: s.x / s.n, y: s.top - 16, group: true, priority: 3, alpha: depthFade(s.f / s.n) });
  }

  /** Draws the frame; the 2D grid fades out as the depths lift. */
  const draw = () => {
    const L = h.L(), { w, h: hh } = size();
    drawn = [];
    if (!L || !app.corpus) return;
    project();
    const n = L.n, vis = h.vis(), motion = moving();
    let lo = Infinity, hi = -Infinity;
    const order = [];
    for (let i = 0; i < n; i++) if (h.shown(i)) { order.push(i); lo = Math.min(lo, P.f[i]); hi = Math.max(hi, P.f[i]); }
    fmin = Number.isFinite(lo) ? lo : 1;
    frange = Number.isFinite(hi) ? hi - lo : 0;
    if (lift < 1) h.drawGrid(toFlat(cam), 1 - lift);
    drawBack(motion, n, vis);
    const labels = [], pills = [];
    drawLit(vis, pills, motion);
    order.sort((a, b) => P.f[a] - P.f[b]);
    drawNodes(order, motion);
    const pulse = h.pulse();
    if (pulse && pulse.i === app.state.selected && h.shown(pulse.i)) {
      const f = (performance.now() - pulse.t0) / h.pulseMs;
      if (f < 1) {
        ctx.beginPath();
        ctx.arc(P.sx[pulse.i], P.sy[pulse.i], nodeR(pulse.i) + 4 + f * 26, 0, Math.PI * 2);
        ctx.strokeStyle = rgba3(h.rgb().accent || [200, 30, 50], 0.85 * (1 - f));
        ctx.lineWidth = 3 * (1 - f) + 1;
        ctx.stroke();
      }
    }
    labelsOf(order, motion, labels);
    pills.sort((a, b) => b.weight - a.weight);
    h.drawLabels([...labels, ...pills.slice(0, 12)]);
    if (lift > 0.02) {
      ctx.globalAlpha = Math.min(1, lift * 1.5);
      drawGizmo(ctx, w - 46, hh - 46, 22, cam, { ink: h.colours().ink, panel: h.colours().panel });
      ctx.globalAlpha = 1;
    }
  };

  /**
   * Brings a picked document forward: the camera flies to look at it, so it is the middle the drag turns round, near
   * enough that its neighbours (`ids`) fill the view, and nearer than before if it was far.
   */
  const focusOn = (i, ids) => {
    if (i < 0 || P.sx.length !== h.L().n || Y.length !== h.L().n) return;
    const near = frameOf(ids && ids.length ? ids : [i]);
    if (!near) return;
    const { w } = size();
    fly({ ...cam, tx: h.px()[i], ty: Y[i], tz: Z[i], zoom: Math.min(6, Math.max(near.zoom, cam.zoom * 1.6)), panX: -Math.min(h.coveredRight() / 2, w * 0.2), panY: 0 }, true);
  };

  /** Brings documents into view: the camera flies to look at their middle, near enough to tell them apart. */
  const reveal = (ids) => {
    if (!ids.length || P.sx.length !== h.L().n) return;
    const { w, h: hh } = size(), right = w - Math.max(200, h.coveredRight());
    if (ids.every((j) => P.sx[j] > 40 && P.sy[j] > 40 && P.sx[j] < right && P.sy[j] < hh - 40)) return;
    const to = frameOf(ids);
    if (to) fly(to, true);
  };

  bindOrbit(canvas, {
    enabled: () => h.is3d() && !(turn && turn.done),
    camera: () => { if (turn) turn.free = true; return cam; },
    view,
    changed: moved,
    grabbed: (on) => { grabbed = on; canvas.classList.toggle("dragging", on); if (!on) moved(); },
    tap: (sx, sy) => h.tap(nodeAt(sx, sy), nodeAt(sx, sy) < 0 ? edgeAt(sx, sy) : null),
    hover: (sx, sy) => { const i = nodeAt(sx, sy); h.hoverAt(sx, sy, i, i < 0 ? edgeAt(sx, sy) : null); },
    zoomMin: 0.02,
    zoomMax: 12,
  });

  return {
    enter,
    leave,
    step,
    draw,
    fit,
    reveal,
    nodeAt,
    edgeAt,
    /** Whether the graph is in 3D or turning to or from it. */
    on: () => mode === "3d",
    busy: () => !!turn || !!flight || !!depthFrom,
    turning: () => !!turn,
    zoomBy: (by) => { const v = view(); zoomAbout(cam, v, v.cx, v.cy, by, 0.02, 12); moved(); },
    screenOf: (i) => (P.sx.length > i ? [P.sx[i], P.sy[i]] : null),
    focus: focusOn,
    camera: () => ({ ...cam }),
    /** Each document's depth (before the lift), for the tests. */
    depths: () => (depth ? Array.from(depth.z) : []),
    /** The depths made again (the layout or the links changed). */
    forget: () => { depth = null; depthFrom = null; },
    /** The camera from the 2D view, at once (a folder read while in 3D). */
    reset: (v) => { cam = { ...fromFlat(v), ...REST3 }; lift = 1; turn = null; },
  };
}
