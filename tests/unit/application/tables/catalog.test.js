// SPDX-License-Identifier: Apache-2.0
// The sample folder as tables, queried with the vendored engine: every catalog table's rows, the found tables as
// tables of their own, the lazy tables made when named, and every example query of the Tables view.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Corpus } from "../../../../src/page/application/indexing/index.js";
import { catalogOf, cellNumber, gridSql, lazyNamed, mentionsOf } from "../../../../src/page/application/tables/index.js";
import { xmlElementRows } from "../../../../src/page/infrastructure/ooxml/index.js";
import { sqlRelation, sqlSession } from "../../../../src/page/infrastructure/sql/index.js";
import { readOne } from "../../../../src/page/infrastructure/workers/index.js";
import { EXAMPLES } from "../../../../src/page/interface/tables/index.js";
import { loadSqlFrontend } from "../../../../vendor/paris-parquet/src/node/index.mjs";
import { sampleFiles } from "../../../support/fixtures.js";

const files = sampleFiles();
async function setup() {
  const c = new Corpus();
  for (const f of files) {
    const got = await readOne({ ...f, file: new Blob([f.bytes]) });
    if (got) c.add(got.doc, got.terms);
  }
  await c.build();
  const entries = catalogOf(c, { xmlElements: (doc, id) => xmlElementRows(files.find((f) => f.path === doc.path).bytes, id) });
  const session = sqlSession(loadSqlFrontend, Object.fromEntries(entries.filter((e) => !e.lazy).map((e) => [e.name, sqlRelation(e.columns, e.rows)])));
  const run = async (text) => {
    for (const name of lazyNamed(text, entries)) {
      const e = entries.find((x) => x.name === name);
      if (!e.made) { session.add(name, sqlRelation(e.columns, await e.build())); e.made = true; }
    }
    return session.run(text);
  };
  return { c, entries, run };
}
const ready = setup();
const rowsOf = (st) => Array.from({ length: st.result.numRows }, (_v, i) => st.result.columns.map((col) => col.values[i]));
const one = async (run, text) => {
  const st = (await run(text)).statements.at(-1);
  assert.equal(st.status, "done", text + ": " + JSON.stringify(st.error || st.refused));
  return rowsOf(st);
};

test("the catalog names its tables, the large ones made only when used", async () => {
  const { entries } = await ready;
  const system = entries.filter((e) => e.about !== "found").map((e) => e.name + (e.lazy ? "*" : ""));
  assert.deepEqual(system, ["documents", "folders", "parts", "blocks", "lines*", "cells*", "found_tables", "table_columns", "table_cells*", "styles", "keywords*", "edges", "links", "xml_elements*"]);
  /* 6 in the sheet with tables here and there, 2 in 예산_집계, 3 Word, 2 slide, a Markdown, a CSV and a TSV table */
  assert.equal(entries.filter((e) => e.about === "found").length, 16);
  assert.deepEqual(lazyNamed("select * from Cells c join xml_elements x on true", entries), ["cells", "xml_elements"]);
});

test("documents, folders and the found tables answer as the folder is", async () => {
  const { run } = await ready;
  assert.deepEqual(await one(run, "SELECT count(*), count(*) FILTER (WHERE unreadable) FROM documents"), [[14, 3]]);
  assert.deepEqual(await one(run, "SELECT path, documents FROM folders WHERE depth = 2"), [["재무/보고서", 1]]);
  assert.deepEqual(await one(run, "SELECT t.sheet, t.range, t.title FROM found_tables t JOIN documents d USING (doc_id) WHERE d.name = '분기 매출 시트.xlsx' AND t.total"), [["요약", "A3:C6", "2026 분기 매출 요약"]]);
  const id = (await one(run, "SELECT relation FROM found_tables WHERE title = '업무목록'"))[0][0];
  assert.deepEqual(await one(run, `SELECT "업무", "마감일" FROM ${id} ORDER BY "ID"`), [["예산 점검", "2026-03-31"], ["매출 보고", "2026-06-30"]]);
  const summary = (await one(run, "SELECT relation FROM found_tables WHERE title = '2026 분기 매출 요약'"))[0][0];
  assert.deepEqual(await one(run, `SELECT sum("1분기") FROM ${summary} WHERE "부서" <> '합계'`), [[860]]);
});

test("cells, styles, keywords and the XML elements, made when a statement names them", async () => {
  const { run } = await ready;
  assert.deepEqual(await one(run, "SELECT ref, value, num, bold FROM cells WHERE sheet = '요약' AND row = 6 AND col <= 3 ORDER BY col"), [["A6", "합계", null, false], ["B6", "860", 860, false], ["C6", "920", 920, false]]);
  assert.deepEqual(await one(run, "SELECT name, heading FROM styles WHERE kind = 'word-paragraph' AND heading IS NOT NULL AND doc_id = (SELECT doc_id FROM documents WHERE name = '2026 예산 계획.docx') ORDER BY heading"), [["heading 1", 1], ["heading 2", 2]]);
  assert.deepEqual(await one(run, "SELECT term FROM keywords k JOIN documents d USING (doc_id) WHERE d.name = 'interview-notes.txt' ORDER BY weight DESC, term LIMIT 1"), [["interview"]]);
  const xml = await one(run, "SELECT element, text FROM xml_elements x JOIN documents d USING (doc_id) WHERE d.name = '2026 예산 계획.docx' AND part = 'docProps/core.xml' AND element = 'dc:title'");
  assert.deepEqual(xml, [["dc:title", "2026년 예산 계획"]]);
});

test("every example query of the Tables view runs", async () => {
  const { run } = await ready;
  for (const [key, text] of EXAMPLES) {
    const st = (await run(text)).statements.at(-1);
    assert.equal(st.status, "done", key + ": " + JSON.stringify(st.error || st.refused));
    assert.ok(st.result.numRows > 0, key + " returns rows");
  }
});

test("a cell's text read as a number", () => {
  assert.deepEqual(["1,200", "(3.5%)", "-0.5", "1e3", "abc", ""].map(cellNumber), [1200, -0.035, -0.5, 1000, null, null]);
});

test("a mentioned_at column: each 부서 of a sheet's table, where the documents mention it, rows not multiplied", async () => {
  const { run } = await ready;
  const base = (await one(run, "SELECT relation FROM found_tables WHERE sheet = '부서별 예산'"))[0][0];
  const sql = gridSql({ base, adds: [{ kind: "mentions", key: "부서", scope: { kind: "all" } }], filters: [], order: null });
  const rows = await one(run, sql);
  assert.equal(rows.length, 3, "one row a 부서, as the table has");
  const sales = rows.find((r) => r[0] === "영업부");
  const where = mentionsOf(sales[sales.length - 1]);
  assert.ok(where.some((m) => m.name === "2026 예산 계획.docx"), JSON.stringify(where));
  assert.ok(where.some((m) => m.name === "3분기 실적 보고.pptx"));
  const line = (await one(run, `SELECT l.text FROM lines l JOIN documents d USING (doc_id) WHERE d.name = '2026 예산 계획.docx' AND l.line_no = ${where.find((m) => m.name === "2026 예산 계획.docx").line}`))[0][0];
  assert.ok(line.includes("영업부"), line);
  /* scoped to one folder, the hiring folder mentions none */
  const none = await one(run, gridSql({ base, adds: [{ kind: "mentions", key: "부서", scope: { kind: "folder", path: "채용" } }], filters: [], order: null }));
  assert.ok(none.every((r) => r[r.length - 1] === null));
});

test("a column joined from another table, loosely, with a filter and an order", async () => {
  const { run } = await ready;
  const summary = (await one(run, "SELECT relation FROM found_tables WHERE title = '2026 분기 매출 요약'"))[0][0];
  const budget = (await one(run, "SELECT relation FROM found_tables WHERE sheet = '부서별 예산'"))[0][0];
  const sql = gridSql({ base: summary, adds: [{ kind: "table", key: "부서", table: budget, tableKey: "부서", bring: ["합계"], loose: true }], filters: [{ col: "부서", op: "=", value: "개발부" }], order: { col: "1분기", dir: "desc" } });
  assert.deepEqual(await one(run, sql), [["개발부", 560, 600, "1740"]]);
});

test("mentions read back from their text", () => {
  assert.deepEqual(mentionsOf("a.docx:3, b c.md:12"), [{ name: "a.docx", line: 3 }, { name: "b c.md", line: 12 }]);
  assert.deepEqual(mentionsOf(null), []);
});

