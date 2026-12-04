// SPDX-License-Identifier: Apache-2.0
// The graph: one circle a document, coloured by its family (Word sky, Excel green, PowerPoint carrot, text violet,
// CSV/TSV amber), sized by how much text it has; a file that could not be read is a grey ring. A line joins two
// related documents, wider and darker the more alike they are; a dashed line two nearly the same, a line in the accent
// colour a document and one it links to.
//
// Clicking a document selects it: it and the documents joined to it stay, the rest fade, and the reader opens it.
// Clicking empty space clears the selection. A search fades what it does not match. Dragging empty space pans, the
// wheel zooms about the pointer, dragging a document moves it. With the graph focused, the arrow keys go from the
// selected document to the ones joined to it, Esc clears, + and - zoom and 0 fits. It is drawn on a canvas, which
// stays fast for thousands of documents; the layout settles a few steps a frame, or all at once when the person asks
// for less motion.

import { createLayout, layoutReheat, layoutRun, layoutStep } from "../../domain/graph/index.js";
import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc, familyClass, folderOf } from "../app/index.js";

const FAMILY_VAR = { word: "--doc-word", excel: "--doc-excel", powerpoint: "--doc-ppt", text: "--doc-text", data: "--doc-data", none: "--doc-none" };
const FRAME_BUDGET = 10;

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountGraph(app) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("graph"));
  const ctx = canvas.getContext("2d");
  const tip = document.getElementById("gtip"), note = document.getElementById("gnote"), empty = document.getElementById("gempty");
  const legend = document.getElementById("glegend"), clearBtn = document.getElementById("gclear");
  const live = document.createElement("div");
  live.className = "sr";
  live.setAttribute("aria-live", "polite");
  canvas.after(live);

  let L = null, radius = new Float32Array(0), colours = {}, view = { k: 1, tx: 0, ty: 0 }, size = { w: 0, h: 0, dpr: 1 };
  /* `follow`: the view keeps the whole graph framed while it settles, until the person pans, zooms or drags */
  let hover = -1, frame = 0, follow = true, neighbourSet = new Set(), cycle = -1;
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const readColours = () => {
    const cs = getComputedStyle(document.documentElement);
    colours = { ...Object.fromEntries(Object.entries(FAMILY_VAR).map(([f, v]) => [f, cs.getPropertyValue(v).trim()])), edge: cs.getPropertyValue("--edge").trim(), accent: cs.getPropertyValue("--accent").trim(), bg: cs.getPropertyValue("--bg").trim(), ink: cs.getPropertyValue("--ink").trim(), mark: cs.getPropertyValue("--mark").trim() };
  };
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    size = { w: r.width, h: r.height, dpr: window.devicePixelRatio || 1 };
    canvas.width = Math.max(1, Math.round(r.width * size.dpr));
    canvas.height = Math.max(1, Math.round(r.height * size.dpr));
    if (!(follow && fit())) draw();
  };
  const toScreen = (i) => [L.x[i] * view.k + view.tx, L.y[i] * view.k + view.ty];
  const toWorld = (sx, sy) => [(sx - view.tx) / view.k, (sy - view.ty) / view.k];

  /** Frames every shown node; false when there is nothing to frame yet (no node shown, or the canvas has no size). */
  const fit = () => {
    if (!L || !L.n) return false;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, any = false;
    for (let i = 0; i < L.n; i++) {
      if (!app.visible(i)) continue;
      any = true;
      x0 = Math.min(x0, L.x[i] - radius[i]); x1 = Math.max(x1, L.x[i] + radius[i]);
      y0 = Math.min(y0, L.y[i] - radius[i]); y1 = Math.max(y1, L.y[i] + radius[i]);
    }
    if (!any || !size.w || !size.h) return false;
    const pad = 60;
    const k = Math.min(4, Math.max(0.05, Math.min((size.w - pad * 2) / Math.max(1, x1 - x0), (size.h - pad * 2) / Math.max(1, y1 - y0))));
    view = { k, tx: size.w / 2 - ((x0 + x1) / 2) * k, ty: size.h / 2 - ((y0 + y1) / 2) * k };
    draw();
    return true;
  };

  /* what is shown, faded or marked, by the filters, the selection and the search */
  const state = (i) => {
    const sel = app.state.selected;
    if (sel >= 0) return i === sel ? "sel" : neighbourSet.has(i) ? "near" : "fade";
    if (app.state.matches) return app.state.matches.has(i) ? "match" : "fade";
    return "plain";
  };

  function draw() {
    if (!ctx) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    if (!L) return;
    const sel = app.state.selected;
    /* the edges: faded ones first, those of the selection last, over them */
    const lit = [];
    ctx.lineCap = "round";
    for (const e of app.corpus.edges) {
      if (!app.visible(e.a) || !app.visible(e.b)) continue;
      const mine = sel >= 0 && (e.a === sel || e.b === sel);
      if (mine) { lit.push(e); continue; }
      const faded = sel >= 0 || (app.state.matches && !(app.state.matches.has(e.a) && app.state.matches.has(e.b)));
      edgeLine(e, faded ? 0.08 : 0.18 + 0.5 * e.weight, false);
    }
    for (const e of lit) edgeLine(e, 0.9, true);
    /* the nodes */
    const labels = [];
    for (let i = 0; i < L.n; i++) {
      if (!app.visible(i)) continue;
      const s = state(i);
      const [x, y] = toScreen(i);
      const r = Math.max(2.5, radius[i] * Math.min(1.6, Math.max(0.55, Math.sqrt(view.k))));
      if (x < -r - 200 || y < -r - 40 || x > size.w + r + 200 || y > size.h + r + 40) continue;
      const doc = app.corpus.docs[i];
      ctx.globalAlpha = s === "fade" ? 0.16 : 1;
      if (s === "match" || s === "sel") {
        ctx.beginPath();
        ctx.arc(x, y, r + 5, 0, Math.PI * 2);
        ctx.fillStyle = s === "sel" ? colours.accent : colours.mark;
        ctx.globalAlpha = s === "sel" ? 0.35 : 0.9;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      if (doc.unreadable) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = colours.none;
        ctx.stroke();
      } else {
        ctx.fillStyle = colours[doc.family] || colours.none;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = colours.bg;
        ctx.stroke();
      }
      if (i === hover || s === "sel" || s === "near" || (s !== "fade" && (view.k > 1.6 || L.n <= 40))) labels.push([i, x, y, r, s]);
    }
    ctx.globalAlpha = 1;
    /* the labels, over everything, with a halo of the page's colour */
    ctx.font = "12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const [i, x, y, r, s] of labels) {
      const name = app.corpus.docs[i].name;
      const text = name.length > 42 ? name.slice(0, 40) + "…" : name;
      ctx.lineWidth = 4;
      ctx.strokeStyle = colours.bg;
      ctx.strokeText(text, x + r + 5, y);
      ctx.fillStyle = colours.ink;
      ctx.font = (s === "sel" ? "600 " : "") + "12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
      ctx.fillText(text, x + r + 5, y);
    }
  }
  function edgeLine(e, alpha, lit) {
    const [ax, ay] = toScreen(e.a), [bx, by] = toScreen(e.b);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = e.kind === "link" || lit ? colours.accent : colours.edge;
    ctx.lineWidth = (0.6 + 2.6 * e.weight) * (lit ? 1.3 : 1);
    ctx.setLineDash(e.kind === "same" ? [6, 4] : []);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /* the layout settles a few steps a frame */
  const tick = () => {
    frame = 0;
    if (!L) return;
    const t0 = performance.now();
    let moving = true;
    while (moving && performance.now() - t0 < FRAME_BUDGET) moving = layoutStep(L);
    if (!(follow && fit())) draw();
    if (moving) frame = requestAnimationFrame(tick);
  };
  const run = () => {
    if (frame) cancelAnimationFrame(frame);
    if (reduced()) {
      layoutRun(L, 400);
      if (!fit()) draw();
      return;
    }
    frame = requestAnimationFrame(tick);
  };

  const rebuild = (keep) => {
    const c = app.corpus;
    if (!c) { L = null; draw(); return; }
    const old = keep && L && L.n === c.docs.length ? L : null;
    L = createLayout(c.docs.length, c.edges);
    if (old) { L.x.set(old.x); L.y.set(old.y); L.alpha = 0.5; }
    radius = Float32Array.from(c.docs, (d) => (d.unreadable ? 5 : 5 + Math.min(9, Math.log10(1 + d.text.length) * 1.8)));
    follow = !old;
    neighbourSet = new Set();
    empty.hidden = c.docs.length > 0;
    renderChrome();
    run();
  };
  const renderChrome = () => {
    const c = app.corpus;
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
    const fams = FAMILIES.filter((f) => c.docs.some((d) => d.family === f));
    legend.innerHTML = fams.map((f) => `<span><span class="dot ${familyClass(f)}"></span>${esc(app.t("family." + f))}</span>`).join("") +
      (c.docs.some((d) => d.unreadable) ? `<span><span class="dot hollow"></span>${esc(app.t("family.none"))}</span>` : "");
    clearBtn.hidden = app.state.selected < 0;
  };

  /* picking: the nearest visible node under the pointer */
  const nodeAt = (sx, sy) => {
    if (!L) return -1;
    let best = -1, bestD = Infinity;
    for (let i = 0; i < L.n; i++) {
      if (!app.visible(i)) continue;
      const [x, y] = toScreen(i);
      const r = Math.max(2.5, radius[i] * Math.min(1.6, Math.max(0.55, Math.sqrt(view.k)))) + 4;
      const d = (x - sx) * (x - sx) + (y - sy) * (y - sy);
      if (d <= r * r && d < bestD) { best = i; bestD = d; }
    }
    return best;
  };
  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const showTip = (i, sx, sy) => {
    if (i < 0) { tip.hidden = true; return; }
    const d = app.corpus.docs[i], related = app.corpus.neighbours(i).length;
    tip.innerHTML = `<div><b>${esc(d.name)}</b></div><div class="tp">${esc(folderOf(d.path) || app.state.folderName)} · ${esc(app.t("family." + d.family))}</div>` +
      (d.unreadable ? `<div class="tp">${esc(app.t("why." + d.unreadable.why, { ext: d.ext, modern: d.ext + "x" }))}</div>` : `<div class="tp">${esc(app.t("graph.related", { n: related }))}</div>`);
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.min(size.w - w - 8, sx + 14) + "px";
    tip.style.top = Math.min(size.h - h - 8, sy + 14) + "px";
  };

  let drag = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (!L) return;
    canvas.setPointerCapture(e.pointerId);
    const [sx, sy] = local(e);
    const i = nodeAt(sx, sy);
    drag = { i, sx, sy, tx: view.tx, ty: view.ty, moved: false };
    follow = false;
    if (i >= 0) { L.fixed[i] = 1; layoutReheat(L, 0.1); L.alphaTarget = 0.1; if (!frame) run(); }
    canvas.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!L) return;
    const [sx, sy] = local(e);
    if (drag) {
      if (Math.abs(sx - drag.sx) + Math.abs(sy - drag.sy) > 3) drag.moved = true;
      if (drag.i >= 0) {
        const [wx, wy] = toWorld(sx, sy);
        L.x[drag.i] = wx;
        L.y[drag.i] = wy;
      } else {
        view.tx = drag.tx + sx - drag.sx;
        view.ty = drag.ty + sy - drag.sy;
      }
      tip.hidden = true;
      draw();
      return;
    }
    const i = nodeAt(sx, sy);
    canvas.classList.toggle("over", i >= 0);
    if (i !== hover) { hover = i; draw(); }
    showTip(i, sx, sy);
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    canvas.classList.remove("dragging");
    if (d.i >= 0) { L.fixed[d.i] = 0; L.alphaTarget = 0; }
    if (!d.moved) app.select(d.i);
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", () => { drag = null; canvas.classList.remove("dragging"); });
  canvas.addEventListener("pointerleave", () => { hover = -1; tip.hidden = true; draw(); });
  canvas.addEventListener("wheel", (e) => {
    if (!L) return;
    e.preventDefault();
    follow = false;
    const [sx, sy] = local(e);
    zoomAt(sx, sy, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)));
  }, { passive: false });
  const zoomAt = (sx, sy, by) => {
    const k = Math.min(8, Math.max(0.03, view.k * by));
    view.tx = sx - ((sx - view.tx) / view.k) * k;
    view.ty = sy - ((sy - view.ty) / view.k) * k;
    view.k = k;
    draw();
  };
  canvas.addEventListener("keydown", (e) => {
    if (!L) return;
    const sel = app.state.selected;
    if (e.key === "Escape") { if (sel >= 0) { e.preventDefault(); app.select(-1); } return; }
    if (e.key === "+" || e.key === "=" || e.key === "-") follow = false;
    if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomAt(size.w / 2, size.h / 2, 1.25); return; }
    if (e.key === "-") { e.preventDefault(); zoomAt(size.w / 2, size.h / 2, 0.8); return; }
    if (e.key === "0") { e.preventDefault(); fit(); return; }
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    if (sel < 0) {
      const first = [...Array(L.n).keys()].find((i) => app.visible(i));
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

  /* bring a selected node into view, without moving the graph when it is already in */
  const reveal = (i) => {
    if (!L || i < 0) return;
    const [x, y] = toScreen(i);
    /* room for its label on the right */
    if (x > 40 && y > 40 && x < size.w - 200 && y < size.h - 40) return;
    view.tx += size.w / 2 - x;
    view.ty += size.h / 2 - y;
  };
  app.on("select", (i) => {
    /* the reader opening narrows the canvas: measure again before deciding what is in view */
    resize();
    neighbourSet = new Set(i >= 0 && app.corpus ? app.corpus.neighbours(i).map((x) => x.doc) : []);
    cycle = -1;
    clearBtn.hidden = i < 0;
    if (i >= 0 && app.corpus) {
      const d = app.corpus.docs[i];
      live.textContent = d.name + ". " + app.t("graph.related", { n: neighbourSet.size }) + (neighbourSet.size ? ": " + [...neighbourSet].slice(0, 5).map((j) => app.corpus.docs[j].name).join(", ") : "");
    } else live.textContent = "";
    reveal(i);
    draw();
  });
  app.on("corpus", () => rebuild(false));
  app.on("edges", () => rebuild(true));
  app.on("filter", () => { if (!(follow && fit())) draw(); });
  app.on("query", () => draw());
  app.on("look", () => { readColours(); draw(); });
  app.on("lang", renderChrome);
  app.on("resize", resize);
  app.on("view", (v) => { if (v === "graph") requestAnimationFrame(resize); });
  if (window.matchMedia) window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { readColours(); draw(); });
  new ResizeObserver(resize).observe(canvas);
  readColours();
  renderChrome();
  return { fit, layout: () => L, view: () => view, screenOf: (i) => (L ? toScreen(i) : null) };
}
