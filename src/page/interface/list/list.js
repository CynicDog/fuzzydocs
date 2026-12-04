// SPDX-License-Identifier: Apache-2.0
// The documents of the folder, at the bottom of Home, a card each: its type and name, its folder, when it was changed
// and how large it is, and its heaviest words (or, for a file that could not be read, why). The cards can be sorted by
// name, date, size or type, and narrowed by a name; they follow the side panel's filters and the search. A card opens
// its document in the graph's reader, by click or by Enter. This is the way to everything the graph shows for a person
// who uses the keyboard or a screen reader.

import { FAMILIES } from "../../domain/vocabulary/index.js";
import { choiceOf, choicesHtml, dateText, esc, familyClass, folderOf, sizeText } from "../app/index.js";

const PAGE = 120;

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountList(app) {
  const host = document.getElementById("listview");
  let sort = "name", shown = PAGE, filter = "";
  host.innerHTML = '<div class="lhead"><h2></h2><span class="lcount"></span><span class="grow"></span><span class="lsort"></span><input class="lfilter" type="search"></div><ul class="dcards"></ul><div class="lmore"></div>';
  const h2 = host.querySelector("h2"), input = host.querySelector(".lfilter"), count = host.querySelector(".lcount");
  const sorter = host.querySelector(".lsort"), cards = host.querySelector(".dcards"), more = host.querySelector(".lmore");

  const keyOf = (d) => {
    const doc = app.corpus.docs[d];
    if (sort === "type") return FAMILIES.indexOf(doc.family) * 100 + (doc.unreadable ? 1 : 0);
    if (sort === "modified") return -(doc.modified || 0);
    if (sort === "size") return -doc.size;
    return doc.name.toLowerCase();
  };
  const rows = () => {
    const c = app.corpus;
    if (!c) return [];
    const f = filter.toLowerCase(), out = [];
    for (let d = 0; d < c.docs.length; d++) {
      if (!app.visible(d)) continue;
      if (app.state.matches && !app.state.matches.has(d)) continue;
      if (f && !c.docs[d].name.toLowerCase().includes(f)) continue;
      out.push(d);
    }
    const keys = new Map(out.map((d) => [d, keyOf(d)]));
    return out.sort((a, b) => { const x = keys.get(a), y = keys.get(b); return x < y ? -1 : x > y ? 1 : a - b; });
  };
  const card = (d) => {
    const c = app.corpus, doc = c.docs[d];
    const about = doc.unreadable ? `<div class="dwhy">${esc(app.t("why." + doc.unreadable.why, { ext: doc.ext, modern: doc.ext + "x" }))}</div>`
      : `<div class="dkw">${c.keywords(d, 4).map(([t]) => `<span>${esc(t)}</span>`).join("")}</div>`;
    return `<li class="doccard${doc.unreadable ? " unread" : ""}${app.state.selected === d ? " on" : ""}" tabindex="0" data-doc="${d}" title="${esc(doc.path)}">` +
      `<div class="dtop2"><span class="dot ${familyClass(doc.family)}${doc.unreadable ? " hollow" : ""}"></span><span class="dtype">${esc(app.t("family." + doc.family))} ${esc(doc.ext)}</span><span class="grow"></span><span class="dmeta">${esc(sizeText(doc.size))}</span></div>` +
      `<div class="dname">${esc(doc.name)}</div><div class="dmeta">${esc(folderOf(doc.path) || app.state.folderName)}${doc.modified ? " · " + esc(dateText(doc.modified, app.lang)) : ""}</div>${about}</li>`;
  };
  const render = () => {
    const c = app.corpus;
    host.hidden = !c || !c.docs.length;
    h2.textContent = app.t("list.title");
    input.placeholder = app.t("list.filter");
    input.setAttribute("aria-label", app.t("list.filter"));
    sorter.innerHTML = choicesHtml("sort", ["name", "modified", "size", "type"].map((k) => ({ value: k, label: app.t("col." + k) })), sort, { label: app.t("list.sort") });
    if (!c) { cards.innerHTML = ""; count.textContent = ""; more.innerHTML = ""; return; }
    const list = rows();
    count.textContent = app.t("list.count", { n: list.length.toLocaleString(app.lang), total: c.docs.length.toLocaleString(app.lang) });
    cards.innerHTML = list.length ? list.slice(0, shown).map(card).join("") : `<li class="lcount">${esc(app.t("list.empty"))}</li>`;
    more.innerHTML = list.length > shown ? `<button type="button" class="pgmore">+${(list.length - shown).toLocaleString(app.lang)}</button>` : "";
  };
  sorter.addEventListener("click", (e) => {
    const b = choiceOf(e);
    if (!b) return;
    sort = b.dataset.v;
    render();
  });
  input.addEventListener("input", () => { filter = input.value.trim(); shown = PAGE; render(); });
  more.addEventListener("click", () => { shown += PAGE; render(); });
  const open = (el) => {
    app.setView("graph");
    app.select(Number(el.dataset.doc));
  };
  cards.addEventListener("click", (e) => { const el = e.target.closest(".doccard"); if (el) open(el); });
  cards.addEventListener("keydown", (e) => {
    const el = e.target.closest(".doccard");
    if (el && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(el); }
  });
  for (const ev of ["corpus", "edges", "filter", "query", "lang"]) app.on(ev, () => { shown = PAGE; render(); });
  render();
}
