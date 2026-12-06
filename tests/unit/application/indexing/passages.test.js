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
const g = parseGlossary(readFileSync(path.join(import.meta.dirname, "../../../../fixtures/insurer/glossary.test.json"), "utf8"));

test("a search result carries the passage holding most of what matched, its place, and a snippet from it", () => {
  const r = corpus.search("신규 기업").find((x) => corpus.docs[x.doc].path === "재보험/3분기 출재 실적 보고.pptx");
  assert.ok(r, "found");
  assert.deepEqual(r.passage, { at: "1", place: { kind: "notes", n: 2, title: "수입보험료 현황", line: 8 } });
  assert.match(r.snippet.text, /신규 기업/);
});

test("every passage as a line of JSON: file, place, line, date, author, text, the dictionary's terms in it", () => {
  const lines = passagesJsonl(corpus, g.terms).trim().split("\n").map((l) => JSON.parse(l));
  const slide = lines.find((l) => l.file === "재보험/3분기 출재 실적 보고.pptx" && l.place.kind === "slide" && l.place.n === 3 && l.place.range === undefined && /정산/.test(l.text));
  assert.ok(slide, "slide 3's table");
  assert.equal(slide.author, "재보험팀");
  assert.match(slide.date, /^2026-03-09/);
  assert.ok(slide.terms.includes("정산") && slide.terms.includes("출재"), slide.terms.join());
  assert.ok(lines.every((l) => typeof l.text === "string" && l.text && Number.isInteger(l.line)));
});

test("an embedding model's vectors: a document by its nearest passage, only those near the best; fused with the words and LSA", () => {
  const c = new Corpus();
  for (const [p, t] of [["a.txt", "budget plan approved"], ["b.txt", "hiring interviews"], ["c.txt", "server outage"]]) c.add({ path: p, name: p, family: "text", meta: {}, blocks: [{ type: "paragraph", text: t }], text: t, tables: [], unreadable: null }, termsOf(t));
  return c.build({}).then(() => {
    const unit = (a) => { const n = Math.hypot(...a); return Float32Array.from(a, (x) => x / n); };
    const at = (name) => c.docs.findIndex((d) => d.name === name);
    c.setVectors(at("a.txt"), [{ at: "0", v: unit([1, 0, 0]) }, { at: "1", v: unit([0.2, 1, 0]) }]);
    c.setVectors(at("b.txt"), [{ at: "0", v: unit([0.95, 0.3, 0]) }]);
    c.setVectors(at("c.txt"), [{ at: "0", v: unit([0, 0, 1]) }]);
    const q = unit([1, 0.05, 0]);
    const near = c.nearestByVectors(q, 10);
    assert.deepEqual(near.map((r) => c.docs[r.doc].name), ["a.txt", "b.txt"], "c.txt, far from the best, left out");
    /* fused: a document only the model finds is in the list, marked as found by meaning */
    const fused = c.searchFused("budget", 10, q);
    assert.ok(fused.some((r) => c.docs[r.doc].name === "b.txt" && r.semantic));
    assert.equal(c.docs[fused[0].doc].name, "a.txt");
  });
});
