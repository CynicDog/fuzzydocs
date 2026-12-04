// SPDX-License-Identifier: Apache-2.0
// Okapi BM25 (Robertson and Zaragoza, "The Probabilistic Relevance Framework: BM25 and Beyond", 2009): how well one
// term matches one document. A term's weight grows with how often it occurs in the document, less with each occurrence
// (k1), and is scaled down in a document longer than the average (b); a term rare across the documents counts more
// (the idf, here the form that is never negative).

export const BM25_K1 = 1.2;
export const BM25_B = 0.75;

/**
 * @param {number} tf the term's count in the document
 * @param {number} df how many documents hold the term
 * @param {number} n how many documents there are
 * @param {number} length the document's length in terms
 * @param {number} avgLength the average length
 * @param {number} [k1]
 * @param {number} [b]
 */
export function bm25(tf, df, n, length, avgLength, k1 = BM25_K1, b = BM25_B) {
  const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
  const norm = 1 - b + b * (avgLength ? length / avgLength : 1);
  return idf * ((tf * (k1 + 1)) / (tf + k1 * norm));
}
