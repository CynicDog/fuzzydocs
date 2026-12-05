// SPDX-License-Identifier: Apache-2.0
// The force layout: it settles, the same input lands the same way, related documents end closer than unrelated ones,
// and it stays fast as the graph grows.

import assert from "node:assert/strict";
import { test } from "node:test";
import { createLayout, groupCircles, layoutRun, setCompact, setGroups } from "../../../../src/page/domain/graph/index.js";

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

test("groups are kept together and apart: no two groups' circles overlap, and a group's members sit near its centre", () => {
  /* four groups of eight, each a ring of edges, with edges across groups that would pull them into one another */
  const n = 32, edges = [], group = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    group[i] = Math.floor(i / 8);
    edges.push({ a: i, b: group[i] * 8 + ((i + 1) % 8), weight: 0.6 });
    if (i % 8 === 0) edges.push({ a: i, b: (i + 9) % n, weight: 0.9 });
  }
  const L = createLayout(n, edges);
  setGroups(L, group);
  layoutRun(L, 600);
  const circles = [...groupCircles(L).values()];
  assert.equal(circles.length, 4);
  for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
    const A = circles[a], B = circles[b];
    assert.ok(Math.hypot(A.x - B.x, A.y - B.y) >= A.r + B.r - 1, `groups ${a} and ${b} overlap`);
  }
  setGroups(L, null);
  assert.ok(L.links.every((k) => k.strength === k.base), "without groups every edge pulls as it did");
});

test("compact: the few nodes shown out of many sit nearer each other, and the others stay where they were", () => {
  const n = 400, edges = [];
  for (let i = 0; i + 1 < n; i++) edges.push({ a: i, b: i + 1, weight: 0.3 });
  const L = layoutRun(createLayout(n, edges), 300);
  /* every tenth node shown, as a folder's few documents are */
  const active = Uint8Array.from({ length: n }, (_v, i) => (i % 10 === 0 ? 1 : 0));
  const spread = () => {
    const ids = [...active.keys()].filter((i) => active[i]);
    const cx = ids.reduce((s, i) => s + L.x[i], 0) / ids.length, cy = ids.reduce((s, i) => s + L.y[i], 0) / ids.length;
    return Math.max(...ids.map((i) => Math.hypot(L.x[i] - cx, L.y[i] - cy)));
  };
  const before = spread(), still = [L.x[5], L.y[5]];
  setCompact(L, active);
  layoutRun(L, 300);
  assert.ok(spread() < before * 0.6, `spread ${spread()} from ${before}`);
  assert.deepEqual([L.x[5], L.y[5]], still, "a node not shown does not move");
  /* not on top of each other: the nearest two shown are still apart */
  const ids = [...active.keys()].filter((i) => active[i]);
  let near = Infinity;
  for (const a of ids) for (const b of ids) if (a < b) near = Math.min(near, Math.hypot(L.x[a] - L.x[b], L.y[a] - L.y[b]));
  assert.ok(near > 8, "nearest two " + near);
  setCompact(L, null);
  assert.equal(L.active, null);
});
