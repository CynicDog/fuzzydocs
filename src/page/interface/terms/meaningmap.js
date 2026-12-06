// SPDX-License-Identifier: Apache-2.0
// The dictionary's map of meaning: the folder's space of meaning (LSA) walked a word at a time, drawn as a term's own
// map of its words (./space.js: the word at the middle, its nearest round it in 3D with their cosines, the corner's
// x, y, z, turned by a drag). It starts at the dictionary's strongest concept in the space. A word clicked becomes the
// middle, with its own nearest round it; the words looked at stay as a trail to go back by (Esc goes back one); a word
// typed is jumped to; a term double-clicked opens its page. A word is found by its key in the space, so a concept (a
// term's names folded into one) is the term however many words its name has.

import { lsaExplain } from "../../domain/relevance/index.js";
import { esc } from "../app/index.js";
import { space3dInner, spaceLayout, spaceSize } from "./space.js";

const MAP_NEAR = 15, CONCEPT = "∷";
/* a word worth showing: not a code, not a number, more than a letter (as the corpus's explainNear keeps) */
const mapWordKept = (t) => t.startsWith(CONCEPT) || (!/\d{3,}/.test(t) && !/^[\d.,e+-]+$/i.test(t) && t.length > 1);
/* the words looked at and the turn, kept while the page is drawn again, for the same space */
let mapKept = null;

/**
 * A word of the space explained by its key, as the corpus's explainNear explains a word: its nearest words with their
 * vectors and cosines, each named (a concept by its term's name) and keyed.
 * @returns {any | null}
 */
export function explainKey(c, key, limit = MAP_NEAR) {
  const ex = c && c.lsa ? lsaExplain(c.lsa, key, limit, mapWordKept) : null;
  if (!ex || !ex.near.length) return null;
  const nameOf = (t) => c.conceptNames.get(t) || t;
  return { ...ex, base: { ...ex.base, name: nameOf(ex.base.term) }, near: ex.near.map((x) => ({ ...x, name: nameOf(x.term) })) };
}

/** Where the walk starts: the dictionary's concept with the longest vector in the space, else the folder's word. */
function mapStart(c) {
  const lsa = c.lsa, k = lsa.k;
  let best = null, bestLen = -1;
  for (const want of [true, false]) {
    for (const [key, j] of lsa.terms) {
      if (key.startsWith(CONCEPT) !== want || !mapWordKept(key)) continue;
      let s = 0;
      for (let x = 0; x < k; x++) s += (lsa.termVecs[j * k + x] * lsa.sigma[x]) ** 2;
      if (s > bestLen) { bestLen = s; best = key; }
    }
    if (best) return best;
  }
  return null;
}

/**
 * Mounts the map in `host`.
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ open: (id: number) => void }} o a term's page opened
 */
export function mountMeaningMap(host, app, o) {
  const c = app.corpus, first = c && c.lsa ? mapStart(c) : null;
  if (!first) { host.innerHTML = `<p class="thint">${esc(app.t("map.none"))}</p>`; return; }
  host.innerHTML = `<div class="tmap"><div class="mmbar"><nav class="mmtrail" aria-label="${esc(app.t("map.trail"))}"></nav><span class="grow"></span>` +
    `<form class="mmfind"><input type="search" placeholder="${esc(app.t("map.find"))}" aria-label="${esc(app.t("map.find"))}"></form></div>` +
    `<p class="thint mmsay" aria-live="polite"></p><div class="mmbody"></div><p class="thint">${esc(app.t("map.hint"))}</p></div>`;
  const body = host.querySelector(".mmbody"), trailEl = host.querySelector(".mmtrail"), say = host.querySelector(".mmsay");
  const kept = mapKept && mapKept.lsa === c.lsa ? mapKept : null;
  const rot = kept ? { ...kept.rot } : { yaw: 0.6, pitch: -0.35 };
  /* the words looked at, by key, the last the middle; the middle explained, and laid out */
  let trail = kept ? kept.trail.slice() : [first], ex = null, layout = null;

  const draw = () => {
    const svg = body.querySelector("svg[data-mm-3d]");
    if (svg) svg.innerHTML = space3dInner(ex, null, rot, layout, "data-mm-pick");
  };
  const show = () => {
    ex = explainKey(c, trail[trail.length - 1]);
    if (!ex) { trail = [first]; ex = explainKey(c, first); }
    layout = spaceLayout(ex);
    const w = Math.max(320, Math.round(body.clientWidth || 620)), h = Math.max(360, Math.min(640, Math.round(w * 0.62)));
    spaceSize(w);
    body.innerHTML = `<svg class="spmap spmap3d" data-mm-3d tabindex="0" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(app.t("space.map3", { term: ex.base.name }))}"></svg>`;
    draw();
    const nameOf = (key) => c.conceptNames.get(key) || key;
    trailEl.innerHTML = trail.map((key, i) => `${i ? '<span aria-hidden="true">›</span>' : ""}<button type="button" data-mm-trail="${i}" aria-current="${i === trail.length - 1}">${esc(nameOf(key))}</button>`).join("");
    mapKept = { lsa: c.lsa, trail: trail.slice(), rot };
  };
  /** A word made the middle; the trail keeps the way there. */
  const go = (key) => {
    if (!key || key === trail[trail.length - 1] || !explainKey(c, key, 1)) return;
    trail.push(key);
    say.textContent = "";
    show();
  };
  const termOf = (key) => (key && key.startsWith(CONCEPT) && app.state.glossary ? app.state.glossary.terms[Number(key.slice(1))] : null);
  const keyOfPick = (el) => { const x = ex.near.find((n) => n.name === el.dataset.mmPick); return x ? x.term : null; };

  body.addEventListener("click", (e) => { const el = e.target.closest("[data-mm-pick]"); if (el) go(keyOfPick(el)); });
  /* a term double-clicked: its page (the second click's word is the middle by then) */
  body.addEventListener("dblclick", (e) => { if (e.target.closest("[data-mm-pick]") || e.target.closest(".spbase3, .spbaselab")) { const t = termOf(trail[trail.length - 1]); if (t) o.open(t.id); } });
  body.addEventListener("keydown", (e) => {
    const el = e.target.closest && e.target.closest("[data-mm-pick]");
    if (el && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); go(keyOfPick(el)); }
  });
  host.addEventListener("keydown", (e) => { if (e.key === "Escape" && trail.length > 1 && !e.target.closest("input")) { e.preventDefault(); trail.pop(); show(); } });
  trailEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mm-trail]");
    if (!b) return;
    trail = trail.slice(0, Number(b.dataset.mmTrail) + 1);
    show();
  });
  /* the map turned by a drag, as a term's map is */
  body.addEventListener("pointerdown", (e) => {
    const svg = e.target.closest && e.target.closest("svg[data-mm-3d]");
    if (!svg || e.target.closest("[data-mm-pick], .spbase3, .spbaselab")) return;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    let x0 = e.clientX, y0 = e.clientY;
    const move = (m) => {
      rot.yaw += (m.clientX - x0) * 0.01;
      rot.pitch = Math.max(-1.45, Math.min(1.45, rot.pitch + (m.clientY - y0) * 0.01));
      x0 = m.clientX;
      y0 = m.clientY;
      draw();
    };
    const up = () => { svg.removeEventListener("pointermove", move); svg.removeEventListener("pointerup", up); };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerup", up);
  });
  host.querySelector(".mmfind").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = /** @type {HTMLInputElement} */ (host.querySelector(".mmfind input")), word = input.value.trim();
    if (!word) return;
    /* a term by its name, else the word as the corpus reads it */
    const low = word.toLowerCase(), g = app.state.glossary, t = g && g.terms.find((x) => x.name.toLowerCase() === low || (x.korean || "").toLowerCase() === low);
    const found = t && c.lsa.terms.has(CONCEPT + t.id) ? CONCEPT + t.id : (c.explainNear(word, 1) || { base: {} }).base.term;
    if (found && explainKey(c, found, 1)) { input.value = ""; say.textContent = ""; if (found !== trail[trail.length - 1]) { trail.push(found); show(); } return; }
    say.textContent = app.t("map.notFound", { word });
  });
  show();
}
