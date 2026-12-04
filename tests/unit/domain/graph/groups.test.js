// SPDX-License-Identifier: Apache-2.0
// Communities by label propagation, and the hull drawn behind one.

import assert from "node:assert/strict";
import { test } from "node:test";
import { basisPath, bundlePoints, communities, convexHull, radialLayout, roundHull, SUN_HOLE, SUN_RADIUS, sunburstLayout, TREE_ROW, treeLayout } from "../../../../src/page/domain/graph/index.js";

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

test("the tree: folders then files, by name, indented; a folded folder hides its files at its row", () => {
  const docs = [{ path: "b/x.md", name: "x.md" }, { path: "a/c/y.md", name: "y.md" }, { path: "z.md", name: "z.md" }, { path: "a/w.md", name: "w.md" }];
  const t = treeLayout(docs, new Set());
  assert.deepEqual(t.rows.map((r) => r.depth + " " + r.name), ["0 a", "1 c", "2 y.md", "1 w.md", "0 b", "1 x.md", "0 z.md"]);
  assert.deepEqual(t.rows.map((r) => r.kind), ["folder", "folder", "file", "file", "folder", "file", "file"]);
  assert.equal(t.y[1], 2 * TREE_ROW);
  const folded = treeLayout(docs, new Set(["a"]));
  assert.deepEqual(folded.rows.map((r) => r.name), ["a", "b", "x.md", "z.md"]);
  assert.equal(folded.hidden[1], 1);
  assert.equal(folded.y[1], folded.rows[0].y, "a folded folder's file sits at its row");
});

test("the radial layout groups files by folder on one circle; a bundle passes through their common folder", () => {
  const docs = [{ path: "a/1.md", name: "1.md" }, { path: "a/2.md", name: "2.md" }, { path: "b/3.md", name: "3.md" }, { path: "b/4.md", name: "4.md" }];
  const r = radialLayout(docs);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(Math.hypot(r.x[i], r.y[i]) - r.radius) < 1e-9);
  const gapIn = Math.abs(r.angle[1] - r.angle[0]), gapAcross = Math.abs(r.angle[2] - r.angle[1]);
  assert.ok(gapAcross > gapIn, "a gap between folders");
  /* within one folder the path turns at that folder; across folders it goes through the root (0, 0) */
  const within = bundlePoints(r.chain(0), r.chain(1), 1);
  assert.equal(within.length, 3);
  const across = bundlePoints(r.chain(0), r.chain(2), 1);
  assert.deepEqual(across[2], [0, 0]);
  const path = basisPath(across);
  assert.equal(path[0][0], "M");
  assert.deepEqual(path[path.length - 1], ["L", across[across.length - 1][0], across[across.length - 1][1]]);
});

test("the radial layout groups by any key: by topic, or by topic and then folder", () => {
  const docs = [{ path: "a/1.md", name: "1.md" }, { path: "b/2.md", name: "2.md" }, { path: "a/3.md", name: "3.md" }, { path: "b/4.md", name: "4.md" }];
  const topic = ["x", "x", "y", "y"];
  const byTopic = radialLayout(docs, () => true, (i) => [topic[i]]);
  assert.deepEqual(byTopic.groups.map((g) => g.name).sort(), ["x", "y"]);
  assert.ok(Math.abs(byTopic.angle[1] - byTopic.angle[0]) < Math.abs(byTopic.angle[2] - byTopic.angle[1]), "a topic's files side by side");
  const both = radialLayout(docs, () => true, (i) => [topic[i], docs[i].path.split("/")[0]]);
  assert.deepEqual(both.groups.filter((g) => g.depth === 2).map((g) => g.name), ["a", "b", "a", "b"]);
  assert.equal(bundlePoints(both.chain(0), both.chain(1), 1).length, 5, "across folders in one topic, through the topic");
});

test("a group's outline: the hull's sides moved out by the margin, an arc at each corner, no corner left", () => {
  const r = 3, arcs = roundHull([[0, 0], [10, 0], [10, 10], [0, 10], [5, 5]], r);
  assert.equal(arcs.length, 4);
  /* each corner turns a quarter, and the turns make one whole turn: the outline closes, convex, with no corner */
  for (const [, , a0, a1] of arcs) assert.ok(Math.abs(a1 - a0 - Math.PI / 2) < 1e-9);
  /* every arc's ends stand the margin from its corner, and the line to the next arc runs along a side, r out */
  for (let i = 0; i < 4; i++) {
    const [x, y, , a1] = arcs[i], [nx, ny, b0] = arcs[(i + 1) % 4];
    const end = [x + r * Math.cos(a1), y + r * Math.sin(a1)], start = [nx + r * Math.cos(b0), ny + r * Math.sin(b0)];
    assert.ok(Math.abs(Math.cos(a1) - Math.cos(b0)) < 1e-9 && Math.abs(Math.sin(a1) - Math.sin(b0)) < 1e-9, "parallel to the side");
    assert.ok(Math.min(Math.abs(end[0] - start[0]), Math.abs(end[1] - start[1])) < 1e-9);
  }
  assert.deepEqual(roundHull([[4, 4]], 2), [[4, 4, 0, Math.PI * 2]]);
  assert.equal(roundHull([[0, 0], [8, 0]], 2).length, 2, "two points: a capsule");
});

test("the sunburst: folders as rings outward, every file a slice on the rim, angles by share; a folder can be the root", () => {
  const docs = [
    { path: "a/1.md", name: "1.md", family: "text" }, { path: "a/b/2.md", name: "2.md", family: "text" },
    { path: "a/b/3.docx", name: "3.docx", family: "word" }, { path: "4.csv", name: "4.csv", family: "data" },
  ];
  const s = sunburstLayout(docs);
  assert.equal(s.total, 4);
  assert.equal(s.depth, 3, "a, b, and the files under b");
  const slice = (p) => s.slices.find((x) => x.path === p.replaceAll("/", "\u0000"));
  assert.ok(Math.abs(slice("a").a1 - slice("a").a0 - (3 / 4) * 2 * Math.PI) < 1e-9, "a holds three of four");
  assert.equal(slice("a/b").family, "text", "a folder takes its most common family");
  for (const f of s.slices.filter((x) => x.doc >= 0)) assert.equal(f.r1, SUN_RADIUS, `${f.path} reaches the rim`);
  assert.equal(slice("a").r0, SUN_RADIUS * SUN_HOLE, "the first ring starts at the hole");
  /* the slice under a point */
  const b = slice("a/b"), mid = (b.a0 + b.a1) / 2;
  assert.equal(s.at((b.r0 + b.r1) / 2, mid).path, "a\u0000b");
  assert.equal(s.at(SUN_RADIUS * SUN_HOLE * 0.5, mid), null, "the hole");
  /* a/b as the root: its two files fill the circle */
  const sub = sunburstLayout(docs, () => true, ["a", "b"]);
  assert.equal(sub.total, 2);
  assert.deepEqual(sub.slices.map((x) => x.name), ["2.md", "3.docx"]);
  assert.ok(Math.abs(sub.slices[1].a1 - sub.slices[0].a0 - 2 * Math.PI) < 1e-9);
  assert.equal(sub.hidden[0], 1, "a file outside the root is not shown");
  /* by topic: a ring of topics, then the files */
  const topic = ["x", "y", "x", "y"];
  const byTopic = sunburstLayout(docs, () => true, [], (i) => [topic[i]]);
  assert.deepEqual(byTopic.slices.filter((x) => x.doc < 0).map((x) => [x.name, x.count]), [["x", 2], ["y", 2]]);
  assert.equal(byTopic.depth, 2);
});
