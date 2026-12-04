// SPDX-License-Identifier: Apache-2.0
// The index over a set of documents: for each term, the documents it occurs in and how often (its postings), and for
// each document a weight for each of its terms, TF-IDF (term frequency times inverse document frequency):
//
//   w(t, d) = (1 + ln tf(t, d)) * (ln((N + 1) / (df(t) + 1)) + 1),   then each document's weights scaled to length 1
//
// A term frequent in a document and rare in the others weighs most. The logarithm of tf keeps a word written fifty
// times from outweighing everything else (sublinear tf); the +1 terms keep every weight positive. With every vector
// of length 1, the cosine of two documents is the sum of their shared terms' products (./similar.js).

/**
 * @typedef {{ n: number, df: Map<string, number>, postings: Map<string, Int32Array>, tf: Map<string, Int32Array>,
 *   lengths: Int32Array, avgLength: number, vectors: Map<string, number>[] }} Index
 */

/**
 * Builds the index. `terms[d]` is document d's terms in order (domain/text's `termsOf`).
 * @param {string[][]} terms
 * @returns {Index}
 */
export function buildIndex(terms) {
  const n = terms.length;
  const counts = terms.map((list) => {
    const m = new Map();
    for (const t of list) m.set(t, (m.get(t) || 0) + 1);
    return m;
  });
  const df = new Map();
  for (const m of counts) for (const t of m.keys()) df.set(t, (df.get(t) || 0) + 1);
  /* postings as typed arrays: a document list and a count list a term */
  const fill = new Map(), postings = new Map(), tf = new Map();
  for (const [t, k] of df) { postings.set(t, new Int32Array(k)); tf.set(t, new Int32Array(k)); fill.set(t, 0); }
  counts.forEach((m, d) => {
    for (const [t, c] of m) {
      const i = fill.get(t);
      postings.get(t)[i] = d;
      tf.get(t)[i] = c;
      fill.set(t, i + 1);
    }
  });
  const lengths = Int32Array.from(terms, (list) => list.length);
  const avgLength = n ? lengths.reduce((a, b) => a + b, 0) / n : 0;
  const vectors = counts.map((m) => {
    const v = new Map();
    let sum = 0;
    for (const [t, c] of m) {
      const w = (1 + Math.log(c)) * (Math.log((n + 1) / (df.get(t) + 1)) + 1);
      v.set(t, w);
      sum += w * w;
    }
    const norm = Math.sqrt(sum) || 1;
    for (const [t, w] of v) v.set(t, w / norm);
    return v;
  });
  return { n, df, postings, tf, lengths, avgLength, vectors };
}

/**
 * A document's keywords: its terms by weight, heaviest first.
 * @param {Index} index
 * @param {number} d
 * @param {number} [k]
 * @returns {[string, number][]}
 */
export function keywordsOf(index, d, k = 12) {
  return [...(index.vectors[d] || new Map())].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, k);
}
