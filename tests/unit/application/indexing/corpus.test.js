// SPDX-License-Identifier: Apache-2.0
// The test drive read, indexed and related, as the page does it: keywords, edges and searches.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Corpus, queryWords } from "../../../../src/page/application/indexing/index.js";
import { lsaQuery } from "../../../../src/page/domain/relevance/index.js";
import { readOne } from "../../../../src/page/infrastructure/workers/index.js";
import { sampleFiles } from "../../../support/fixtures.js";

async function sampleCorpus() {
  const c = new Corpus();
  for (const f of sampleFiles()) {
    const got = await readOne({ ...f, file: new Blob([f.bytes]) });
    if (got) c.add(got.doc, got.terms);
  }
  await c.build();
  return c;
}
const corpus = sampleCorpus();
const named = (c, i) => c.docs[i].name;

test("14 documents are listed (the owner file is not), three of them unreadable, in path order", async () => {
  const c = await corpus;
  assert.equal(c.docs.length, 14);
  assert.deepEqual(c.docs.filter((d) => d.unreadable).map((d) => d.unreadable.why), ["protected", "legacy", "encrypted"]);
  assert.deepEqual(c.docs.map((d) => d.path), [...c.docs.map((d) => d.path)].sort());
});

test("a document's keywords are its own heaviest words", async () => {
  const c = await corpus;
  const i = c.docs.findIndex((d) => d.name === "2026 재보험 계획.docx");
  assert.equal(c.keywords(i, 1)[0][0], "출재");
  const h = c.docs.findIndex((d) => d.name === "interview-notes.txt");
  assert.deepEqual(c.keywords(h, 3).map(([t]) => t).sort(), ["candidate", "hiring", "interview"]);
});

test("the edges: the near copy, the link to the workbook, the reinsurance and hiring groups apart", async () => {
  const c = await corpus;
  const pairs = c.edges.map((e) => [named(c, e.a), named(c, e.b), e.kind]);
  const has = (x, y, kind) => pairs.some(([a, b, k]) => ((a === x && b === y) || (a === y && b === x)) && k === kind);
  assert.ok(has("2026 재보험 계획.docx", "2026 재보험 계획 (최종).docx", "same"));
  assert.ok(has("2026 재보험 계획.docx", "출재_집계.xlsx", "link"));
  assert.ok(has("2026 재보험 계획.docx", "3분기 출재 실적 보고.pptx", "similar"));
  assert.ok(has("claimant-onboarding.docx", "사고자 정보 관리 지침.md", "link"));
  assert.ok(has("candidates.tsv", "interview-notes.txt", "similar"));
  const reinsurance = new Set(["2026 재보험 계획.docx", "2026 재보험 계획 (최종).docx", "출재_집계.xlsx", "3분기 출재 실적 보고.pptx"]);
  const hiring = new Set(["Hiring plan 2027.pptx", "candidates.tsv", "interview-notes.txt"]);
  assert.ok(!pairs.some(([a, b]) => (reinsurance.has(a) && hiring.has(b)) || (hiring.has(a) && reinsurance.has(b))));
  assert.ok(!pairs.some(([a, b]) => [a, b].some((n) => ["locked.xlsx", "old-report.xls", "secured.docx"].includes(n))));
});

test("searches: a typo, a prefix, Korean with and without its particle, words written together, a file's name", async () => {
  const c = await corpus;
  const top = (q) => (c.search(q, 3)[0] ? named(c, c.search(q, 3)[0].doc) : null);
  assert.equal(top("intervw"), "interview-notes.txt");
  assert.equal(top("budjet"), "Hiring plan 2027.pptx");
  assert.equal(top("onboard"), "claimant-onboarding.docx");
  assert.equal(top("출재를"), top("출재"));
  assert.equal(top("사고자정보"), "사고자 정보 관리 지침.md");
  assert.equal(top("3분기 수입보험료"), "분기 수입보험료 시트.xlsx", "the file named for it first");
  assert.ok(c.search("3분기 수입보험료", 3).some((r) => named(c, r.doc) === "3분기 출재 실적 보고.pptx"));
  assert.equal(top("old-report"), "old-report.xls", "an unreadable file is found by its name");
  assert.deepEqual(c.search("interview zzzqqq"), [], "every word must match");
  const r = c.search("3분기 수입보험료", 1)[0];
  assert.ok(r.snippet && r.snippet.marks.length >= 2);
});

test("query words are cut as the text is", () => {
  assert.deepEqual(queryWords("3분기 매출을"), ["분기", "매출"]);
  assert.deepEqual(queryWords("a"), ["a"]);
});

/* a term the folder's text does not name has a place in the space all the same, by its names and definition: near the
   words its definition uses, so the map of meaning can show every term of the dictionary */
test("a term the folder does not name is placed by its names and definition, near what its definition says", async () => {
  const c = await corpus;
  const unnamed = { id: 2, name: "Zqxv Cover", korean: "", synonyms: [], about: "What a claimant claims, and its 재보험 recovery." };
  const empty = { id: 3, name: "Qqzv", korean: "", synonyms: [], about: "Wwvx yyqz." };
  c.setDictionary([{ id: 1, name: "Hiring", korean: "채용", synonyms: [], about: "Recruiting staff." }, unnamed, empty]);
  const v = c.placeTerm(unnamed);
  assert.ok(v && v.length === c.lsa.k, "placed");
  assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-5, "of length 1");
  const cos = (word) => { const q = lsaQuery(c.lsa, queryWords(word), c.index.df, c.index.n); return q ? q.reduce((s, x, i) => s + x * v[i], 0) : -1; };
  assert.ok(cos("claims") > cos("interview") + 0.2, `nearer claims (${cos("claims").toFixed(2)}) than interview (${cos("interview").toFixed(2)})`);
  assert.equal(c.placeTerm(empty), null, "no word of it in the space: no place");
});
