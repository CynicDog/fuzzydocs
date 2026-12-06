// SPDX-License-Identifier: Apache-2.0
// Points in 3D seen on a screen: the turn keeps lengths, the front view is the plane, the projection of many points is
// the projection of each, zoom keeps the point under the pointer, the camera eases the short way round, the corner's
// axes and the turn to the front; and the graph's depths: centred, stretched to their reach, linked documents nearer in depth.

import assert from "node:assert/strict";
import { test } from "node:test";
import { angleDelta, createCamera, facingTurn, gizmoEnds, layoutDepth, lerpCamera, orbitBy, orbitTurn, PITCH_MAX, perspective, projection, projectPoints, sceneBounds, treeLayout, zoomAbout } from "../../../../src/page/domain/graph/index.js";

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test("a turn keeps a point's length, and no turn leaves it where it is", () => {
  for (const [yaw, pitch] of [[0.3, -0.7], [2.1, 1.2], [-1, 0.4]]) {
    const [x, y, z] = orbitTurn(1, -2, 0.5, yaw, pitch);
    assert.ok(near(Math.hypot(x, y, z), Math.hypot(1, -2, 0.5)));
  }
  assert.deepEqual(orbitTurn(1, 2, 3, 0, 0), [1, 2, 3]);
  /* a quarter turn of yaw brings +z to +x */
  const [x, , z] = orbitTurn(0, 0, 1, Math.PI / 2, 0);
  assert.ok(near(x, 1) && near(z, 0));
});

test("seen from the front with no depth, the projection is the plane: zoom times place, about the point looked at", () => {
  const cam = createCamera({ zoom: 2, tx: 10, ty: -5 }), out = projection(3);
  projectPoints(cam, { cx: 400, cy: 300, radius: 100 }, [10, 20, 0], [-5, 0, 5], [0, 0, 0], 3, out);
  assert.deepEqual([...out.sx], [400, 420, 380]);
  assert.deepEqual([...out.sy], [300, 290, 280]);
  assert.deepEqual([...out.f], [1, 1, 1]);
});

test("many points projected at once are each one projected, nearer ones larger", () => {
  const cam = createCamera({ yaw: 0.7, pitch: -0.4, zoom: 3, panX: 12, panY: -7, tx: 1, ty: 2, tz: 3 }), view = { cx: 200, cy: 150, radius: 10 };
  const X = [0, 5, -4], Y = [1, -3, 2], Z = [9, -2, 4], out = projection(3);
  projectPoints(cam, view, X, Y, Z, 3, out);
  for (let i = 0; i < 3; i++) {
    const [x1, y1, z2] = orbitTurn(X[i] - 1, Y[i] - 2, Z[i] - 3, cam.yaw, cam.pitch), f = perspective(z2 / 10);
    assert.ok(near(out.sx[i], 200 + 12 + x1 * 3 * f, 1e-3));
    assert.ok(near(out.sy[i], 150 - 7 - y1 * 3 * f, 1e-3));
  }
  assert.ok(perspective(-1) > perspective(0) && perspective(0) === 1 && perspective(1) < 1);
});

test("zooming keeps the point under the pointer; a drag turns, tipping no further than the limit", () => {
  const cam = createCamera({ zoom: 1, panX: 5 }), view = { cx: 100, cy: 100, radius: 1 }, out = projection(1);
  const at = (c) => { projectPoints(c, view, [30], [-10], [0], 1, out); return [out.sx[0], out.sy[0]]; };
  const [sx, sy] = at(cam);
  zoomAbout(cam, view, sx, sy, 2.5);
  const [ax, ay] = at(cam);
  assert.ok(near(ax, sx, 1e-4) && near(ay, sy, 1e-4));
  assert.equal(cam.zoom, 2.5);
  orbitBy(cam, 100, 10000);
  assert.equal(cam.pitch, PITCH_MAX);
  assert.ok(near(cam.yaw, 1));
});

test("a camera eases the short way round, and the zoom evenly in scale", () => {
  const a = createCamera({ yaw: 3, zoom: 1 }), b = createCamera({ yaw: -3, zoom: 4 });
  const mid = lerpCamera(a, b, 0.5);
  assert.ok(near(mid.zoom, 2));
  assert.ok(Math.abs(angleDelta(a.yaw, mid.yaw)) < 0.3, "through π, not through 0");
  assert.deepEqual(lerpCamera(a, b, 0), { ...a });
});

test("the corner's axes: six ends, the farthest first; from the front, x right and y up", () => {
  const ends = gizmoEnds(0, 0, 20);
  assert.equal(ends.length, 6);
  for (let i = 1; i < ends.length; i++) assert.ok(ends[i - 1].z >= ends[i].z);
  const x = ends.find((g) => g.name === "x" && g.pos), y = ends.find((g) => g.name === "y" && g.pos);
  assert.ok(near(x.x, 20) && near(x.y, 0) && near(y.x, 0) && near(y.y, -20));
});

test("the turn that faces a direction brings it toward the viewer", () => {
  for (const dir of [[1, 0, 0], [0, 0, 1], [0.3, -0.8, 0.5]]) {
    const { yaw, pitch } = facingTurn(dir);
    const [, , z] = orbitTurn(dir[0], dir[1], dir[2], yaw, pitch);
    assert.ok(z < -0.75 * Math.hypot(...dir), `${dir}: ${z}`);
  }
});

test("a scene's bounds: its middle, and a radius that one far point does not stretch", () => {
  const X = [], Y = [], Z = [];
  for (let i = 0; i < 40; i++) { X.push(Math.cos(i)); Y.push(Math.sin(i)); Z.push(0); }
  X.push(1000); Y.push(0); Z.push(0);
  const b = sceneBounds(X, Y, Z, X.length);
  assert.ok(b.r < 40, String(b.r));
});

test("depths: centred, stretched to their reach, the same every time; linked documents nearer in depth than others", () => {
  const n = 60, x = new Float64Array(n), y = new Float64Array(n), seed = new Float64Array(n), links = [];
  for (let i = 0; i < n; i++) { x[i] = (i % 10) * 40; y[i] = Math.floor(i / 10) * 40; seed[i] = Math.sin(i * 1.7) * 3 + (i < 30 ? 2 : -2); }
  for (let i = 0; i < 29; i++) links.push({ a: i, b: i + 1, weight: 0.8 });
  const z = layoutDepth(x, y, links, seed);
  const mean = z.reduce((s, v) => s + v, 0) / n;
  const R = Math.max(...Array.from(x, (v, i) => Math.hypot(v - 180, y[i] - 100)));
  assert.ok(Math.abs(mean) < 0.02 * R, String(mean));
  assert.ok(Math.max(...z.map(Math.abs)) <= 0.5 * R + 1e-6);
  assert.ok(Math.max(...z.map(Math.abs)) > 0.3 * R, "stretched to its reach, not flat");
  assert.deepEqual([...layoutDepth(x, y, links, seed)], [...z]);
  const linked = links.reduce((s, e) => s + Math.abs(z[e.a] - z[e.b]), 0) / links.length;
  let other = 0, m = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { other += Math.abs(z[i] - z[j]); m++; }
  assert.ok(linked < (other / m) * 0.5, `linked ${linked.toFixed(1)}, all ${(other / m).toFixed(1)}`);
});

test("depths: two documents on one point of the plane are set apart in depth", () => {
  const z = layoutDepth([0, 0, 200], [0, 0, 0], [], [1, 1, 1]);
  assert.ok(Math.abs(z[0] - z[1]) > 5, `${z[0]} ${z[1]}`);
});

test("the tree's levels can be other than the folders: a document's term under its subject area", () => {
  const docs = [{ path: "a/x.docx", name: "x.docx" }, { path: "b/y.docx", name: "y.docx" }, { path: "z.txt", name: "z.txt" }];
  const levels = [["Finance", "Revenue"], ["Finance", "Cost"], ["(no term)"]];
  const t = treeLayout(docs, new Set(), () => true, { partsOf: (i) => levels[i], sep: "\u001f" });
  assert.deepEqual(t.rows.map((r) => [r.kind, r.name, r.depth]), [["folder", "(no term)", 0], ["file", "z.txt", 1], ["folder", "Finance", 0], ["folder", "Cost", 1], ["file", "y.docx", 2], ["folder", "Revenue", 1], ["file", "x.docx", 2]]);
  assert.equal(t.rows[3].path, "Finance\u001fCost");
  const last = treeLayout(docs, new Set(), () => true, { partsOf: (i) => levels[i], sep: "\u001f", last: "(no term)" });
  assert.equal(last.rows[last.rows.length - 2].name, "(no term)", "the documents of no term after the rest");
  const folded = treeLayout(docs, new Set(["Finance"]), () => true, { partsOf: (i) => levels[i], sep: "\u001f" });
  assert.equal(folded.rows.length, 3, "a folded area hides its terms and documents");
});

test("the main directions of many vectors: the first holds the most spread, the same every time, signed the same way; another vector placed as they are", async () => {
  const { placeOnAxes, principalAxes } = await import("../../../../src/page/domain/relevance/index.js");
  const n = 300, k = 12, rows = new Float32Array(n * k);
  for (let i = 0; i < n; i++) {
    const a = Math.sin(i * 1.3) * 3, b = Math.cos(i * 0.7);
    for (let c = 0; c < k; c++) rows[i * k + c] = 1 + (c === 0 ? a : c === 1 ? b : 0.01 * Math.sin(i + c));
  }
  const { at, spread } = principalAxes(rows, n, k, 3);
  assert.ok(spread[0] >= spread[1] && spread[1] >= spread[2], spread.join(" "));
  assert.equal(at.length, n * 3);
  assert.deepEqual([...principalAxes(rows, n, k, 3).at], [...at]);
  let far = 0;
  for (let i = 0; i < n; i++) if (Math.abs(at[i * 3]) > Math.abs(far)) far = at[i * 3];
  assert.ok(far > 0, "the farthest along the first direction is on its positive side");
  /* another vector is placed as the rows were: a row placed again lands where it was */
  const { mean, axes } = principalAxes(rows, n, k, 3), again = placeOnAxes(rows.subarray(7 * k, 8 * k), mean, axes);
  for (let a = 0; a < 3; a++) assert.ok(Math.abs(again[a] - at[7 * 3 + a]) < 1e-6, `${again[a]} ${at[7 * 3 + a]}`);
});
