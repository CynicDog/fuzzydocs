// SPDX-License-Identifier: Apache-2.0
// Groups of documents that belong together: communities found by label propagation (Raghavan, Albert and Kumara,
// 2007) over the weighted edges. Every node starts in its own group; in turn, each takes the group its neighbours weigh
// most in, until no node moves. Nodes are visited in their index order and a tie goes to the smaller group number, so
// the same graph always gives the same groups.

/**
 * @param {number} n
 * @param {{ a: number, b: number, weight: number }[]} edges
 * @param {number} [rounds]
 * @returns {Int32Array} each node's group, numbered 0, 1, 2... by first appearance
 */
export function communities(n, edges, rounds = 30) {
  const adj = Array.from({ length: n }, () => []);
  for (const e of edges) {
    adj[e.a].push([e.b, e.weight]);
    adj[e.b].push([e.a, e.weight]);
  }
  const label = Int32Array.from({ length: n }, (_v, i) => i);
  for (let round = 0; round < rounds; round++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      if (!adj[i].length) continue;
      const weight = new Map();
      for (const [j, w] of adj[i]) weight.set(label[j], (weight.get(label[j]) || 0) + w);
      let best = label[i], bestW = weight.get(label[i]) || 0;
      for (const [l, w] of weight) if (w > bestW + 1e-12 || (Math.abs(w - bestW) <= 1e-12 && l < best)) { best = l; bestW = w; }
      if (best !== label[i]) { label[i] = best; moved = true; }
    }
    if (!moved) break;
  }
  const renumber = new Map(), out = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (!renumber.has(label[i])) renumber.set(label[i], renumber.size);
    out[i] = renumber.get(label[i]);
  }
  return out;
}
