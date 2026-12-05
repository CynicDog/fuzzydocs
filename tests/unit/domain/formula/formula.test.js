// SPDX-License-Identifier: Apache-2.0
// A term's 계산식 read and run (#48): arithmetic with × and ÷, comparisons, IF, aggregates and Σ; a value per row or
// one for the table; errors that name the place and the cause.
import assert from "node:assert/strict";
import { test } from "node:test";
import { FormulaError, formulaColumns, parseFormula, runFormula } from "../../../../src/page/domain/formula/index.js";

const table = { columns: [{ name: "부서" }, { name: "예산" }, { name: "집행" }, { name: "예산(백만원)" }], rows: [["영업부", "1,200", "1,150", "12"], ["개발부", "600", "588", "6"], ["인사부", "", "10", "-"]] };
const run = (f) => runFormula(parseFormula(f), table, (n) => table.columns.findIndex((c) => c.name === n));
const fails = (f, code, at) => {
  try { run(f); } catch (e) { assert.ok(e instanceof FormulaError, String(e)); assert.equal(e.code, code, f); if (at !== undefined) assert.equal(e.at, at, f); return e; }
  assert.fail("no error for " + f);
};

test("a value per row: × ÷ and precedence, thousands separators, blanks kept blank, division by zero blank", () => {
  assert.deepEqual(run("집행 ÷ 예산 × 100").values.map((v) => v && Math.round(v * 10) / 10), [95.8, 98, null]);
  assert.deepEqual(run("예산 + 집행 * 2").values, [3500, 1776, null]);
  assert.deepEqual(run("-(예산 - 집행)").values, [-50, -12, null]);
  assert.deepEqual(run("[예산(백만원)] / 0").values, [null, null, null]);
  assert.equal(run("집행 ÷ 예산").blank, 1);
  assert.deepEqual(run("IF(예산 >= 1,000, 'big', 'small')").values, ["big", "small", null]);
  /* NOT is below comparisons, as in SQL; false AND blank is false */
  assert.deepEqual(run("집행 > 500 AND NOT 예산 = 600").values, [true, false, false]);
  assert.deepEqual(run("50%").values, [0.5, 0.5, 0.5]);
});

test("one value for the table: SUM, AVG, COUNT, MIN, MAX, Σ, and arithmetic between them", () => {
  assert.deepEqual(run("SUM(집행)"), { kind: "value", value: 1748 });
  assert.equal(run("Σ 집행").value, 1748);
  assert.equal(run("COUNT(예산)").value, 2);
  assert.equal(run("AVG(예산)").value, 900);
  assert.equal(run("MAX(집행 - 예산)").value, -12);
  assert.ok(Math.abs(run("SUM(집행) / SUM(예산) * 100").value - (1748 / 1800) * 100) < 1e-9);
});

test("the names a formula reads, once each, bracketed names whole", () => {
  assert.deepEqual(formulaColumns(parseFormula("SUM([예산(백만원)]) + 예산 - 예산")), ["예산(백만원)", "예산"]);
});

test("errors name the place and the cause", () => {
  fails("부서별 배정액 합계", "formula.err.words", 4);
  fails("집행 ÷", "formula.err.end", 4);
  fails("(집행 + 1", "formula.err.end", 7);
  fails("ROUND(집행)", "formula.err.function", 0);
  fails("IF(집행, 1)", "formula.err.args", 0);
  fails("[예산", "formula.err.bracket", 0);
  fails("집행 # 2", "formula.err.char", 3);
  fails("없는열 + 1", "formula.err.noColumn");
  const e = fails("SUM(부서)", "formula.err.text", 4);
  assert.deepEqual(e.params, { name: "부서", row: 1, value: "영업부" });
  fails("SUM(집행) / 예산", "formula.err.outside", 10);
  fails("SUM(SUM(집행))", "formula.err.nested", 0);
});
