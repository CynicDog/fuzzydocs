// SPDX-License-Identifier: Apache-2.0
// The test dictionary over the test drive: which columns each term names, how their kinds agree with its type,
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
const g = parseGlossary(readFileSync(path.join(import.meta.dirname, "../../../../fixtures/insurer/glossary.test.json"), "utf8"));
const index = columnIndex(docs);
const term = (n) => g.terms.find((t) => t.name === n);

test("the test dictionary: 18 terms in 6 categories", () => {
  assert.equal(g.terms.length, 18);
  assert.equal(g.categories, 6);
});

test("보종: a column in five tables of five files, every one text as declared; mentioned in text too", () => {
  const u = usageOf(term("보종"), { docs }, index);
  assert.equal(u.columns.length, 5);
  assert.equal(new Set(u.columns.map((c) => docs[c.doc].name)).size, 5);
  assert.equal(u.agree, 5);
  assert.ok(u.mentions.length >= 4);
  assert.equal(u.byFolder[0][0], "재보험");
});

test("출재: found by its own name and by its synonyms, each column by the name it is written with", () => {
  const u = usageOf(term("출재"), { docs }, index);
  assert.deepEqual([...new Set(u.columns.map((c) => c.by))].sort(), ["Ceded Premium", "출재", "출재(백만원)"]);
  assert.deepEqual(u.byName.find((b) => b.name === "출재(백만원)").columns, 2);
});

test("Ceded Premium in the broker's placement holds text where a number is declared: it disagrees", () => {
  const u = usageOf(term("출재"), { docs }, index);
  const ceded = u.columns.find((c) => c.header === "Ceded Premium");
  assert.equal(ceded.kind, "text");
  assert.equal(ceded.agrees, false);
});

test("the column names no term names, the most used first", () => {
  const unknown = unknownColumns(g.terms, index).map((u) => u.header);
  assert.ok(unknown.includes("항목") && unknown.includes("1분기"), unknown.join(", "));
  assert.ok(!unknown.includes("보종") && !unknown.includes("마감일"));
});

test("near names: a column a few edits from a term's name is found apart, and an unknown name is pointed at its term", () => {
  const extra = [...docs, { path: "x/typo.csv", name: "typo.csv", family: "data", text: "", tables: [{ columns: [{ name: "마감 일자", type: "date" }, { name: "Line of Busines", type: "text" }], rows: [["2026-03-01", "화재"]] }] }];
  const ix = columnIndex(extra);
  const near = nearColumnsOf(term("보종"), ix);
  assert.ok(near.some((c) => c.header === "Line of Busines" && c.by === "Line of Business" && c.distance === 1), JSON.stringify(near.map((c) => [c.header, c.by, c.distance])));
  assert.equal(nearestTerm("Line of Busines", g.terms).term.name, "보종");
  assert.equal(nearestTerm("완전히다른이름", g.terms), null);
});
