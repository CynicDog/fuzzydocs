// SPDX-License-Identifier: Apache-2.0
// The graph's third dimension: each document's depth, its place on the plane (the force layout's) kept, so that seen
// from the front the graph in 3D is the graph in 2D. Depth starts from a seed (a main direction of the space of
// meaning, so that what is about the same lies at about the same depth), scaled to a share of the layout's radius,
// then relaxes: each node is drawn toward the mean depth of its links' other ends, weighed by how alike they are (a
// mean, so that a document of hundreds of links is not pulled flat); nodes that sit near each other on the plane are
// pushed apart in depth until they are as far apart as they are wide (a grid finds them, so a pass costs about n);
// and a pull back to the seed keeps the whole from smoothing flat. At the end the depths are stretched so that all but
// the farthest twentieth lie within the reach asked for.

/**
 * @param {ArrayLike<number>} x
 * @param {ArrayLike<number>} y
 * @param {{ a: number, b: number, weight: number }[]} links
 * @param {ArrayLike<number> | null} seed any number a node (its scale does not matter), or null for none
 * @param {{ spread?: number, gap?: number, passes?: number }} [o] spread: the depth's reach as a share of the radius;
 *   gap: how far apart (in the layout's units) two nodes near on the plane are kept in depth
 * @returns {Float64Array}
 */
export function layoutDepth(x, y, links, seed, o = {}) {
  const n = x.length, z = new Float64Array(n);
  if (!n) return z;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; }
  mx /= n; my /= n;
  let R = 1;
  for (let i = 0; i < n; i++) R = Math.max(R, Math.hypot(x[i] - mx, y[i] - my));
  const reach = (o.spread ?? 0.5) * R, gap = o.gap ?? Math.max(8, R * 0.05);
  /* the seed scaled to its spread (outliers held at 2.5 of it), or, with none, a spiral of the nodes' order */
  const z0 = new Float64Array(n);
  if (seed) {
    let m = 0, v = 0;
    for (let i = 0; i < n; i++) m += seed[i] / n;
    for (let i = 0; i < n; i++) v += (seed[i] - m) ** 2 / n;
    const sd = Math.sqrt(v) || 1;
    for (let i = 0; i < n; i++) z0[i] = Math.max(-2.5, Math.min(2.5, (seed[i] - m) / sd)) * reach * 0.4;
  } else for (let i = 0; i < n; i++) z0[i] = Math.sin(i * 2.399963) * reach * 0.5;
  z.set(z0);
  const force = new Float64Array(n), cell = gap * 1.5, wsum = new Float64Array(n);
  for (const e of links) { wsum[e.a] += 0.3 + e.weight; wsum[e.b] += 0.3 + e.weight; }
  const passes = o.passes ?? 90;
  for (let pass = 0; pass < passes; pass++) {
    force.fill(0);
    for (const e of links) {
      const d = (z[e.b] - z[e.a]) * 0.3 * (0.3 + e.weight);
      force[e.a] += d / wsum[e.a];
      force[e.b] -= d / wsum[e.b];
    }
    /* nodes near on the plane: a grid of cells a little wider than the gap, each node against its own cell and the
       next ones */
    const grid = new Map();
    for (let i = 0; i < n; i++) {
      const key = Math.floor(x[i] / cell) * 73856093 ^ Math.floor(y[i] / cell) * 19349663;
      let list = grid.get(key);
      if (!list) { list = []; grid.set(key, list); }
      list.push(i);
    }
    for (let i = 0; i < n; i++) {
      const gx = Math.floor(x[i] / cell), gy = Math.floor(y[i] / cell);
      for (let ax = -1; ax <= 1; ax++) for (let ay = -1; ay <= 1; ay++) {
        const list = grid.get(((gx + ax) * 73856093) ^ ((gy + ay) * 19349663));
        if (!list) continue;
        for (const j of list) {
          if (j <= i) continue;
          const plane = Math.hypot(x[i] - x[j], y[i] - y[j]);
          if (plane >= gap) continue;
          const dz = z[j] - z[i], want = Math.sqrt(gap * gap - plane * plane), over = want - Math.abs(dz);
          if (over <= 0) continue;
          const dir = dz > 0 ? 1 : dz < 0 ? -1 : (i + j) % 2 ? 1 : -1, push = over * 0.25;
          force[i] -= dir * push;
          force[j] += dir * push;
        }
      }
    }
    for (let i = 0; i < n; i++) force[i] += (z0[i] - z[i]) * 0.1;
    const step = 1 - (pass / passes) * 0.6;
    for (let i = 0; i < n; i++) z[i] += force[i] * step;
  }
  /* centred, and stretched or shrunk to its reach: all but the farthest twentieth within it, those held at it */
  let mean = 0;
  for (let i = 0; i < n; i++) mean += z[i] / n;
  for (let i = 0; i < n; i++) z[i] -= mean;
  const far = Array.from(z, Math.abs).sort((a, b) => a - b)[Math.min(n - 1, Math.floor(n * 0.95))];
  if (far > 1e-9) for (let i = 0; i < n; i++) z[i] = Math.max(-reach, Math.min(reach, (z[i] * reach) / far));
  return z;
}
