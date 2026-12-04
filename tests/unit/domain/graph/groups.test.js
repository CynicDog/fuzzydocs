// SPDX-License-Identifier: Apache-2.0
// Communities by label propagation, and the hull drawn behind one.

import assert from "node:assert/strict";
import { test } from "node:test";
import { communities, convexHull, softHull } from "../../../../src/page/domain/graph/index.js";

test("two dense groups joined by one weak edge are two communities; a lone node its own; the same every time", () => {
  const e = (a, b, weight) => ({ a, b, weight });
  const edges = [e(0, 1, 0.9), e(1, 2, 0.8), e(0, 2, 0.7), e(3, 4, 0.9), e(4, 5, 0.8), e(3, 5, 0.6), e(2, 3, 0.1)];
  const c = communities(7, edges);
  assert.equal(c[0], c[1]);
  assert.equal(c[1], c[2]);
  assert.equal(c[3], c[4]);
  assert.equal(c[4], c[5]);
  assert.notEqual(c[0], c[3]);
  assert.ok(c[6] !== c[0] && c[6] !== c[3]);
  assert.deepEqual([...communities(7, edges)], [...c]);
});

test("the convex hull of a square with a point inside is the square", () => {
  assert.deepEqual(convexHull([[0, 0], [2, 0], [2, 2], [0, 2], [1, 1]]), [[0, 0], [2, 0], [2, 2], [0, 2]]);
});

test("a soft hull goes around every circle, outside it", () => {
  const h = softHull([[0, 0, 5], [40, 0, 5], [20, 30, 5]], 10);
  assert.ok(h && h.curves.length >= 3);
  const ends = [h.start, ...h.curves.map((c) => [c[4], c[5]])];
  for (const [x, y] of ends) {
    const nearest = Math.min(Math.hypot(x, y), Math.hypot(x - 40, y), Math.hypot(x - 20, y - 30));
    assert.ok(nearest >= 14.9, `a point ${nearest.toFixed(1)} from the nearest centre`);
  }
});
