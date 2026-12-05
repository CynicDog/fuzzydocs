// SPDX-License-Identifier: Apache-2.0
// The dictionary's pivot, on its front page (application/glossary/pivot.js): rows are the dictionary's layers down to
// its terms, columns a dimension of the corpus, cells a count. In the manner of Power BI's matrix:
// - a row's ▸ opens it to the layer under it, ▾ folds it; a column's ▸ opens a folder to its subfolders, a year to its
//   months; each axis also opens or folds whole;
// - what is counted (documents, columns, mentions) and by what (folder, kind of file, year changed) are toggles;
// - each cell is shaded by its share of the largest; a click on a cell lists its documents, each opening in the reader.
// What is open is kept for the dictionary while the page is open.

import { pivotCell, pivotTable } from "../../application/glossary/index.js";
import { esc, familyClass, folderOf } from "../app/index.js";

const MEASURES = ["docs", "columns", "mentions"], DIMS = ["folder", "family", "year"];

/**
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ levels: { name: string }[], terms: any[], uses: any, state: { measure: string, dim: string, rowsOpen: Set<string>, colsOpen: Set<string>, cell: any } }} o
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
  /* every group of the dictionary's layers, and every column with something under it: for opening a whole axis */
  const allRows = () => {
    const keys = new Set();
    for (const t of o.terms) for (let d = 1; d <= t.path.length; d++) keys.add(t.path.slice(0, d).join("\u0000"));
    return keys;
  };
  const render = () => {
    table = pivotTable({ levels: o.levels, terms: o.terms, uses: o.uses, docs, measure: st.measure, dim: st.dim, rowsOpen: st.rowsOpen, colsOpen: st.colsOpen });
    const n = (v) => (v ? v.toLocaleString(app.lang) : "");
    const heat = (v) => (v && table.max ? ` style="--h:${(v / table.max).toFixed(3)}"` : "");
    const head = table.cols.map((c, j) => `<th scope="col" class="pvcol" data-j="${j}" style="--d:${c.depth}">${c.kids ? `<button type="button" class="pvtog" data-col="${esc(c.key)}" aria-expanded="${c.open}" aria-label="${esc(app.t(c.open ? "pivot.fold" : "pivot.open", { name: colLabel(c) }))}">${c.open ? "▾" : "▸"}</button>` : ""}<span>${esc(colLabel(c))}</span></th>`).join("");
    const body = table.rows.map((r, i) => `<tr class="${r.kids ? "pvgroup" : "pvterm"}"><th scope="row" style="--d:${r.depth}">${r.kids ? `<button type="button" class="pvtog" data-row="${esc(r.key)}" aria-expanded="${r.open}" aria-label="${esc(app.t(r.open ? "pivot.fold" : "pivot.open", { name: r.label }))}">${r.open ? "▾" : "▸"}</button>` : `<span class="pvleaf" aria-hidden="true">·</span>`}<span class="pvname">${esc(r.label)}</span>${r.level ? `<small>${esc(r.level)}</small>` : ""}</th>` +
      table.cols.map((c, j) => { const v = r.values.get(c.key) || 0; return `<td${heat(v)}>${v ? `<button type="button" data-cell="${i}:${j}" aria-pressed="${st.cell && st.cell.row === r.key && st.cell.col === c.key}">${n(v)}</button>` : ""}</td>`; }).join("") +
      `<td class="pvtot">${r.total ? `<button type="button" data-cell="${i}:-1" aria-pressed="${st.cell && st.cell.row === r.key && st.cell.col === ""}">${n(r.total)}</button>` : ""}</td></tr>`).join("");
    const foot = `<tr><th scope="row">${esc(app.t("pivot.total"))}</th>${table.cols.map((c) => `<td>${n(table.total.values.get(c.key) || 0)}</td>`).join("")}<td class="pvtot">${n(table.total.total)}</td></tr>`;
    const toggles = (name, list, value) => `<div class="tseg" role="group" aria-label="${esc(app.t("pivot." + name))}"><span class="pvlab">${esc(app.t("pivot." + name))}</span>${list.map((k) => `<button type="button" data-${name}="${k}" aria-pressed="${value === k}">${esc(app.t("pivot." + name + "." + k))}</button>`).join("")}</div>`;
    let cellHtml = "";
    if (st.cell) {
      const r = table.rows.find((x) => x.key === st.cell.row), c = table.cols.find((x) => x.key === st.cell.col) || null;
      if (r) {
        const list = pivotCell({ uses: o.uses, docs, measure: st.measure, dim: st.dim }, r, st.cell.col ? c : null);
        cellHtml = `<div class="pvcell"><h4>${esc(app.t("pivot.cell", { row: r.label, col: c ? colLabel(c) : app.t("pivot.total"), n: list.length }))}</h4><div class="tmentions">${list.slice(0, 60).map((d) => `<button type="button" class="tdoc" data-doc="${d}" title="${esc(docs[d].path)}"><span class="dot ${familyClass(docs[d].family)}"></span>${esc(docs[d].name)}<span class="n">${esc(folderOf(docs[d].path))}</span></button>`).join("")}</div></div>`;
      }
    }
    host.innerHTML = `<section class="tpivot"><h3>${esc(app.t("pivot.title"))}</h3><p class="thint">${esc(app.t("pivot.why"))}</p>` +
      `<div class="pvbar">${toggles("measure", MEASURES, st.measure)}${toggles("dim", DIMS, st.dim)}<span class="grow"></span>` +
      `<button type="button" data-all="rows-open">${esc(app.t("pivot.rowsOpen"))}</button><button type="button" data-all="rows-fold">${esc(app.t("pivot.rowsFold"))}</button>` +
      `<button type="button" data-all="cols-open">${esc(app.t("pivot.colsOpen"))}</button><button type="button" data-all="cols-fold">${esc(app.t("pivot.colsFold"))}</button></div>` +
      (table.rows.length ? `<div class="pvwrap"><table class="pvt"><thead><tr><th class="pvcorner" scope="col">${esc(o.levels.map((l) => l.name).join(" › ") || app.t("terms.stat.terms"))}</th>${head}<th scope="col" class="pvtot">${esc(app.t("pivot.total"))}</th></tr></thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div>` : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) +
      cellHtml + "</section>";
  };
  host.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !host.contains(b)) return;
    if (b.dataset.measure) { st.measure = b.dataset.measure; st.cell = null; }
    else if (b.dataset.dim) { st.dim = b.dataset.dim; st.colsOpen.clear(); st.cell = null; }
    else if (b.dataset.row !== undefined) { if (st.rowsOpen.has(b.dataset.row)) st.rowsOpen.delete(b.dataset.row); else st.rowsOpen.add(b.dataset.row); }
    else if (b.dataset.col !== undefined) { if (st.colsOpen.has(b.dataset.col)) st.colsOpen.delete(b.dataset.col); else st.colsOpen.add(b.dataset.col); }
    else if (b.dataset.all === "rows-open") { for (const k of allRows()) st.rowsOpen.add(k); }
    else if (b.dataset.all === "rows-fold") st.rowsOpen.clear();
    else if (b.dataset.all === "cols-open") { for (let pass = 0; pass < 8; pass++) { const t = pivotTable({ levels: o.levels, terms: o.terms, uses: o.uses, docs, measure: st.measure, dim: st.dim, rowsOpen: new Set(), colsOpen: st.colsOpen }); let added = false; for (const c of t.cols) if (c.kids && !st.colsOpen.has(c.key)) { st.colsOpen.add(c.key); added = true; } if (!added) break; } }
    else if (b.dataset.all === "cols-fold") st.colsOpen.clear();
    else if (b.dataset.cell) {
      const [i, j] = b.dataset.cell.split(":").map(Number), r = table.rows[i], c = j >= 0 ? table.cols[j] : null;
      const same = st.cell && st.cell.row === r.key && st.cell.col === (c ? c.key : "");
      st.cell = same ? null : { row: r.key, col: c ? c.key : "" };
    } else return;
    e.stopPropagation();
    render();
  });
  render();
}
