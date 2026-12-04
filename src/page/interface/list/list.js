// SPDX-License-Identifier: Apache-2.0
// The documents of the folder, at the bottom of Home: a table under the search, a column's header sorting by it
// (again: the other way). A row opens the document in the graph's reader, by click or by Enter. This is the way to
// everything the graph shows for a person who uses the keyboard or a screen reader.

import { FAMILIES } from "../../domain/vocabulary/index.js";
import { dateText, esc, familyClass, folderOf, sizeText } from "../app/index.js";

const PAGE = 500;
const COLUMNS = ["name", "type", "folder", "modified", "size", "keywords"];

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountList(app) {
  const host = document.getElementById("listview");
  let sort = { by: "name", dir: 1 }, shown = PAGE, filter = "";
  host.innerHTML = `<div class="lhead"><h2></h2><input class="lfilter" type="search"><span class="lcount"></span></div><table class="docs"><colgroup>${COLUMNS.map((c) => `<col class="c-${c}">`).join("")}</colgroup><thead><tr></tr></thead><tbody></tbody></table><div class="lmore"></div>`;
  const h2 = host.querySelector("h2"), input = host.querySelector(".lfilter"), count = host.querySelector(".lcount");
  const head = host.querySelector("thead tr"), body = host.querySelector("tbody"), more = host.querySelector(".lmore");

  const keyOf = (d, by) => {
    const doc = app.corpus.docs[d];
    if (by === "type") return FAMILIES.indexOf(doc.family) * 100 + (doc.unreadable ? 1 : 0);
    if (by === "folder") return folderOf(doc.path).toLowerCase();
    if (by === "modified") return doc.modified || 0;
    if (by === "size") return doc.size;
    if (by === "keywords") return (app.corpus.keywords(d, 1)[0] || [""])[0];
    return doc.name.toLowerCase();
  };
  const rows = () => {
    const c = app.corpus;
    if (!c) return [];
    const f = filter.toLowerCase();
    const out = [];
    for (let d = 0; d < c.docs.length; d++) {
      if (!app.visible(d)) continue;
      if (app.state.matches && !app.state.matches.has(d)) continue;
      if (f && !c.docs[d].name.toLowerCase().includes(f)) continue;
      out.push(d);
    }
    const keys = new Map(out.map((d) => [d, keyOf(d, sort.by)]));
    return out.sort((a, b) => {
      const x = keys.get(a), y = keys.get(b);
      return (x < y ? -1 : x > y ? 1 : a - b) * sort.dir;
    });
  };
  const render = () => {
    const c = app.corpus;
    host.hidden = !c || !c.docs.length;
    h2.textContent = app.t("list.title");
    input.placeholder = app.t("list.filter");
    input.setAttribute("aria-label", app.t("list.filter"));
    head.innerHTML = COLUMNS.map((k) => `<th${sort.by === k ? ` aria-sort="${sort.dir > 0 ? "ascending" : "descending"}"` : ""}><button type="button" data-sort="${k}">${esc(app.t("col." + k))}${sort.by === k ? (sort.dir > 0 ? " ↑" : " ↓") : ""}</button></th>`).join("");
    if (!c) { body.innerHTML = ""; count.textContent = ""; more.innerHTML = ""; return; }
    const list = rows();
    count.textContent = app.t("list.count", { n: list.length.toLocaleString(app.lang), total: c.docs.length.toLocaleString(app.lang) });
    body.innerHTML = list.length ? list.slice(0, shown).map((d) => {
      const doc = c.docs[d];
      const kw = doc.unreadable ? `<span class="why">${esc(app.t("why." + doc.unreadable.why, { ext: doc.ext, modern: doc.ext + "x" }))}</span>` : esc(c.keywords(d, 5).map(([t]) => t).join(", "));
      return `<tr class="row" tabindex="0" data-doc="${d}" aria-selected="${app.state.selected === d}"><td title="${esc(doc.path)}"><span class="dot ${familyClass(doc.family)}${doc.unreadable ? " hollow" : ""}"></span> ${esc(doc.name)}</td>` +
        `<td>${esc(app.t("family." + doc.family))} <span class="lcount">${esc(doc.ext)}</span></td><td>${esc(folderOf(doc.path))}</td>` +
        `<td class="num">${esc(dateText(doc.modified, app.lang))}</td><td class="num">${esc(sizeText(doc.size))}</td><td class="kw">${kw}</td></tr>`;
    }).join("") : `<tr><td colspan="6" class="lcount">${esc(app.t("list.empty"))}</td></tr>`;
    more.innerHTML = list.length > shown ? `<button type="button" class="pgmore">+${(list.length - shown).toLocaleString(app.lang)}</button>` : "";
  };
  head.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-sort]");
    if (!b) return;
    sort = sort.by === b.dataset.sort ? { by: sort.by, dir: -sort.dir } : { by: b.dataset.sort, dir: b.dataset.sort === "modified" || b.dataset.sort === "size" ? -1 : 1 };
    render();
  });
  input.addEventListener("input", () => { filter = input.value.trim(); shown = PAGE; render(); });
  more.addEventListener("click", () => { shown += PAGE; render(); });
  const open = (tr) => {
    app.setView("graph");
    app.select(Number(tr.dataset.doc));
  };
  body.addEventListener("click", (e) => { const tr = e.target.closest("tr.row"); if (tr) open(tr); });
  body.addEventListener("keydown", (e) => {
    const tr = e.target.closest("tr.row");
    if (!tr) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(tr); } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? tr.nextElementSibling : tr.previousElementSibling;
      if (next) next.focus();
    }
  });
  for (const ev of ["corpus", "edges", "filter", "query", "lang"]) app.on(ev, () => { shown = PAGE; render(); });
  app.on("select", (d) => { for (const tr of body.querySelectorAll("tr.row")) tr.setAttribute("aria-selected", String(Number(tr.dataset.doc) === d)); });
  render();
}
