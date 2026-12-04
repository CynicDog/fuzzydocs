// SPDX-License-Identifier: Apache-2.0
// The force layout: it settles, the same input lands the same way, related documents end closer than unrelated ones,
// and it stays fast as the graph grows.

import assert from "node:assert/strict";
import { test } from "node:test";
import { createLayout, layoutRun } from "../../../../src/page/domain/graph/index.js";

const dist = (L, a, b) => Math.hypot(L.x[a] - L.x[b], L.y[a] - L.y[b]);

test("two groups of linked nodes settle apart, each group close together, the same way every time", () => {
  const edges = [{ a: 0, b: 1, weight: 0.9 }, { a: 1, b: 2, weight: 0.8 }, { a: 0, b: 2, weight: 0.7 }, { a: 3, b: 4, weight: 0.9 }, { a: 4, b: 5, weight: 0.6 }];
  const L = layoutRun(createLayout(7, edges));
  assert.ok(L.alpha < 0.002, "it has cooled");
  const inside = Math.max(dist(L, 0, 1), dist(L, 1, 2), dist(L, 3, 4), dist(L, 4, 5));
  const across = Math.min(dist(L, 0, 3), dist(L, 2, 5), dist(L, 1, 4));
  assert.ok(inside < across, `within a group ${inside.toFixed(1)}, across ${across.toFixed(1)}`);
  for (let i = 0; i < 7; i++) assert.ok(Number.isFinite(L.x[i]) && Number.isFinite(L.y[i]));
  const again = layoutRun(createLayout(7, edges));
  assert.deepEqual([...again.x], [...L.x]);
});

test("a more alike pair ends closer than a less alike one", () => {
  const L = layoutRun(createLayout(4, [{ a: 0, b: 1, weight: 0.95 }, { a: 2, b: 3, weight: 0.2 }]));
  assert.ok(dist(L, 0, 1) < dist(L, 2, 3));
});

test("nodes on one point are pushed apart, and 3,000 nodes settle in a few seconds", () => {
  const L = createLayout(5, []);
  L.x.fill(0);
  L.y.fill(0);
  layoutRun(L);
  assert.ok(dist(L, 0, 1) > 1);
  const n = 3000, edges = [];
  for (let i = 1; i < n; i++) edges.push({ a: i, b: (i * 7) % i, weight: 0.3 + (i % 5) / 10 });
  const t0 = performance.now();
  layoutRun(createLayout(n, edges), 300);
  assert.ok(performance.now() - t0 < 8000, `300 steps took ${Math.round(performance.now() - t0)} ms`);
});
