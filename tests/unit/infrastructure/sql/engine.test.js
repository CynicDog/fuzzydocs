// SPDX-License-Identifier: Apache-2.0
// The vendored engine over the page's tables: a query, a join, a CTE with a window function, a temporary table kept
// from one run to the next, a table added later, dates, and a statement refused by name.

import assert from "node:assert/strict";
import { test } from "node:test";
import { sqlRelation, sqlSession } from "../../../../src/page/infrastructure/sql/index.js";
import { loadSqlFrontend } from "../../../../vendor/paris-parquet/src/node/index.mjs";

const docs = sqlRelation([{ name: "doc_id", type: "int" }, { name: "name", type: "text" }, { name: "family", type: "text" }, { name: "modified", type: "date" }], [
  [1, "plan.docx", "word", "2026-03-09"], [2, "sum.xlsx", "excel", "2026-03-20"], [3, "deck.pptx", "powerpoint", null],
]);
const tables = sqlRelation([{ name: "doc_id", type: "int" }, { name: "rows", type: "int" }, { name: "total", type: "bool" }], [[2, 3, true], [2, 2, false], [1, 4, false]]);
const session = () => sqlSession(loadSqlFrontend, { documents: docs, found_tables: tables });
const last = (run) => run.statements.at(-1);
const rowsOf = (st) => Array.from({ length: st.result.numRows }, (_v, i) => st.result.columns.map((c) => c.values[i]));

test("a query, a join with grouping, and dates as dates", async () => {
  const s = session();
  assert.deepEqual(rowsOf(last(await s.run("SELECT count(*) AS n FROM documents"))), [[3]]);
  const joined = last(await s.run("SELECT d.name, sum(t.rows) AS rows FROM documents d JOIN found_tables t USING (doc_id) GROUP BY d.name ORDER BY rows DESC"));
  assert.equal(joined.status, "done");
  assert.deepEqual(rowsOf(joined), [["sum.xlsx", 5], ["plan.docx", 4]]);
  assert.deepEqual(rowsOf(last(await s.run("SELECT name FROM documents WHERE modified > DATE '2026-03-10'"))), [["sum.xlsx"]]);
});

test("a CTE with a window function; a temporary table kept for the next run; a table added later", async () => {
  const s = session();
  const w = last(await s.run("WITH r AS (SELECT name, rank() OVER (ORDER BY modified DESC NULLS LAST) AS k FROM documents) SELECT name FROM r WHERE k = 1"));
  assert.deepEqual(rowsOf(w), [["sum.xlsx"]]);
  await s.run("CREATE TEMP TABLE big AS SELECT doc_id FROM found_tables WHERE rows > 2");
  assert.deepEqual(rowsOf(last(await s.run("SELECT count(*) FROM big"))), [[2]]);
  s.add("keywords", sqlRelation([{ name: "doc_id", type: "int" }, { name: "term", type: "text" }], [[1, "예산"], [2, "예산"]]));
  assert.deepEqual(rowsOf(last(await s.run("SELECT term, count(*) FROM keywords GROUP BY term"))), [["예산", 2]]);
});

test("a statement with a mistake fails with where it is; several statements run in order", async () => {
  const s = session();
  const bad = last(await s.run("SELECT nme FROM documents"));
  assert.equal(bad.status, "failed");
  assert.match(bad.error.message, /nme/);
  const run = await s.run("SELECT 1; SELECT 2 AS two");
  assert.deepEqual(run.statements.map((st) => st.status), ["done", "done"]);
  assert.deepEqual(rowsOf(last(run)), [[2]]);
});
