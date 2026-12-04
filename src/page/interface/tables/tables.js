// SPDX-License-Identifier: Apache-2.0
// Tables: everything the page read, queried with SQL (PostgreSQL's), for those who look after the documents.
// - On the left, the tables: the catalog's (documents, folders, parts, blocks, cells, found_tables, styles, keywords,
//   edges, links, xml_elements...) with their row counts and columns, then every table found in the documents (t_1,
//   t_2...), by document. A click writes a query of it and runs it.
// - On the right, the SQL, run with the Run button or Ctrl/Cmd+Enter (the selection when there is one, else all of
//   it); examples to start from; the result, its first 1,000 rows, to copy as tab-separated text or save as CSV.
// A statement the engine refuses, or one with a mistake, is named with its line and column; nothing half-runs.

import { esc } from "../app/index.js";
import { mountData } from "../data/index.js";

const SHOWN = 1000;

/** The examples, each a message key and its SQL. */
export const EXAMPLES = [
  ["tables.ex.largest", "SELECT name, family, folder, round(size / 1024) AS kb\nFROM documents\nORDER BY size DESC\nLIMIT 20;"],
  ["tables.ex.totals", "SELECT d.name, t.sheet, t.range, t.title, t.rows\nFROM found_tables t JOIN documents d USING (doc_id)\nWHERE t.total\nORDER BY d.name, t.table_id;"],
  ["tables.ex.authors", "SELECT coalesce(creator, '(none)') AS author, count(*) AS documents, max(saved) AS last_saved\nFROM documents\nGROUP BY 1\nORDER BY documents DESC;"],
  ["tables.ex.copies", "SELECT a.name AS document, b.name AS near_copy, round(e.weight::numeric, 2) AS alike\nFROM edges e\nJOIN documents a ON a.doc_id = e.a\nJOIN documents b ON b.doc_id = e.b\nWHERE e.kind = 'same';"],
  ["tables.ex.styles", "SELECT name, count(DISTINCT doc_id) AS documents, max(heading) AS heading\nFROM styles\nWHERE kind = 'word-paragraph'\nGROUP BY name\nORDER BY documents DESC, name;"],
  ["tables.ex.bold", "SELECT d.name, c.sheet, c.ref, c.value\nFROM cells c JOIN documents d USING (doc_id)\nWHERE c.bold\nORDER BY d.name, c.sheet_no, c.row, c.col\nLIMIT 200;"],
  ["tables.ex.keywords", "SELECT term, count(*) AS documents, round(avg(weight)::numeric, 3) AS weight\nFROM keywords\nGROUP BY term\nORDER BY documents DESC, weight DESC\nLIMIT 30;"],
  ["tables.ex.xml", "SELECT element, count(*) AS uses, count(DISTINCT doc_id) AS documents\nFROM xml_elements\nGROUP BY element\nORDER BY uses DESC\nLIMIT 30;"],
];

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountTables(app) {
  const host = document.getElementById("tablesview");
  host.innerHTML =
    '<aside class="tlist" id="tlist"></aside>' +
    '<div class="tmain"><div class="tmodes" role="tablist" id="tmodes"><button type="button" role="tab" data-mode="data" aria-selected="true"></button><button type="button" role="tab" data-mode="sql" aria-selected="false"></button></div>' +
    '<div class="tpane" id="tdatapane"></div>' +
    '<div class="tpane" id="tsqlpane" hidden><div class="tbarq"><button type="button" class="primary" id="trun"></button><span class="tkeys">Ctrl ⏎</span><span class="grow"></span><span class="tstatus" id="tstatus" aria-live="polite"></span></div>' +
    '<textarea id="tsql" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>' +
    '<div class="texamples" id="texamples"></div>' +
    '<div class="tresult" id="tresult"></div></div></div>';
  const data = mountData(app, host.querySelector("#tdatapane"));
  let mode = "data";
  const modes = host.querySelector("#tmodes");
  const setMode = (m) => {
    mode = m;
    for (const b of modes.querySelectorAll("button")) b.setAttribute("aria-selected", String(b.dataset.mode === m));
    host.querySelector("#tdatapane").hidden = m !== "data";
    host.querySelector("#tsqlpane").hidden = m !== "sql";
  };
  modes.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-mode]");
    if (b) setMode(b.dataset.mode);
  });
  const list = host.querySelector("#tlist"), sql = host.querySelector("#tsql"), runBtn = host.querySelector("#trun");
  const status = host.querySelector("#tstatus"), result = host.querySelector("#tresult"), examples = host.querySelector("#texamples");
  let last = null, busy = false;

  const renderList = () => {
    const entries = app.actions.catalog ? app.actions.catalog() : [];
    if (!entries.length) { list.innerHTML = `<p class="rempty">${esc(app.t("tables.empty"))}</p>`; return; }
    const count = (e) => (e.count === null ? app.t("tables.lazy") : e.count.toLocaleString(app.lang));
    const item = (e, label) => `<details class="titem"><summary data-table="${esc(e.name)}"><span class="tname">${esc(label || e.name)}</span><span class="n">${esc(count(e))}</span></summary>` +
      `<div class="tcols">${e.columns.map((c) => `<span>${esc(c.name)} <i>${esc(c.type)}</i></span>`).join("")}</div></details>`;
    const system = entries.filter((e) => e.about !== "found");
    const found = entries.filter((e) => e.about === "found");
    let html = `<div class="sechead">${esc(app.t("tables.catalog"))}</div>` + system.map((e) => item(e)).join("");
    if (found.length) {
      html += `<div class="sechead">${esc(app.t("tables.found"))} · ${found.length}</div>`;
      let doc = -1;
      for (const e of found) {
        if (e.doc !== doc) {
          doc = e.doc;
          html += `<div class="tdoc" title="${esc(app.corpus.docs[doc].path)}">${esc(app.corpus.docs[doc].name)}</div>`;
        }
        const t = app.corpus.docs[e.doc].tables[e.table];
        const where = [t.sheet, t.slide ? app.t("reader.slide", { n: t.slide }) : "", t.range, t.title].filter(Boolean).join(" · ");
        html += item(e, e.name + (where ? "  " + where : ""));
      }
    }
    list.innerHTML = html;
  };
  const renderExamples = () => {
    examples.innerHTML = `<span class="tlbl">${esc(app.t("tables.examples"))}</span>` + EXAMPLES.map(([key], i) => `<button type="button" class="chip" data-ex="${i}">${esc(app.t(key))}</button>`).join("");
  };
  const labels = () => {
    modes.querySelector('[data-mode="data"]').textContent = app.t("tables.data");
    modes.querySelector('[data-mode="sql"]').textContent = "SQL";
    runBtn.textContent = app.t("tables.run");
    sql.setAttribute("aria-label", app.t("tables.sql"));
    sql.placeholder = app.t("tables.placeholder");
  };

  /** Where a range starts, as "line L, column C" of the text. */
  const lineCol = (text, at) => {
    const before = text.slice(0, Math.max(0, at));
    const line = before.split("\n").length;
    return app.t("tables.at", { line, col: at - before.lastIndexOf("\n") });
  };

  const renderResult = (out, text, offset) => {
    const sts = out.statements;
    const problems = sts.filter((s) => s.status === "failed" || s.status === "refused");
    let html = "";
    for (const s of problems) {
      const range = s.error && s.error.range ? s.error.range : s.refused[0] && s.refused[0].range ? s.refused[0].range : s.range;
      const where = Array.isArray(range) ? " (" + lineCol(text, offset + range[0]) + ")" : "";
      const why = s.status === "refused" ? s.refused.map((r) => r.construct + (r.why ? ": " + r.why : "")).join("; ") : s.error ? s.error.message : "";
      html += `<div class="problem"><b>${esc(app.t(s.status === "refused" ? "tables.refused" : "tables.failed"))}${esc(where)}</b> ${esc(why)}</div>`;
    }
    const shown = [...sts].reverse().find((s) => s.result);
    last = shown ? shown.result : null;
    if (shown) {
      const r = shown.result;
      html += `<div class="ttools"><span>${esc(app.t("tables.rows", { n: shown.rows.toLocaleString(app.lang) }))}${r.truncated ? " · " + esc(app.t("tables.shown", { n: SHOWN.toLocaleString(app.lang) })) : ""}</span>` +
        `<span class="grow"></span><button type="button" id="tcopy">${esc(app.t("tables.copy"))}</button><button type="button" id="tsave">${esc(app.t("tables.save"))}</button></div>`;
      html += '<div class="tgrid"><table><thead><tr><th class="rn">#</th>' + r.columns.map((c) => `<th title="${esc(c.type)}">${esc(c.name)}<i>${esc(c.type)}</i></th>`).join("") + "</tr></thead><tbody>";
      for (let i = 0; i < r.numRows; i++) {
        html += `<tr><td class="rn">${i + 1}</td>` + r.columns.map((c) => {
          const v = c.values[i];
          const num = typeof v === "number" || typeof v === "bigint";
          return v === null || v === undefined ? '<td class="null">NULL</td>' : `<td${num ? ' class="num"' : ""}>${esc(typeof v === "object" ? JSON.stringify(v) : String(v))}</td>`;
        }).join("") + "</tr>";
      }
      html += "</tbody></table></div>";
    } else if (!problems.length) html += `<p class="rempty">${esc(app.t("tables.done", { n: sts.length }))}</p>`;
    result.innerHTML = html;
  };

  const run = async (whole) => {
    if (busy || !app.actions.sql) return;
    const text = sql.value;
    const sel = !whole && sql.selectionEnd > sql.selectionStart ? [sql.selectionStart, sql.selectionEnd] : [0, text.length];
    const piece = text.slice(sel[0], sel[1]);
    if (!piece.trim()) return;
    busy = true;
    runBtn.disabled = true;
    status.textContent = app.t("tables.running");
    try {
      const out = await app.actions.sql(piece, { limit: SHOWN });
      status.textContent = app.t("tables.took", { ms: out.ms.toLocaleString(app.lang) }) + (out.built && out.built.length ? " · " + app.t("tables.built", { names: out.built.join(", ") }) : "");
      renderResult(out, text, sel[0]);
    } catch (e) {
      status.textContent = "";
      result.innerHTML = `<div class="problem">${esc(String((e && e.message) || e))}</div>`;
    } finally {
      busy = false;
      runBtn.disabled = false;
    }
  };

  const tsv = () => {
    if (!last) return "";
    const cell = (v) => (v === null || v === undefined ? "" : String(typeof v === "object" ? JSON.stringify(v) : v).replace(/[\t\n\r]/g, " "));
    return [last.columns.map((c) => c.name).join("\t"), ...Array.from({ length: last.numRows }, (_v, i) => last.columns.map((c) => cell(c.values[i])).join("\t"))].join("\n");
  };
  const csv = () => {
    const q = (v) => {
      const s = v === null || v === undefined ? "" : String(typeof v === "object" ? JSON.stringify(v) : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return "﻿" + [last.columns.map((c) => q(c.name)).join(","), ...Array.from({ length: last.numRows }, (_v, i) => last.columns.map((c) => q(c.values[i])).join(","))].join("\r\n");
  };
  result.addEventListener("click", async (e) => {
    if (e.target.id === "tcopy") {
      try { await navigator.clipboard.writeText(tsv()); status.textContent = app.t("tables.copied"); } catch (_e) { status.textContent = app.t("tables.noCopy"); }
    } else if (e.target.id === "tsave" && last) {
      const url = URL.createObjectURL(new Blob([csv()], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "fuzzydocs-query.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  });
  runBtn.addEventListener("click", () => run(false));
  sql.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(false); }
    else if (e.key === "Tab" && !e.shiftKey) {
      e.preventDefault();
      sql.setRangeText("  ", sql.selectionStart, sql.selectionEnd, "end");
    }
  });
  examples.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-ex]");
    if (!b) return;
    sql.value = EXAMPLES[Number(b.dataset.ex)][1];
    run(true);
  });
  list.addEventListener("click", (e) => {
    const s = e.target.closest("summary[data-table]");
    if (!s || e.detail === 0) return;
    if (mode === "data") data.open(s.dataset.table);
    else queryTable(s.dataset.table);
  });
  /** Writes a query of a table and runs it. */
  const queryTable = (name) => {
    sql.value = `SELECT *\nFROM ${name}\nLIMIT 100;`;
    run(true);
  };
  /** Opens a table in the grid. */
  app.actions.queryTable = (name) => {
    app.setView("tables");
    setMode("data");
    return data.open(name);
  };
  /** Takes a statement to the SQL view and runs it. */
  app.actions.openSql = (text) => {
    app.setView("tables");
    setMode("sql");
    sql.value = text;
    return run(true);
  };
  app.on("corpus", () => { renderList(); result.innerHTML = ""; status.textContent = ""; if (!sql.value) sql.value = EXAMPLES[0][1]; });
  /* the grid shows a table from the first time Tables is opened: the first table found, else the documents */
  app.on("view", (v) => {
    if (v !== "tables" || data.state() || !app.corpus) return;
    const first = (app.actions.catalog ? app.actions.catalog() : []).find((e) => e.about === "found");
    data.open(first ? first.name : "documents");
  });
  app.on("edges", renderList);
  app.on("lang", () => { labels(); renderList(); renderExamples(); });
  labels();
  renderList();
  renderExamples();
  return { run: (text) => { sql.value = text; setMode("sql"); return run(true); }, data, setMode };
}
