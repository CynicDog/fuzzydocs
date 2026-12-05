// SPDX-License-Identifier: Apache-2.0
// What the dictionary marks sensitive, in the sample folder (#53): 고객명 (개인정보: true) names customers.csv's 이름
// column; its values are masked in the passages export, and no masked value reaches it. Each Ossie dataset says where it
// came from.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ossieModel, sensitiveOf } from "../../../../src/page/application/glossary/index.js";
import { Corpus, passagesJsonl } from "../../../../src/page/application/indexing/index.js";
import { dictionaryFromTerms, dictionaryTerms, parseGlossary } from "../../../../src/page/domain/glossary/index.js";
import { masker } from "../../../../src/page/domain/privacy/index.js";
import { termsOf } from "../../../../src/page/domain/text/index.js";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";
import { sampleFiles } from "../../../support/fixtures.js";

const docs = (await Promise.all(sampleFiles().map((f) => extractFile(f)))).filter(Boolean);
const g = parseGlossary(readFileSync(path.join(import.meta.dirname, "../../../../fixtures/glossary.sample.json"), "utf8"));
const corpus = new Corpus();
for (const d of docs) corpus.add(d, termsOf(d.text));
await corpus.build({});

test("the dictionary's 개인정보 is read, kept through a dictionary, and names the sensitive columns and their values", () => {
  assert.equal(g.terms.find((t) => t.name === "고객명").sensitive, true);
  assert.equal(g.terms.filter((t) => t.sensitive).length, 1);
  assert.equal(dictionaryTerms(dictionaryFromTerms("d", g.terms)).find((t) => t.name === "고객명").sensitive, true);
  const s = sensitiveOf(corpus.docs, g.terms);
  assert.ok(s.names.has("이름"));
  /* 이름 in customers.csv, and name in candidates.tsv: 고객명's synonym Name names both */
  assert.equal(s.columns, 2);
  assert.ok(s.values.has("Candidate A"));
  assert.ok(s.values.has("김민수") && s.values.has("박영희"), [...s.values].join());
});

test("no masked value reaches the passages export; without masking they are there", () => {
  const s = sensitiveOf(corpus.docs, g.terms), m = masker(s.values);
  const plain = passagesJsonl(corpus, g.terms), masked = passagesJsonl(corpus, g.terms, m.text);
  for (const v of s.values) {
    assert.ok(plain.includes(v), "unmasked, " + v + " is exported");
    assert.ok(!masked.includes(v), "masked, " + v + " is not");
  }
  assert.match(masked, /김••/);
});

test("each Ossie dataset says where it came from: file, place, when changed and by whom", () => {
  const m = ossieModel(corpus.docs, g.terms, "sample").semantic_model[0];
  const sheet = m.datasets.find((d) => d.source.startsWith("재무/예산_집계.xlsx"));
  const p = JSON.parse(sheet.custom_extensions[0].data).provenance;
  assert.equal(p.file, "재무/예산_집계.xlsx");
  assert.match(p.place, /!A/);
  assert.match(p.modified, /^2026-03-09/);
  assert.equal(p.author, "재무팀");
});
