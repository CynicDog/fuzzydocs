// SPDX-License-Identifier: Apache-2.0
// Search answers with a passage and its place (#50); every passage exported as JSON Lines with the terms in it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { Corpus, passagesJsonl } from "../../../../src/page/application/indexing/index.js";
import { parseGlossary } from "../../../../src/page/domain/glossary/index.js";
import { termsOf } from "../../../../src/page/domain/text/index.js";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";
import { sampleFiles } from "../../../support/fixtures.js";

const corpus = new Corpus();
for (const d of (await Promise.all(sampleFiles().map((f) => extractFile(f)))).filter(Boolean)) corpus.add(d, termsOf(d.text));
await corpus.build({});
const g = parseGlossary(readFileSync(path.join(import.meta.dirname, "../../../../fixtures/glossary.sample.json"), "utf8"));

test("a search result carries the passage holding most of what matched, its place, and a snippet from it", () => {
  const r = corpus.search("신규 고객").find((x) => corpus.docs[x.doc].path === "재무/3분기 실적 보고.pptx");
  assert.ok(r, "found");
  assert.deepEqual(r.passage, { at: "1", place: { kind: "notes", n: 2, title: "매출 현황", line: 8 } });
  assert.match(r.snippet.text, /신규 고객/);
});

test("every passage as a line of JSON: file, place, line, date, author, text, the dictionary's terms in it", () => {
  const lines = passagesJsonl(corpus, g.terms).trim().split("\n").map((l) => JSON.parse(l));
  const slide = lines.find((l) => l.file === "재무/3분기 실적 보고.pptx" && l.place.kind === "slide" && l.place.n === 3 && l.place.range === undefined && /집행/.test(l.text));
  assert.ok(slide, "slide 3's table");
  assert.equal(slide.author, "재무팀");
  assert.match(slide.date, /^2026-03-09/);
  assert.ok(slide.terms.includes("집행") && slide.terms.includes("예산"), slide.terms.join());
  assert.ok(lines.every((l) => typeof l.text === "string" && l.text && Number.isInteger(l.line)));
});
