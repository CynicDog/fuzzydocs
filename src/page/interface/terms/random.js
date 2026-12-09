// SPDX-License-Identifier: Apache-2.0
// A dictionary's terms one at a time in a shuffled order, to learn them (랜덤): the word with its group, then its
// meaning when asked: the Korean name and the definition, its forms, an example with its translations, and a note.
// Space or Enter shows the meaning, → the next word and ← the one before; the order and the place in it are kept by
// the dictionary (`deck`), so leaving and coming back goes on where it was.

import { esc } from "../app/index.js";

/**
 * The order of `n` terms, shuffled (Fisher–Yates).
 * @param {number} n
 * @param {() => number} [random]
 */
export function shuffled(n, random = Math.random) {
  const out = Array.from({ length: n }, (_x, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Mounts the shuffled terms in `host`.
 * @param {HTMLElement} host
 * @param {any} app
 * @param {{ terms: any[], deck: { order: number[], at: number, shown: boolean }, lang?: string, open: (id: number) => void }} o
 */
export function mountRandom(host, app, { terms, deck, lang = "", open }) {
  const n = terms.length;
  if (!n) { host.innerHTML = `<p class="thint">${esc(app.t("rand.none"))}</p>`; return; }
  if (deck.order.length !== n) Object.assign(deck, { order: shuffled(n), at: 0, shown: false });
  const fmt = (v) => Number(v).toLocaleString(app.lang);
  const render = () => {
    const t = terms[deck.order[deck.at]];
    const x = t.extra || {};
    const gender = x.Gender ? ` <span class="trand-g">${esc(x.Gender)}</span>` : "";
    const meaning = deck.shown
      ? `<div class="trand-meaning">${t.korean ? `<p class="trand-ko">${esc(t.korean)}</p>` : ""}${t.about ? `<p class="trand-en">${esc(t.about)}</p>` : ""}` +
        (t.synonyms.length ? `<p class="trand-forms"><b>${esc(app.t("rand.forms"))}</b> ${esc(t.synonyms.join(", "))}</p>` : "") +
        (x.Plural ? `<p class="trand-forms"><b>${esc(app.t("rand.plural"))}</b> ${esc(x.Plural)}</p>` : "") +
        (x.Example ? `<blockquote class="trand-ex"><p${lang ? ` lang="${esc(lang)}"` : ""}>${esc(x.Example)}</p>${["Example in English", "Example in Korean"].map((k) => (x[k] ? `<p>${esc(x[k])}</p>` : "")).join("")}</blockquote>` : "") +
        (t.note ? `<p class="trand-note">${esc(t.note)}</p>` : "") +
        `<button type="button" class="trand-open" data-rand="open">${esc(app.t("rand.open"))}</button></div>`
      : `<button type="button" class="primary trand-show" data-rand="show">${esc(app.t("rand.show"))}</button>`;
    host.innerHTML = `<div class="trand" tabindex="0" aria-label="${esc(app.t("dict.tab.random"))}">` +
      `<div class="trand-bar"><span class="trand-at">${esc(app.t("rand.at", { i: fmt(deck.at + 1), n: fmt(n) }))}</span><span class="grow"></span>` +
      `<span class="thint">${esc(app.t("rand.keys"))}</span><button type="button" data-rand="shuffle">${esc(app.t("rand.shuffle"))}</button></div>` +
      `<div class="trand-card"><small class="trand-path">${esc(t.path.join(" · "))}</small><p class="trand-word"${lang ? ` lang="${esc(lang)}"` : ""}>${esc(t.name)}${gender}</p>${meaning}</div>` +
      `<div class="trand-nav"><button type="button" data-rand="prev"${deck.at ? "" : " disabled"}>← ${esc(app.t("rand.prev"))}</button>` +
      `<button type="button" class="primary" data-rand="next">${esc(app.t("rand.next"))} →</button></div></div>`;
  };
  const act = (what) => {
    if (what === "show") deck.shown = true;
    else if (what === "next") Object.assign(deck, { at: (deck.at + 1) % n, shown: false });
    else if (what === "prev") Object.assign(deck, { at: Math.max(0, deck.at - 1), shown: false });
    else if (what === "shuffle") Object.assign(deck, { order: shuffled(n), at: 0, shown: false });
    else if (what === "open") { open(terms[deck.order[deck.at]].id); return; }
    render();
    host.querySelector(".trand")?.focus({ preventScroll: true });
  };
  host.addEventListener("click", (e) => { const b = e.target.closest("[data-rand]"); if (b) act(b.dataset.rand); });
  host.addEventListener("keydown", (e) => {
    if (e.target.closest("input,textarea,select")) return;
    if (e.key === "ArrowRight") act("next");
    else if (e.key === "ArrowLeft") act("prev");
    else if ((e.key === " " || e.key === "Enter") && !e.target.closest("button")) act(deck.shown ? "next" : "show");
    else return;
    e.preventDefault();
  });
  render();
  host.querySelector(".trand")?.focus({ preventScroll: true });
}
