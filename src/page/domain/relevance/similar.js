// SPDX-License-Identifier: Apache-2.0
// Which documents are related: the cosine similarity of their TF-IDF vectors, computed only where it is not zero. For
// each document, every term it holds is looked up in the postings, and each other document holding that term gets the
// product of the two weights added to its sum. A term in more than half of the documents is skipped: it relates
// everything to everything, and it is where the cost is (its postings are the longest).
//
// Each document keeps every neighbour at `min` or above, or only its `k` most similar when a `k` is given; an edge kept
// by either end is kept, so the edges have no direction. At NEAR_SAME or above, two documents are nearly the same: a version, a copy, a draft and
// its final. Each edge carries the shared terms that weigh most in it, as its reason.

/** The similarity from which two documents are called nearly the same. */
export const NEAR_SAME = 0.9;

/**
 * @typedef {{ a: number, b: number, weight: number, kind: "similar" | "same" | "link", why: string[] }} Edge
 */

/**
 * @param {import("./index-build.js").Index} index
 * @param {{ k?: number, min?: number, commonShare?: number, why?: number, from?: number, to?: number }} [o] `k` 0 or
 *   none for no limit
 *   `from` and `to` bound the documents whose neighbours are found, so the work can be done in slices
 * @returns {Map<string, Edge>} by "a-b", a < b
 */
export function similarEdges(index, o = {}) {
  const k = o.k ? o.k : Infinity, min = o.min ?? 0.15, why = o.why ?? 3;
  const n = index.n, common = Math.max(2, Math.floor(n * (o.commonShare ?? 0.5)));
  const from = o.from ?? 0, to = Math.min(n, o.to ?? n);
  const acc = new Float64Array(n), touched = [];
  const edges = new Map();
  for (let d = from; d < to; d++) {
    const v = index.vectors[d];
    for (const [t, w] of v) {
      if (index.df.get(t) > common) continue;
      const docs = index.postings.get(t);
      for (let i = 0; i < docs.length; i++) {
        const e = docs[i];
        if (e === d) continue;
        if (acc[e] === 0) touched.push(e);
        acc[e] += w * index.vectors[e].get(t);
      }
    }
    const best = touched.filter((e) => acc[e] >= min).sort((x, y) => acc[y] - acc[x] || x - y).slice(0, k);
    for (const e of best) {
      const a = Math.min(d, e), b = Math.max(d, e), key = a + "-" + b;
      if (edges.has(key)) continue;
      const weight = Math.min(1, acc[e]);
      edges.set(key, { a, b, weight, kind: weight >= NEAR_SAME ? "same" : "similar", why: sharedTerms(index, a, b, why) });
    }
    for (const e of touched) acc[e] = 0;
    touched.length = 0;
  }
  return edges;
}

/**
 * The terms two documents share, by how much each adds to their similarity, most first.
 * @param {import("./index-build.js").Index} index
 * @param {number} a
 * @param {number} b
 * @param {number} [count]
 */
export function sharedTerms(index, a, b, count = 3) {
  const va = index.vectors[a], vb = index.vectors[b];
  const [small, large] = va.size <= vb.size ? [va, vb] : [vb, va];
  const out = [];
  for (const [t, w] of small) if (large.has(t)) out.push([t, w * large.get(t)]);
  return out.sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, count).map(([t]) => t);
}

/**
 * The edges a document's own links make: a link whose target names another document of the set, by its file name.
 * @param {{ name: string, links: { target: string }[] }[]} docs
 * @returns {Edge[]}
 */
export function linkEdges(docs) {
  const byName = new Map();
  docs.forEach((d, i) => {
    const key = d.name.normalize("NFC").toLowerCase();
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(i);
  });
  const out = [], seen = new Set();
  docs.forEach((d, i) => {
    for (const l of d.links || []) {
      let name = String(l.target).split(/[?#]/)[0];
      try { name = decodeURIComponent(name); } catch (_e) { /* kept as written */ }
      name = name.split(/[\\/]/).pop().normalize("NFC").toLowerCase();
      for (const j of byName.get(name) || []) {
        if (j === i) continue;
        const a = Math.min(i, j), b = Math.max(i, j), key = a + "-" + b;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ a, b, weight: 1, kind: "link", why: [], from: i });
      }
    }
  });
  return out;
}
