// SPDX-License-Identifier: Apache-2.0
// The test dictionary's formulas run on the test drive (#48): names found through the dictionary, a formula
// written in words said to be so, and Ossie's metrics marked checked where a formula ran.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { formulaRuns } from "../../../../src/page/application/glossary/index.js";
import { parseGlossary } from "../../../../src/page/domain/glossary/index.js";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";
import { sampleFiles } from "../../../support/fixtures.js";

const docs = (await Promise.all(sampleFiles().map((f) => extractFile(f)))).filter(Boolean);
const g = parseGlossary(readFileSync(path.join(import.meta.dirname, "../../../../fixtures/insurer/glossary.test.json"), "utf8"));
const term = (name) => g.terms.find((t) => t.name === name);

test("a formula runs on every table with its columns; one in words is said to be so; one with no table names the nearest", () => {
  const rate = formulaRuns(term("출재율"), docs, g.terms);
  assert.deepEqual(rate.names, ["정산", "출재"]);
  assert.equal(rate.runs.length, 1);
  assert.equal(docs[rate.runs[0].doc].path, "재보험/3분기 출재 실적 보고.pptx");
  assert.deepEqual(rate.runs[0].result.values.map((v) => Math.round(v * 10) / 10), [95.9, 98]);
  const words = formulaRuns(term("출재"), docs, g.terms);
  assert.equal(words.problem.code, "formula.err.words");
  assert.equal(words.runs.length, 0);
  /* 수입보험료 is 단가 × 수량: found on the premium sheet's third table */
  const premium = formulaRuns(term("수입보험료"), docs, g.terms);
  assert.deepEqual(premium.runs[0].result.values, [5000, 7500]);
  const none = formulaRuns({ formula: "정산 / 지급보험금" }, docs, g.terms);
  assert.equal(none.runs.length, 0);
  assert.deepEqual(none.nearest.missing, ["지급보험금"]);
});
