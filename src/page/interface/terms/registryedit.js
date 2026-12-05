// SPDX-License-Identifier: Apache-2.0
// 스키마 › 관리: the schema and the sensitive file, each as a table of rows to edit in the page (a column of a table,
// SYSCAT's; an entry of the sensitive file). A row is added, edited in place, copied or deleted; each change is written
// back as the file kept in this browser (as CSV), and the IT meta is made again from it. The rows are found by a box
// and shown a page at a time, for a schema of many thousands; the whole is saved as CSV.

import { esc } from "../app/index.js";

const REG_PAGE = 100;

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function registryEditor(app) {
  /* each file's state: what is typed in its box, its page, the row being edited (an index, -1 a new one) and its draft */
  const st = { schema: { find: "", page: 0, editing: null, draft: {} }, sensitive: { find: "", page: 0, editing: null, draft: {} } };
  const rowsOf = (kind) => app.actions.registryRows(kind);
  const shown = (kind) => {
    const q = st[kind].find.trim().toLowerCase();
    return rowsOf(kind).map((r, i) => [r, i]).filter(([r]) => !q || Object.values(r).some((v) => String(v).toLowerCase().includes(q)));
  };
  const table = (kind) => {
    const s = st[kind], cols = app.actions.registryColumns(kind), rows = shown(kind), pages = Math.max(1, Math.ceil(rows.length / REG_PAGE));
    if (s.page >= pages) s.page = pages - 1;
    const editRow = (i) => `<tr class="redit" data-reg-row="${i}">${cols.map(([k, h]) => `<td><input class="rcell" data-reg-cell="${k}" value="${esc(s.draft[k] ?? "")}" aria-label="${esc(h)}" autocomplete="off" spellcheck="false"></td>`).join("")}<td class="enacts"><button type="button" class="primary" data-reg-save="${kind}">${esc(app.t("reg.save"))}</button><button type="button" data-reg-cancel="${kind}">${esc(app.t("reg.cancel"))}</button></td></tr>`;
    const viewRow = ([r, i]) => (s.editing === i ? editRow(i) : `<tr>${cols.map(([k]) => `<td>${k === "column" ? `<b>${esc(r[k])}</b>` : esc(r[k])}</td>`).join("")}<td class="enacts"><button type="button" data-reg-edit="${kind}" data-i="${i}">${esc(app.t("entry.edit"))}</button><button type="button" data-reg-copy="${kind}" data-i="${i}">${esc(app.t("reg.copy"))}</button><button type="button" data-reg-del="${kind}" data-i="${i}">${esc(app.t("shape.remove"))}</button></td></tr>`);
    const slice = rows.slice(s.page * REG_PAGE, (s.page + 1) * REG_PAGE);
    return `<div class="rtools"><input type="search" class="gcolfind" data-reg-find="${kind}" value="${esc(s.find)}" placeholder="${esc(app.t("reg.find", { n: rowsOf(kind).length }))}" aria-label="${esc(app.t("reg.find", { n: rowsOf(kind).length }))}"><button type="button" data-reg-add="${kind}">+ ${esc(app.t("reg.add"))}</button><span class="grow"></span>${rowsOf(kind).length ? `<button type="button" data-reg-csv="${kind}">${esc(app.t("reg.csv"))}</button>` : ""}</div>` +
      `<div class="ttable rtable"><table><thead><tr>${cols.map(([, h]) => `<th>${esc(h)}</th>`).join("")}<th></th></tr></thead><tbody>${s.editing === -1 ? editRow(-1) : ""}${slice.map(viewRow).join("")}</tbody></table></div>` +
      (pages > 1 ? `<div class="rpager"><button type="button" data-reg-page="${kind}" data-to="${s.page - 1}" ${s.page ? "" : "disabled"}>‹</button><span class="tsub">${esc(app.t("reg.page", { p: s.page + 1, of: pages, n: rows.length }))}</span><button type="button" data-reg-page="${kind}" data-to="${s.page + 1}" ${s.page + 1 < pages ? "" : "disabled"}>›</button></div>` : "");
  };
  const write = async (kind, rows) => { const why = await app.actions.saveRegistryRows(kind, rows); if (why) app.actions.error(why); };
  return {
    html(kind) { return table(kind); },
    /** A click in 관리: returns true when it was the editor's. */
    async click(e, rerender) {
      const b = e.target.closest("button");
      if (!b) return false;
      const d = b.dataset;
      const kind = d.regAdd || d.regEdit || d.regCopy || d.regDel || d.regSave || d.regCancel || d.regPage || d.regCsv;
      if (!kind || !st[kind]) return false;
      const s = st[kind], rows = rowsOf(kind);
      if (d.regAdd) { s.editing = -1; s.draft = {}; }
      else if (d.regEdit) { s.editing = Number(d.i); s.draft = { ...rows[Number(d.i)] }; }
      else if (d.regCopy) { s.editing = -1; s.draft = { ...rows[Number(d.i)] }; }
      else if (d.regDel) { await write(kind, rows.filter((_r, i) => i !== Number(d.i))); }
      else if (d.regCancel) { s.editing = null; s.draft = {}; }
      else if (d.regPage) { s.page = Math.max(0, Number(d.to)); }
      else if (d.regCsv) { app.actions.download(app.actions.registryCsv(kind, rows), "text/csv", kind + ".csv"); return true; }
      else if (d.regSave) {
        /* a column is needed, and a table for the schema */
        const draft = Object.fromEntries(Object.entries(s.draft).map(([k, v]) => [k, String(v ?? "").trim()]));
        if (!draft.column || (kind === "schema" && !draft.table)) { app.actions.error(app.t(kind === "schema" ? "reg.needTable" : "reg.needColumn")); return true; }
        const next = s.editing === -1 ? [draft, ...rows] : rows.map((r, i) => (i === s.editing ? draft : r));
        s.editing = null;
        s.draft = {};
        await write(kind, next);
      }
      rerender();
      if (s.editing !== null) document.querySelector(`[data-reg-row="${s.editing}"] input`)?.focus();
      return true;
    },
    /** A cell typed into: kept in the draft, nothing drawn again (Hangul is composed in it). */
    input(e) {
      const cell = e.target.closest && e.target.closest("input[data-reg-cell]");
      if (cell) { const row = cell.closest("tr[data-reg-row]"), kind = row && row.closest(".rsec") ? row.closest(".rsec").dataset.kind : ""; if (kind) st[kind].draft[cell.dataset.regCell] = cell.value; return "kept"; }
      const find = e.target.closest && e.target.closest("input[data-reg-find]");
      if (find) { if (e.isComposing) return "kept"; st[find.dataset.regFind].find = find.value; st[find.dataset.regFind].page = 0; return "find"; }
      return "";
    },
  };
}
