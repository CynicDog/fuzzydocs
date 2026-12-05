// SPDX-License-Identifier: Apache-2.0
// The dictionary's pivot, on its front page (application/glossary/pivot.js): rows are the dictionary's layers down to
// its terms, columns a dimension of the corpus, cells a count. In the manner of Power BI's matrix:
// - a row's ▸ opens it to the layer under it, ▾ folds it; a column's ▸ opens a folder to its subfolders, a year to its
//   months; each axis also drills down or up one level at a time, every row (or column) of that level at once;
// - what is counted is the documents whose text mentions the row's terms; by what (folder, kind of file, year
//   changed) is a toggle;
// - each cell is shaded by its share of the largest; a click on a cell lists its documents, each opening in the reader.
// What is open is kept for the dictionary while the page is open.

import { pivotCell, pivotTable } from "../../application/glossary/index.js";
import { esc, familyClass, folderOf } from "../app/index.js";

const DIMS = ["folder", "family", "year"];

/**
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ levels: { name: string }[], terms: any[], uses: any, state: { measure: string, dim: string, rowsOpen: Set<string>, colsOpen: Set<string>, cell: any }, files?: boolean, title?: string, why?: string, corner?: string }} o
 *   files: folders open to their files too; title, why, corner: the pivot's own words (the dictionary's by default)
 */
export function mountPivot(host, app, o) {
  const st = o.state, docs = app.corpus.docs;
  let table = null;
  const colLabel = (c) => {
    if (c.rest) return app.t("pivot.rest", { n: c.rest });
    if (st.dim === "family") return app.t("family." + c.key);
    if (c.key === ".") return app.t("pivot.root");
    return c.label;
  };
  const render = () => {
    table = pivotTable({ levels: o.levels, terms: o.terms, uses: o.uses, docs, measure: st.measure, dim: st.dim, rowsOpen: st.rowsOpen, colsOpen: st.colsOpen, files: !!o.files });
    const n = (v) => (v ? v.toLocaleString(app.lang) : "");
    const heat = (v) => (v && table.max ? ` style="--h:${(v / table.max).toFixed(3)}"` : "");
    /* the columns' header in tiers, as rows are: an open column spans what is under it and its subtotal, the subtotal
       last in its group; a closed one reaches down to the last tier. The cells follow the same order. */
    const deepest = Math.max(0, ...table.cols.map((c) => c.depth + (c.open ? 1 : 0)));
    const tiers = Array.from({ length: deepest + 1 }, () => []);
    const order = [];
    const toggle = (c) => (c.kids ? `<button type="button" class="pvtog" data-col="${esc(c.key)}" aria-expanded="${c.open}" aria-label="${esc(app.t(c.open ? "pivot.fold" : "pivot.open", { name: colLabel(c) }))}">${c.open ? "▾" : "▸"}</button>` : "");
    /* a column and what is under it (the columns after it, deeper), in the order they are shown */
    const emit = (j) => {
      const c = table.cols[j];
      let end = j + 1;
      while (end < table.cols.length && table.cols[end].depth > c.depth) end++;
      if (!c.open) { tiers[c.depth].push(`<th scope="col" class="pvcol" rowspan="${deepest - c.depth + 1}">${toggle(c)}<span>${esc(colLabel(c))}</span></th>`); order.push(j); return end; }
      tiers[c.depth].push(`<th scope="colgroup" class="pvcol pvparent" colspan="${end - j}">${toggle(c)}<span>${esc(colLabel(c))}</span></th>`);
      for (let k = j + 1; k < end;) k = emit(k);
      tiers[c.depth + 1].push(`<th scope="col" class="pvcol pvsub" rowspan="${deepest - c.depth}"><span>${esc(app.t("pivot.subtotal"))}</span></th>`);
      order.push(j);
      return end;
    };
    for (let j = 0; j < table.cols.length;) j = emit(j);
    const span = deepest + 1;
    const body = table.rows.map((r, i) => `<tr class="${r.kids ? "pvgroup" : "pvterm"}"><th scope="row" style="--d:${r.depth}">${r.kids ? `<button type="button" class="pvtog" data-row="${esc(r.key)}" aria-expanded="${r.open}" aria-label="${esc(app.t(r.open ? "pivot.fold" : "pivot.open", { name: r.label }))}">${r.open ? "▾" : "▸"}</button>` : `<span class="pvleaf" aria-hidden="true">·</span>`}<span class="pvname">${esc(r.label)}</span>${r.level ? `<small>${esc(r.level)}</small>` : ""}</th>` +
      order.map((j) => { const c = table.cols[j], v = r.values.get(c.key) || 0; return `<td${heat(v)}${v ? ` data-cell="${i}:${j}" tabindex="0" role="button" aria-pressed="${!!(st.cell && st.cell.row === r.key && st.cell.col === c.key)}"` : ""}>${n(v)}</td>`; }).join("") +
      `<td class="pvtot"${r.total ? ` data-cell="${i}:-1" tabindex="0" role="button" aria-pressed="${!!(st.cell && st.cell.row === r.key && st.cell.col === "")}"` : ""}>${n(r.total)}</td></tr>`).join("");
    const foot = `<tr><th scope="row">${esc(app.t("pivot.total"))}</th>${order.map((j) => `<td>${n(table.total.values.get(table.cols[j].key) || 0)}</td>`).join("")}<td class="pvtot">${n(table.total.total)}</td></tr>`;
    const toggles = (name, list, value) => `<div class="tseg" role="group" aria-label="${esc(app.t("pivot." + name))}"><span class="pvlab">${esc(app.t("pivot." + name))}</span>${list.map((k) => `<button type="button" data-${name}="${k}" aria-pressed="${value === k}">${esc(app.t("pivot." + name + "." + k))}</button>`).join("")}</div>`;
    let cellHtml = "";
    if (st.cell) {
      const r = table.rows.find((x) => x.key === st.cell.row), c = table.cols.find((x) => x.key === st.cell.col) || null;
      if (r) {
        const list = pivotCell({ uses: o.uses, docs, measure: st.measure, dim: st.dim, files: !!o.files }, r, st.cell.col ? c : null);
        cellHtml = `<div class="pvcell"><h4>${esc(app.t("pivot.cell", { row: r.label, col: c ? colLabel(c) : app.t("pivot.total"), n: list.length }))}</h4><div class="tmentions">${list.slice(0, 60).map((d) => `<button type="button" class="tdoc" data-doc="${d}" title="${esc(docs[d].path)}"><span class="dot ${familyClass(docs[d].family)}"></span>${esc(docs[d].name)}<span class="n">${esc(folderOf(docs[d].path))}</span></button>`).join("")}</div></div>`;
      }
    }
    host.innerHTML = `<section class="tpivot">${o.title === "" ? "" : `<h3>${esc(o.title || app.t("pivot.title"))}</h3>`}<p class="thint">${esc(o.why || app.t("pivot.why"))}</p>` +
      `<div class="pvbar">${toggles("dim", DIMS, st.dim)}<span class="grow"></span>` +
      `<div class="pvdrill" role="group" aria-label="${esc(app.t("pivot.rows"))}"><span class="pvlab">${esc(app.t("pivot.rows"))}</span><button type="button" data-drill="rows-up" title="${esc(app.t("pivot.up.why"))}">▲ ${esc(app.t("pivot.up"))}</button><button type="button" data-drill="rows-down" title="${esc(app.t("pivot.down.why"))}">▼ ${esc(app.t("pivot.down"))}</button></div>` +
      `<div class="pvdrill" role="group" aria-label="${esc(app.t("pivot.cols"))}"><span class="pvlab">${esc(app.t("pivot.cols"))}</span><button type="button" data-drill="cols-up" title="${esc(app.t("pivot.up.why"))}">▲ ${esc(app.t("pivot.up"))}</button><button type="button" data-drill="cols-down" title="${esc(app.t("pivot.down.why"))}">▼ ${esc(app.t("pivot.down"))}</button></div></div>` +
      (table.rows.length ? `<div class="pvwrap"><table class="pvt"><thead>${tiers.map((tier, t) => `<tr>${t === 0 ? `<th class="pvcorner" scope="col" rowspan="${span}">${esc(o.corner || o.levels.map((l) => l.name).join(" › ") || app.t("terms.stat.terms"))}</th>` : ""}${tier.join("")}${t === 0 ? `<th scope="col" class="pvtot" rowspan="${span}">${esc(app.t("pivot.total"))}</th>` : ""}</tr>`).join("")}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div>` : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) +
      cellHtml + "</section>";
  };
  /* drill a whole axis one level: down opens every shown row (or column) of the shallowest level that has more under it;
     up folds every open one of the deepest level */
  const drill = (axis, down) => {
    const list = axis === "rows" ? table.rows : table.cols, open = axis === "rows" ? st.rowsOpen : st.colsOpen;
    if (down) {
      const closed = list.filter((x) => x.kids && !x.open);
      if (!closed.length) return;
      const depth = Math.min(...closed.map((x) => x.depth));
      for (const x of closed) if (x.depth === depth) open.add(x.key);
    } else {
      const opened = list.filter((x) => x.open);
      if (!opened.length) return;
      const depth = Math.max(...opened.map((x) => x.depth));
      for (const x of opened) if (x.depth === depth) open.delete(x.key);
    }
  };
  const pickCell = (el) => {
    const [i, j] = el.dataset.cell.split(":").map(Number), r = table.rows[i], c = j >= 0 ? table.cols[j] : null;
    const same = st.cell && st.cell.row === r.key && st.cell.col === (c ? c.key : "");
    st.cell = same ? null : { row: r.key, col: c ? c.key : "" };
    render();
  };
  host.addEventListener("click", (e) => {
    const cell = e.target.closest("td[data-cell]");
    if (cell && host.contains(cell)) { e.stopPropagation(); pickCell(cell); return; }
    const b = e.target.closest("button");
    if (!b || !host.contains(b)) return;
    if (b.dataset.dim) { st.dim = b.dataset.dim; st.colsOpen.clear(); st.cell = null; }
    else if (b.dataset.row !== undefined) { if (st.rowsOpen.has(b.dataset.row)) st.rowsOpen.delete(b.dataset.row); else st.rowsOpen.add(b.dataset.row); }
    else if (b.dataset.col !== undefined) { if (st.colsOpen.has(b.dataset.col)) st.colsOpen.delete(b.dataset.col); else st.colsOpen.add(b.dataset.col); }
    else if (b.dataset.drill) { const [axis, way] = b.dataset.drill.split("-"); drill(axis, way === "down"); }
    else return;
    e.stopPropagation();
    render();
  });
  host.addEventListener("keydown", (e) => {
    const cell = e.target.closest("td[data-cell]");
    if (cell && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pickCell(cell); host.querySelector(`td[data-cell="${cell.dataset.cell}"]`)?.focus(); }
  });
  render();
}
