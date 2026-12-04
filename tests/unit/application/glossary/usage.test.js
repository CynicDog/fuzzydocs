// SPDX-License-Identifier: Apache-2.0
// The sample dictionary over the sample folder: which columns each term names, how their kinds agree with its type,
// where it is mentioned, and which column names it does not know.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { columnIndex, nearColumnsOf, nearestTerm, unknownColumns, usageOf } from "../../../../src/page/application/glossary/index.js";
import { parseGlossary } from "../../../../src/page/domain/glossary/index.js";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";
import { sampleFiles } from "../../../support/fixtures.js";

const docs = (await Promise.all(sampleFiles().map((f) => extractFile(f)))).filter(Boolean);
const g = parseGlossary(readFileSync(path.join(import.meta.dirname, "../../../../fixtures/glossary.sample.json"), "utf8"));
const index = columnIndex(docs);
const term = (n) => g.terms.find((t) => t.name === n);

test("the sample dictionary: 18 terms in 6 categories", () => {
  assert.equal(g.terms.length, 18);
  assert.equal(g.categories, 6);
});

test("부서: a column in five tables of five files, every one text as declared; mentioned in text too", () => {
  const u = usageOf(term("부서"), { docs }, index);
  assert.equal(u.columns.length, 5);
  assert.equal(new Set(u.columns.map((c) => docs[c.doc].name)).size, 5);
  assert.equal(u.agree, 5);
  assert.ok(u.mentions.length >= 4);
  assert.equal(u.byFolder[0][0], "재무");
});

test("예산: found by its own name and by its synonyms, each column by the name it is written with", () => {
  const u = usageOf(term("예산"), { docs }, index);
  assert.deepEqual([...new Set(u.columns.map((c) => c.by))].sort(), ["Budget", "예산", "예산(백만원)"]);
  assert.deepEqual(u.byName.find((b) => b.name === "예산(백만원)").columns, 2);
});

test("Budget in the hiring deck holds text where a number is declared: it disagrees", () => {
  const u = usageOf(term("예산"), { docs }, index);
  const budget = u.columns.find((c) => c.header === "Budget");
  assert.equal(budget.kind, "text");
  assert.equal(budget.agrees, false);
});

test("the column names no term names, the most used first", () => {
  const unknown = unknownColumns(g.terms, index).map((u) => u.header);
  assert.ok(unknown.includes("항목") && unknown.includes("1분기"), unknown.join(", "));
  assert.ok(!unknown.includes("부서") && !unknown.includes("마감일"));
});

test("near names: a column a few edits from a term's name is found apart, and an unknown name is pointed at its term", () => {
  const extra = [...docs, { path: "x/typo.csv", name: "typo.csv", family: "data", text: "", tables: [{ columns: [{ name: "마감 일자", type: "date" }, { name: "Departmant", type: "text" }], rows: [["2026-03-01", "영업"]] }] }];
  const ix = columnIndex(extra);
  const near = nearColumnsOf(term("부서"), ix);
  assert.ok(near.some((c) => c.header === "Departmant" && c.by === "Department" && c.distance === 1), JSON.stringify(near.map((c) => [c.header, c.by, c.distance])));
  assert.equal(nearestTerm("Departmant", g.terms).term.name, "부서");
  assert.equal(nearestTerm("완전히다른이름", g.terms), null);
});
