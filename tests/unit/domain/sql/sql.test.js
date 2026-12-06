// SPDX-License-Identifier: Apache-2.0
// SQL files: statements cut where they end (not inside quotes, comments or dollar bodies; at T-SQL's GO), comments
// kept as text, the dialect guessed from its marks; and metchurial-js's reading made small: what is read and written,
// columns through aliases and CTEs, joins, aggregates and lineage.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { guessDialect, splitScript, sqlBlocks, summarizeSql } from "../../../../src/page/domain/sql/index.js";

test("statements cut where they end; comments kept as text; the dialect guessed by its marks", () => {
  const t = "-- 월별 매출\n/* 작성: 재무팀 */\nSELECT 'a;b' AS x, \"c;d\" FROM t; -- 끝\nCREATE FUNCTION f() RETURNS int AS $$ BEGIN RETURN 1; END; $$ LANGUAGE plpgsql;\nSELECT [x;y] FROM [dbo].[t]\nGO\nSELECT 2";
  const { statements, comments } = splitScript(t);
  assert.deepEqual(statements.map((s) => [s.line, s.text.slice(0, 20)]), [[3, `SELECT 'a;b' AS x, "`], [4, "CREATE FUNCTION f() "], [5, "SELECT [x;y] FROM [d"], [7, "SELECT 2"]]);
  assert.deepEqual(comments.map((c) => c.text), ["월별 매출", "작성: 재무팀", "끝"]);
  assert.equal(guessDialect(t).dialect, "tsql");
  assert.deepEqual(guessDialect("select * from t fetch first 5 rows only with ur"), { dialect: "db2", marks: ["WITH UR", "FETCH FIRST"] });
  /* what exporters write: SSMS's sp_addextendedproperty and N'' strings, db2look's CONNECT TO */
  assert.equal(guessDialect("CREATE TABLE gl.account (account_code CHAR(4), account_name NVARCHAR(120));\nEXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Account Number';").dialect, "tsql");
  assert.equal(guessDialect("CONNECT TO KMCLM01;\nCREATE SCHEMA CLM;\nCONNECT RESET;").dialect, "db2");
  assert.equal(guessDialect("select `a b` from t").dialect, "spark");
  assert.equal(guessDialect("select a::int from t where b ilike 'x%'").dialect, "postgres");
  assert.equal(guessDialect("select 1").dialect, "");
  assert.deepEqual(sqlBlocks(t).blocks.slice(0, 3).map((b) => b.type), ["paragraph", "paragraph", "code"]);
});

test("metchurial-js's reading made small: reads and writes, columns through aliases and CTEs, joins, aggregates, lineage", () => {
  const ctx = {};
  ctx.globalThis = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../../../../vendor/metchurial-js/metchurial.js", import.meta.url), "utf8"), ctx);
  const sql = `WITH s AS (SELECT o.cust_id, SUM(o.amount) AS revenue FROM sales.orders o JOIN sales.customers c ON c.cust_id = o.cust_id WHERE o.order_dt >= '2025-01-01' GROUP BY o.cust_id)
SELECT c.cust_name, s.revenue FROM s JOIN sales.customers c ON c.cust_id = s.cust_id;
INSERT INTO mart.monthly (cust, total) SELECT s.cust_id, s.revenue FROM s;
UPDATE sales.orders SET amount = 0 WHERE cust_id = 3`;
  /* plain copies: objects made in the bundle's own context do not compare equal to this one's */
  const r = JSON.parse(JSON.stringify(summarizeSql(ctx.Metchurial, sql, "spark")));
  assert.equal(r.dialect, "spark");
  assert.equal(r.errors, 0);
  assert.deepEqual(r.reads.map((t) => t.full).sort(), ["sales.customers", "sales.orders"]);
  assert.deepEqual(r.writes.sort(), ["mart.monthly", "sales.orders"]);
  assert.deepEqual(r.ctes, ["s"]);
  assert.ok(r.columns.some((c) => c.table === "sales.orders" && c.column === "amount"));
  assert.ok(r.columns.some((c) => c.table === "sales.customers" && c.column === "cust_name"));
  assert.deepEqual(r.joins[0].on, [["sales.customers.cust_id", "sales.orders.cust_id"]]);
  assert.deepEqual(r.aggregates, [{ fn: "SUM", over: "sales.orders.amount", as: "revenue" }]);
  /* revenue, through the CTE, comes from orders.amount; the INSERT's listed columns name its output */
  assert.deepEqual(r.lineage[0].columns.find((c) => c.name === "revenue").from, ["sales.orders.amount"]);
  assert.deepEqual(r.lineage[1], { statement: 1, target: "mart.monthly", columns: [{ name: "cust", from: ["sales.orders.cust_id"] }, { name: "total", from: ["sales.orders.amount"] }] });
  /* no guess: the dialect with fewest errors */
  assert.equal(summarizeSql(ctx.Metchurial, "SELECT a FROM t FETCH FIRST 5 ROWS ONLY WITH UR").errors, 0);
});

test("SQL as tokens for colouring: keywords, strings, quoted names, numbers, functions, comments; every character kept", async () => {
  const { sqlTokens } = await import("../../../../src/page/domain/sql/index.js");
  const text = "-- 고객별 매출\nSELECT c.\"이름\", SUM(o.amount) AS total FROM sales.orders o WHERE o.status = 'paid' AND o.qty > 10";
  const toks = sqlTokens(text);
  assert.equal(toks.map((t) => t.text).join(""), text, "nothing lost");
  const of = (kind) => toks.filter((t) => t.kind === kind).map((t) => t.text);
  assert.deepEqual(of("comment"), ["-- 고객별 매출"]);
  assert.deepEqual(of("keyword"), ["SELECT", "AS", "FROM", "WHERE", "AND"]);
  assert.deepEqual(of("function"), ["SUM"]);
  assert.deepEqual(of("string"), ["'paid'"]);
  assert.deepEqual(of("name"), ['"이름"']);
  assert.deepEqual(of("number"), ["10"]);
});
