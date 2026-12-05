// SPDX-License-Identifier: Apache-2.0
// The sample dictionary's formulas run on the sample folder (#48): names found through the dictionary, a formula
// written in words said to be so, and Ossie's metrics marked checked where a formula ran.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { formulaRuns, ossieModel } from "../../../../src/page/application/glossary/index.js";
import { parseGlossary } from "../../../../src/page/domain/glossary/index.js";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";
import { sampleFiles } from "../../../support/fixtures.js";

const docs = (await Promise.all(sampleFiles().map((f) => extractFile(f)))).filter(Boolean);
const g = parseGlossary(readFileSync(path.join(import.meta.dirname, "../../../../fixtures/glossary.sample.json"), "utf8"));
const term = (name) => g.terms.find((t) => t.name === name);

test("a formula runs on every table with its columns; one in words is said to be so; one with no table names the nearest", () => {
  const rate = formulaRuns(term("집행률"), docs, g.terms);
  assert.deepEqual(rate.names, ["집행", "예산"]);
  assert.equal(rate.runs.length, 1);
  assert.equal(docs[rate.runs[0].doc].path, "재무/3분기 실적 보고.pptx");
  assert.deepEqual(rate.runs[0].result.values.map((v) => Math.round(v * 10) / 10), [95.9, 98]);
  const words = formulaRuns(term("예산"), docs, g.terms);
  assert.equal(words.problem.code, "formula.err.words");
  assert.equal(words.runs.length, 0);
  /* 매출 is 단가 × 수량: found on the sales sheet's third table */
  const sales = formulaRuns(term("매출"), docs, g.terms);
  assert.deepEqual(sales.runs[0].result.values, [5000, 7500]);
  const none = formulaRuns({ formula: "집행 / 매출원가" }, docs, g.terms);
  assert.equal(none.runs.length, 0);
  assert.deepEqual(none.nearest.missing, ["매출원가"]);
});

test("Ossie's metrics say whether the page ran them, and where", () => {
  const m = ossieModel(docs, g.terms, "sample").semantic_model[0];
  const ext = (name) => JSON.parse(m.metrics.find((x) => x.name === name).custom_extensions[0].data);
  assert.deepEqual(ext("집행률"), { checked: true, ran_on: ["재무/3분기 실적 보고.pptx"] });
  assert.deepEqual(ext("예산"), { checked: false, ran_on: [] });
  assert.match(m.metrics.find((x) => x.name === "집행률").ai_context.instructions, /checked/);
});
