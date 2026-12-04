// SPDX-License-Identifier: Apache-2.0
// The search box and its results, an ARIA combobox: on Home, large, and in the dialog Ctrl K (or /) opens. Each
// keystroke searches the opened folder's names and contents; results are grouped by type, each with its file name,
// its folder and the line of it that matched, the words marked. ↑ and ↓ move (wrapping), Enter opens the document,
// Esc clears the box and then closes the dialog. What the search matches is told to the graph and the list, which mark
// those documents.

import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc, familyClass, folderOf, marked } from "../app/index.js";

const PER_GROUP = 6;
let searchIds = 0;

/**
 * Mounts a search box in `host`.
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ onPick: (doc: number) => void, onEscape?: () => boolean }} o `onEscape` returns true when it handled Esc
 */
export function mountSearch(host, app, o) {
  const id = "srch" + ++searchIds;
  host.innerHTML = `<div class="srchbox"><input class="srchq" id="${id}q" type="search" role="combobox" aria-expanded="false" aria-controls="${id}r" aria-autocomplete="list" autocomplete="off" spellcheck="false"><span class="srchms" aria-hidden="true"></span><button type="button" class="srchx" hidden>×</button></div>` +
    `<div class="srchres" id="${id}r" role="listbox"></div><div class="sr" aria-live="polite"></div>`;
  const input = host.querySelector(".srchq"), list = host.querySelector(".srchres"), ms = host.querySelector(".srchms"), live = host.querySelector(".sr");
  /* the box's own clear button, at its end: the browser's own sits where the padding begins */
  const clearX = host.querySelector(".srchx");
  clearX.addEventListener("mousedown", (e) => e.preventDefault());
  clearX.addEventListener("click", () => { input.value = ""; run(); input.focus(); });
  let results = [], active = -1;

  const label = () => {
    clearX.setAttribute("aria-label", app.t("search.clear"));
    clearX.title = app.t("search.clear");
    const has = !!(app.corpus && app.corpus.docs.length);
    input.placeholder = app.t(has ? "search.placeholder" : "search.placeholderEmpty");
    input.setAttribute("aria-label", app.t("search.dialog"));
  };
  const setActive = (i) => {
    active = i;
    for (const el of list.querySelectorAll(".srcho")) el.setAttribute("aria-selected", String(Number(el.dataset.i) === i));
    const el = list.querySelector(`.srcho[data-i="${i}"]`);
    if (el) { input.setAttribute("aria-activedescendant", el.id); el.scrollIntoView({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant");
  };
  const render = () => {
    const q = input.value.trim();
    if (!q) {
      list.innerHTML = "";
      input.setAttribute("aria-expanded", "false");
      live.textContent = "";
      return;
    }
    input.setAttribute("aria-expanded", "true");
    if (!results.length) {
      list.innerHTML = `<div class="srchnone">${esc(app.t("search.none", { q }))}</div>`;
      live.textContent = app.t("search.none", { q });
      return;
    }
    const docs = app.corpus.docs;
    let html = "", i = 0;
    const order = [];
    /* the groups in the order of their best result, so the best match is the first option whatever its type */
    const families = FAMILIES.filter((f) => results.some((r) => docs[r.doc].family === f));
    families.sort((a, b) => results.findIndex((r) => docs[r.doc].family === a) - results.findIndex((r) => docs[r.doc].family === b));
    for (const fam of families) {
      const group = results.filter((r) => docs[r.doc].family === fam).slice(0, PER_GROUP);
      if (!group.length) continue;
      html += `<div class="srchg" role="presentation"><span class="dot ${familyClass(fam)}"></span>${esc(app.t("family." + fam))}</div>`;
      for (const r of group) {
        const d = docs[r.doc];
        const name = r.field === 0 ? marked(d.name, { positions: r.positions }) : esc(d.name);
        const snip = r.snippet ? marked(r.snippet.text, { ranges: r.snippet.marks, tag: "mark" }) : "";
        html += `<div class="srcho" role="option" id="${id}o${i}" data-i="${i}" aria-selected="false"><span class="dot ${familyClass(d.family)}${d.unreadable ? " hollow" : ""}"></span>` +
          `<span class="sc"><span class="sl">${name}</span><span class="sp">${esc(folderOf(d.path) || app.state.folderName)}</span>${snip ? `<span class="sx">${snip}</span>` : ""}</span></div>`;
        order.push(r);
        i++;
      }
    }
    results = order;
    list.innerHTML = html;
    live.textContent = app.t("search.results", { n: order.length });
    setActive(order.length ? 0 : -1);
  };
  const run = () => {
    const q = input.value.trim();
    clearX.hidden = !input.value;
    if (!q || !app.corpus) {
      results = [];
      ms.textContent = "";
      app.setQuery("", null);
      render();
      return;
    }
    const t0 = performance.now();
    results = app.corpus.search(q, 200);
    ms.textContent = Math.round(performance.now() - t0) + " ms";
    app.setQuery(q, new Set(results.map((r) => r.doc)));
    render();
  };
  const pick = (i) => {
    const r = results[i];
    if (r) o.onPick(r.doc);
  };

  input.addEventListener("input", run);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!results.length) return;
      e.preventDefault();
      const n = results.length;
      setActive(e.key === "ArrowDown" ? (active + 1) % n : (active - 1 + n) % n);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(active < 0 ? 0 : active);
    } else if (e.key === "Escape") {
      if (input.value) { e.preventDefault(); e.stopPropagation(); input.value = ""; run(); } else if (o.onEscape && o.onEscape()) e.preventDefault();
    }
  });
  list.addEventListener("mousedown", (e) => e.preventDefault());
  list.addEventListener("click", (e) => {
    const el = e.target.closest(".srcho");
    if (el) pick(Number(el.dataset.i));
  });
  list.addEventListener("mousemove", (e) => {
    const el = e.target.closest(".srcho");
    if (el && Number(el.dataset.i) !== active) setActive(Number(el.dataset.i));
  });
  app.on("lang", () => { label(); render(); });
  app.on("corpus", () => { label(); run(); });
  label();
  return {
    input,
    focus() { input.focus(); input.select(); },
    clear() { input.value = ""; run(); },
    /** Puts text in the box and searches it. */
    set(q) { input.value = q; run(); },
  };
}
