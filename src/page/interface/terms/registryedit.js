// SPDX-License-Identifier: Apache-2.0
// IT 메타 › 관리: the schema and the sensitive file, each as a table of rows to edit in the page (a column of a table,
// SYSCAT's; an entry of the sensitive file). A row is added, edited in place, copied or deleted; each change is written
// back as the file kept in this browser (as CSV), and the IT meta is made again from it. The rows are the page's table
// (../table): found, filtered, sorted and shown a page at a time, for a schema of many thousands, and kept on their
// page while a row is edited or deleted; the whole is saved as CSV or JSON.

import { esc } from "../app/index.js";
import { tableHtml } from "../table/index.js";

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function registryEditor(app) {
  /* each file's state: the row being edited (an index, -1 a new one) and its draft */
  const st = { schema: { editing: null, draft: {} }, sensitive: { editing: null, draft: {} } };
  const rowsOf = (kind) => app.actions.registryRows(kind);
  const table = (kind) => {
    const s = st[kind], cols = app.actions.registryColumns(kind), rows = rowsOf(kind).map((r, i) => [r, i]);
    const editRow = (i) => `<tr class="redit" data-reg-row="${i}">${cols.map(([k, h]) => `<td><input class="rcell" data-reg-cell="${k}" value="${esc(s.draft[k] ?? "")}" aria-label="${esc(h)}" autocomplete="off" spellcheck="false"></td>`).join("")}<td class="enacts"><button type="button" class="primary" data-reg-save="${kind}">${esc(app.t("reg.save"))}</button><button type="button" data-reg-cancel="${kind}">${esc(app.t("reg.cancel"))}</button></td></tr>`;
    const acts = ([, i]) => `<button type="button" data-reg-edit="${kind}" data-i="${i}">${esc(app.t("entry.edit"))}</button><button type="button" data-reg-copy="${kind}" data-i="${i}">${esc(app.t("reg.copy"))}</button><button type="button" data-reg-del="${kind}" data-i="${i}">${esc(app.t("shape.remove"))}</button>`;
    const tcols = [
      ...cols.map(([k, h]) => ({ key: k, label: h, text: ([r]) => String(r[k] ?? ""), html: k === "column" ? ([r]) => `<b>${esc(r[k])}</b>` : undefined })),
      { key: "", label: "", sort: false, filter: false, cls: "enacts", html: acts },
    ];
    return `<div class="rtools"><button type="button" data-reg-add="${kind}">+ ${esc(app.t("reg.add"))}</button><span class="grow"></span>${rows.length ? `<button type="button" data-reg-csv="${kind}">${esc(app.t("reg.csv"))}</button><button type="button" data-reg-json="${kind}">${esc(app.t("reg.json"))}</button>` : ""}</div>` +
      tableHtml(app, { id: "reg." + kind, cols: tcols, rows, cls: "rtable", per: 25, lead: s.editing === -1 ? editRow(-1) : "", row: (x, cells) => (s.editing === x[1] ? editRow(x[1]) : `<tr>${cells(x)}</tr>`) });
  };
  const write = async (kind, rows) => { const why = await app.actions.saveRegistryRows(kind, rows); if (why) app.actions.error(why); };
  return {
    html(kind) { return table(kind); },
    /** A click in 관리: returns true when it was the editor's. */
    async click(e, rerender) {
      const b = e.target.closest("button");
      if (!b) return false;
      const d = b.dataset;
      const kind = d.regAdd || d.regEdit || d.regCopy || d.regDel || d.regSave || d.regCancel || d.regCsv || d.regJson;
      if (!kind || !st[kind]) return false;
      const s = st[kind], rows = rowsOf(kind);
      if (d.regAdd) { s.editing = -1; s.draft = {}; }
      else if (d.regEdit) { s.editing = Number(d.i); s.draft = { ...rows[Number(d.i)] }; }
      else if (d.regCopy) { s.editing = -1; s.draft = { ...rows[Number(d.i)] }; }
      else if (d.regDel) { await write(kind, rows.filter((_r, i) => i !== Number(d.i))); }
      else if (d.regCancel) { s.editing = null; s.draft = {}; }
      else if (d.regCsv) { app.actions.download(app.actions.registryCsv(kind, rows), "text/csv", kind + ".csv"); return true; }
      else if (d.regJson) { app.actions.download(app.actions.registryJson(kind, rows), "application/json", kind + ".json"); return true; }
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
    /** A cell typed into: kept in the draft, nothing drawn again (Hangul is composed in it); true when it was one. */
    input(e) {
      const cell = e.target.closest && e.target.closest("input[data-reg-cell]");
      if (!cell) return false;
      const row = cell.closest("tr[data-reg-row]"), kind = row && row.closest(".rsec") ? row.closest(".rsec").dataset.kind : "";
      if (kind) st[kind].draft[cell.dataset.regCell] = cell.value;
      return true;
    },
  };
}
