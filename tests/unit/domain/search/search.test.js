// SPDX-License-Identifier: Apache-2.0
// BM25, a query word's matches in the vocabulary, and snippets.

import assert from "node:assert/strict";
import { test } from "node:test";
import { buildIndex } from "../../../../src/page/domain/relevance/index.js";
import { bm25, expandWord, searchSetup, snippetOf } from "../../../../src/page/domain/search/index.js";

test("BM25 grows with the count, less each time; falls with the document's length; favours rare terms", () => {
  const at = (tf, df, len) => bm25(tf, df, 10, len, 100);
  assert.ok(at(2, 1, 100) > at(1, 1, 100));
  assert.ok(at(2, 1, 100) - at(1, 1, 100) > at(3, 1, 100) - at(2, 1, 100));
  assert.ok(at(1, 1, 50) > at(1, 1, 200));
  assert.ok(at(1, 1, 100) > at(1, 9, 100));
  assert.ok(at(1, 10, 100) > 0, "a term in every document still scores above zero");
});

test("a query word stands for itself, the terms it begins, tight subsequences and one-typo terms, best first", () => {
  const terms = [["budget", "budgeting", "bucket"], ["interview", "internal"], ["onboarding"]];
  const s = searchSetup(terms.map((_t, i) => ({ name: "d" + i, path: "d" + i })), buildIndex(terms), terms, () => []);
  assert.equal(expandWord(s, "budget")[0][0], "budget");
  assert.equal(expandWord(s, "budget")[0][1], 1);
  assert.deepEqual(expandWord(s, "budg").map(([t]) => t).slice(0, 2), ["budget", "budgeting"]);
  assert.ok(expandWord(s, "budjet").some(([t]) => t === "budget"), "one letter wrong");
  assert.ok(expandWord(s, "intervw").some(([t]) => t === "interview"), "a subsequence");
  assert.ok(!expandWord(s, "onbo").some(([t]) => t === "bucket"));
});

test("a snippet is the line with the most terms, the terms marked where they occur", () => {
  const text = "first line about nothing\nThe Budget for the next quarter: budget, sales and more\nsales only";
  const s = snippetOf(text, ["budget", "sales"]);
  assert.equal(s.text, "The Budget for the next quarter: budget, sales and more");
  assert.deepEqual(s.marks.map(([a, b]) => s.text.slice(a, b)), ["Budget", "budget", "sales"]);
  assert.equal(snippetOf("nothing here", ["budget"]), null);
  const long = "x".repeat(300) + " budget " + "y".repeat(300);
  const cut = snippetOf(long, ["budget"]);
  assert.ok(cut.text.startsWith("…") && cut.text.endsWith("…"));
  assert.deepEqual(cut.marks.map(([a, b]) => cut.text.slice(a, b)), ["budget"]);
});
