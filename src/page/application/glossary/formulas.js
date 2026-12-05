// SPDX-License-Identifier: Apache-2.0
// A term's 계산식 run over the folder's tables (domain/formula). Each name in the formula stands for a column: a name
// the dictionary knows stands for every name of its term (집행 for 집행, 집행액, 집행 금액), any other name for itself.
// The formula runs on every table that has a column for each of its names. Where none has them all, the table that
// has the most is named with the names it lacks; a formula written as words, not as an expression, is said to be so.

import { FormulaError, formulaColumns, parseFormula, runFormula } from "../../domain/formula/index.js";
import { normalName, termNames } from "../../domain/glossary/index.js";

/**
 * @typedef {{ code: string, params: Record<string, any>, at: number }} FormulaProblem
 * @typedef {{ doc: number, table: number, columns: string[], result?: ReturnType<typeof runFormula>, problem?: FormulaProblem }} FormulaRun
 */

const problemOf = (e) => (e instanceof FormulaError ? { code: e.code, params: e.params, at: e.at } : { code: "formula.err.other", params: { why: String((e && e.message) || e) }, at: -1 });

/**
 * @param {{ formula: string }} term
 * @param {{ path: string, tables?: { columns: { name: string }[], rows: any[][], sql?: boolean }[] }[]} docs
 * @param {import("../../domain/glossary/glossary.js").Term[]} terms the dictionary, for the names a formula's names stand for
 * @returns {{ problem?: FormulaProblem, names: string[], runs: FormulaRun[], nearest?: { doc: number, table: number, missing: string[] } }}
 */
export function formulaRuns(term, docs, terms) {
  let tree;
  try { tree = parseFormula(term.formula); } catch (e) { return { problem: problemOf(e), names: [], runs: [] }; }
  const names = formulaColumns(tree);
  const byName = new Map();
  for (const t of terms || []) for (const n of termNames(t)) if (!byName.has(normalName(n))) byName.set(normalName(n), t);
  /* each name of the formula, as the names of columns it may be */
  const wants = new Map(names.map((n) => { const t = byName.get(normalName(n)); return [n, new Set(t ? termNames(t).map(normalName) : [normalName(n)])]; }));
  const runs = [];
  let nearest = null;
  docs.forEach((d, i) => {
    (d.tables || []).forEach((t, k) => {
      if (t.sql || !t.rows || !t.rows.length) return;
      const at = new Map();
      for (const [n, set] of wants) { const j = t.columns.findIndex((c) => set.has(normalName(c.name))); if (j >= 0) at.set(n, j); }
      if (at.size < names.length) {
        if (at.size && (!nearest || at.size > nearest.found)) nearest = { doc: i, table: k, found: at.size, missing: names.filter((n) => !at.has(n)) };
        return;
      }
      const run = { doc: i, table: k, columns: names.map((n) => t.columns[at.get(n)].name) };
      try { run.result = runFormula(tree, t, (n) => (at.has(n) ? at.get(n) : -1)); } catch (e) { run.problem = problemOf(e); }
      runs.push(run);
    });
  });
  return { names, runs, ...(nearest && !runs.length ? { nearest: { doc: nearest.doc, table: nearest.table, missing: nearest.missing } } : {}) };
}
