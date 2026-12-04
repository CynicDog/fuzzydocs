// SPDX-License-Identifier: Apache-2.0
// TF-IDF weights against a worked example, keywords, and the edges between related documents.

import assert from "node:assert/strict";
import { test } from "node:test";
import { buildIndex, keywordsOf, linkEdges, sharedTerms, similarEdges } from "../../../../src/page/domain/relevance/index.js";

test("TF-IDF: (1 + ln tf) * (ln((N+1)/(df+1)) + 1), each document's weights scaled to length 1", () => {
  const index = buildIndex([["budget", "budget", "sales"], ["sales", "team"], ["team"]]);
  /* document 0, before scaling: budget (1 + ln 2) * (ln(4/2) + 1), sales 1 * (ln(4/3) + 1) */
  const b = (1 + Math.log(2)) * (Math.log(4 / 2) + 1), s = 1 * (Math.log(4 / 3) + 1), len = Math.hypot(b, s);
  assert.ok(Math.abs(index.vectors[0].get("budget") - b / len) < 1e-12);
  assert.ok(Math.abs(index.vectors[0].get("sales") - s / len) < 1e-12);
  assert.deepEqual(keywordsOf(index, 0).map(([t]) => t), ["budget", "sales"]);
  assert.deepEqual([...index.postings.get("team")], [1, 2]);
  assert.deepEqual([...index.tf.get("budget")], [2]);
  assert.equal(index.avgLength, 2);
});

test("edges: each document's nearest at the threshold or above, kept once, with the shared terms as the reason", () => {
  const docs = [
    ["예산", "매출", "분기", "부서"], ["예산", "매출", "분기", "부서"], ["예산", "매출", "계획"],
    ["interview", "hiring", "candidate"], ["interview", "hiring", "engineer"], ["recipe", "flour"],
  ];
  const index = buildIndex(docs);
  const edges = [...similarEdges(index, { k: 2, min: 0.15 }).values()];
  const pairs = edges.map((e) => [e.a, e.b, e.kind]).sort();
  assert.deepEqual(pairs, [[0, 1, "same"], [0, 2, "similar"], [1, 2, "similar"], [3, 4, "similar"]]);
  for (const e of edges) assert.ok(e.a < e.b && e.weight > 0 && e.weight <= 1);
  assert.deepEqual(sharedTerms(index, 3, 4), ["hiring", "interview"]);
  assert.ok(!edges.some((e) => e.a === 5 || e.b === 5), "a document that shares nothing has no edge");
});

test("edges found a slice at a time are the edges found at once", () => {
  const docs = Array.from({ length: 40 }, (_v, i) => ["t" + (i % 7), "u" + (i % 5), "w" + (i % 3), "x" + i]);
  const index = buildIndex(docs);
  const whole = [...similarEdges(index).keys()].sort();
  const sliced = new Set();
  for (let from = 0; from < 40; from += 9) for (const k of similarEdges(index, { from, to: from + 9 }).keys()) sliced.add(k);
  assert.deepEqual([...sliced].sort(), whole);
});

test("a link to another document of the set, by its file name, is an edge", () => {
  const docs = [
    { name: "plan.docx", links: [{ target: "file:///C:/Users/me/Documents/%EC%98%88%EC%82%B0.xlsx" }] },
    { name: "예산.xlsx", links: [] },
    { name: "notes.md", links: [{ target: "plan.docx#top" }, { target: "https://example.com" }] },
  ];
  assert.deepEqual(linkEdges(docs).map((e) => [e.a, e.b, e.kind]), [[0, 1, "link"], [0, 2, "link"]]);
});
