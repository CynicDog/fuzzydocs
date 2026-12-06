// SPDX-License-Identifier: Apache-2.0
// Latent semantic analysis (explained in full in docs/04-meaning-space.md): the documents' TF-IDF vectors
// (index-build.js) as a matrix A, documents by terms, cut to its k strongest directions by a truncated singular value
// decomposition, A ≈ U Σ Vᵀ. A document is then k numbers (its row of U Σ) instead of thousands, and documents that use
// words which keep company with each other come out near each other even when they share few words. A query is placed
// the same way (its TF-IDF vector times V).
//
// The decomposition is randomized (Halko, Martinsson and Tropp, 2011): A times a random matrix of k + 10 columns,
// refined by two power iterations (A Aᵀ applied, re-orthonormalised by modified Gram-Schmidt each time), gives a basis
// Q of A's column space; the small matrix QᵀA A ᵀQ is diagonalised by cyclic Jacobi rotations, which gives Σ and U = Q
// W, and V = AᵀU Σ⁻¹. The random numbers are seeded, so a folder always gives the same space.
//
// The dictionary leads: `fold` maps a term to its concept, so a term's names and synonyms (매출, 매출액, revenue,
// sales) are one column before the decomposition, and every word they keep company with is pulled toward them.
// Terms in fewer than `minDf` documents, or in more than `maxShare` of them, say little about topics and are left out;
// the dictionary's concepts are kept however common they are.
//
// The rows may be passages rather than documents (`units`): a long document's passages each a row, and rows that are
// no document's (doc -1), such as the dictionary's definitions, which take part in the decomposition and tie their
// words together. A document's vector is then the mean of its passages' rows (the rows kept as `units` too).

/**
 * @typedef {{ k: number, terms: Map<string, number>, docs: Float32Array, termVecs: Float32Array, sigma: Float64Array,
 *   fold: Map<string, string>, units?: { doc: Int32Array, rows: Float32Array } }} Lsa
 */

/** A seeded normal random number generator (xorshift32, Box-Muller). */
function normals(seed) {
  let s = seed >>> 0 || 1, spare = null;
  const u = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s + 0.5) / 4294967296; };
  return () => {
    if (spare !== null) { const v = spare; spare = null; return v; }
    const r = Math.sqrt(-2 * Math.log(u())), a = 2 * Math.PI * u();
    spare = r * Math.sin(a);
    return r * Math.cos(a);
  };
}

/** Columns of an n × l matrix (column-major) made orthonormal, in place (modified Gram-Schmidt, twice for accuracy). */
function orthonormalise(M, n, l) {
  for (let j = 0; j < l; j++) {
    const cj = j * n;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < j; i++) {
        const ci = i * n;
        let dot = 0;
        for (let r = 0; r < n; r++) dot += M[ci + r] * M[cj + r];
        for (let r = 0; r < n; r++) M[cj + r] -= dot * M[ci + r];
      }
    }
    let norm = 0;
    for (let r = 0; r < n; r++) norm += M[cj + r] * M[cj + r];
    norm = Math.sqrt(norm);
    if (norm < 1e-12) { M.fill(0, cj, cj + n); continue; }
    for (let r = 0; r < n; r++) M[cj + r] /= norm;
  }
}

/** The eigenvalues and eigenvectors of a symmetric l × l matrix (row-major), by cyclic Jacobi rotations. */
function jacobi(C, l) {
  const A = Float64Array.from(C), W = new Float64Array(l * l);
  for (let i = 0; i < l; i++) W[i * l + i] = 1;
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < l; p++) for (let q = p + 1; q < l; q++) off += A[p * l + q] * A[p * l + q];
    if (off < 1e-22) break;
    for (let p = 0; p < l; p++) {
      for (let q = p + 1; q < l; q++) {
        const apq = A[p * l + q];
        if (Math.abs(apq) < 1e-300) continue;
        const theta = (A[q * l + q] - A[p * l + p]) / (2 * apq);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < l; k++) {
          const akp = A[k * l + p], akq = A[k * l + q];
          A[k * l + p] = c * akp - s * akq;
          A[k * l + q] = s * akp + c * akq;
        }
        for (let k = 0; k < l; k++) {
          const apk = A[p * l + k], aqk = A[q * l + k];
          A[p * l + k] = c * apk - s * aqk;
          A[q * l + k] = s * apk + c * aqk;
        }
        for (let k = 0; k < l; k++) {
          const wkp = W[k * l + p], wkq = W[k * l + q];
          W[k * l + p] = c * wkp - s * wkq;
          W[k * l + q] = s * wkp + c * wkq;
        }
      }
    }
  }
  const values = Float64Array.from({ length: l }, (_v, i) => A[i * l + i]);
  return { values, vectors: W };
}

/**
 * A document's TF-IDF vector with its terms folded into their concepts (weights of one concept added), scaled to 1.
 * @param {Map<string, number>} v
 * @param {Map<string, string>} fold
 */
function folded(v, fold) {
  if (!fold.size) return v;
  const out = new Map();
  for (const [t, w] of v) { const c = fold.get(t) || t; out.set(c, (out.get(c) || 0) + w); }
  let s = 0;
  for (const w of out.values()) s += w * w;
  const norm = Math.sqrt(s) || 1;
  for (const [c, w] of out) out.set(c, w / norm);
  return out;
}

/* the most terms the space keeps, the most frequent first: past this, rare words (a book's) cost the factorisation in
   proportion and add almost nothing to the directions */
const MAX_TERMS = 20000;

/**
 * The latent space of a set of documents.
 * @param {{ n: number, vectors: Map<string, number>[] }} index the TF-IDF index
 * @param {{ k?: number, oversample?: number, power?: number, minDf?: number, maxShare?: number, maxTerms?: number,
 *   fold?: Map<string, string>, seed?: number, units?: { doc: number, vector: Map<string, number> }[] }} [o]
 *   `units`: the rows, when they are passages (each with its document, or -1 for none) rather than the documents
 * @returns {Lsa | null} null with fewer than three documents
 */
export function buildLsa(index, o = {}) {
  const docCount = index.n;
  if (docCount < 3) return null;
  const fold = o.fold || new Map();
  const units = o.units || null;
  const rows = (units ? units.map((u) => u.vector) : index.vectors).map((v) => folded(v, fold));
  const n = rows.length;
  /* the terms kept: in at least minDf documents and at most maxShare of them, the most frequent first */
  const df = new Map();
  for (const v of rows) for (const t of v.keys()) df.set(t, (df.get(t) || 0) + 1);
  const minDf = o.minDf ?? 2, maxDf = Math.max(minDf, Math.floor((o.maxShare ?? 0.5) * n));
  const concepts = new Set(fold.values());
  const kept = [...df].filter(([t, c]) => c >= minDf && (c <= maxDf || concepts.has(t))).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, o.maxTerms ?? MAX_TERMS);
  const terms = new Map(kept.map(([t], j) => [t, j]));
  const m = terms.size;
  if (m < 2) return null;
  /* A as compressed rows: for each document, its kept terms' columns and weights */
  const start = new Int32Array(n + 1), cols = [], vals = [];
  rows.forEach((v, d) => {
    for (const [t, w] of v) { const j = terms.get(t); if (j !== undefined) { cols.push(j); vals.push(w); } }
    start[d + 1] = cols.length;
  });
  const col = Int32Array.from(cols), val = Float64Array.from(vals);
  const k = Math.max(1, Math.min(o.k ?? 128, n - 1, m - 1)), l = Math.min(k + (o.oversample ?? 10), n, m);
  /* A·X (X is m × l, column-major) into n × l, and Aᵀ·Y (Y is n × l) into m × l */
  const times = (X, out) => {
    out.fill(0);
    for (let d = 0; d < n; d++) for (let p = start[d]; p < start[d + 1]; p++) { const j = col[p], w = val[p]; for (let c = 0; c < l; c++) out[c * n + d] += w * X[c * m + j]; }
    return out;
  };
  const timesT = (Y, out) => {
    out.fill(0);
    for (let d = 0; d < n; d++) for (let p = start[d]; p < start[d + 1]; p++) { const j = col[p], w = val[p]; for (let c = 0; c < l; c++) out[c * m + j] += w * Y[c * n + d]; }
    return out;
  };
  const rnd = normals(o.seed ?? 20261205);
  const omega = Float64Array.from({ length: m * l }, rnd);
  const Y = new Float64Array(n * l), Z = new Float64Array(m * l);
  times(omega, Y);
  orthonormalise(Y, n, l);
  for (let it = 0; it < (o.power ?? 2); it++) {
    timesT(Y, Z);
    orthonormalise(Z, m, l);
    times(Z, Y);
    orthonormalise(Y, n, l);
  }
  /* B = QᵀA (as Bᵀ = AᵀQ, m × l), then C = B Bᵀ (l × l) */
  timesT(Y, Z);
  const C = new Float64Array(l * l);
  for (let a = 0; a < l; a++) for (let b = a; b < l; b++) {
    let s = 0;
    for (let j = 0; j < m; j++) s += Z[a * m + j] * Z[b * m + j];
    C[a * l + b] = s;
    C[b * l + a] = s;
  }
  const { values, vectors } = jacobi(C, l);
  const order = [...values.keys()].sort((a, b) => values[b] - values[a]).slice(0, k);
  const sigma = Float64Array.from(order, (i) => Math.sqrt(Math.max(0, values[i])));
  /* documents: U Σ = Q W Σ, each row scaled to 1; terms: V = Bᵀ W Σ⁻¹ (for placing queries), rows of V Σ for words */
  const docs = new Float32Array(n * k), termVecs = new Float32Array(m * k);
  /* (with units, `docs` holds the units' rows first; the documents' come from them below) */
  order.forEach((e, c) => {
    for (let d = 0; d < n; d++) {
      let s = 0;
      for (let a = 0; a < l; a++) s += Y[a * n + d] * vectors[a * l + e];
      docs[d * k + c] = s * sigma[c];
    }
    const inv = sigma[c] > 1e-12 ? 1 / sigma[c] : 0;
    for (let j = 0; j < m; j++) {
      let s = 0;
      for (let a = 0; a < l; a++) s += Z[a * m + j] * vectors[a * l + e];
      termVecs[j * k + c] = s * inv;
    }
  });
  for (let d = 0; d < n; d++) unit(docs, d * k, k);
  if (!units) return { k, terms, docs, termVecs, sigma, fold };
  /* a document: the mean of its passages' rows, scaled to 1 */
  const byDoc = new Float32Array(docCount * k), unitDoc = Int32Array.from(units, (u) => u.doc);
  for (let r = 0; r < n; r++) { const d = unitDoc[r]; if (d >= 0) for (let c = 0; c < k; c++) byDoc[d * k + c] += docs[r * k + c]; }
  for (let d = 0; d < docCount; d++) unit(byDoc, d * k, k);
  return { k, terms, docs: byDoc, termVecs, sigma, fold, units: { doc: unitDoc, rows: docs } };
}

/** Scales a row of a flat array to length 1, in place. */
function unit(a, at, k) {
  let s = 0;
  for (let c = 0; c < k; c++) s += a[at + c] * a[at + c];
  const norm = Math.sqrt(s);
  if (norm > 0) for (let c = 0; c < k; c++) a[at + c] /= norm;
}

/**
 * A query placed in the space: its terms weighted by inverse document frequency, folded, times V. Null when none of
 * its terms is in the space.
 * @param {Lsa} lsa
 * @param {string[]} words the query's terms, as the index cuts them
 * @param {Map<string, number>} df the index's document frequencies
 * @param {number} n the number of documents
 */
export function lsaQuery(lsa, words, df, n) {
  const w = new Map();
  for (const t of words) {
    const c = lsa.fold.get(t) || t;
    if (!lsa.terms.has(c)) continue;
    w.set(c, (w.get(c) || 0) + Math.log((n + 1) / ((df.get(t) || 0) + 1)) + 1);
  }
  if (!w.size) return null;
  const q = new Float32Array(lsa.k);
  for (const [c, x] of w) { const j = lsa.terms.get(c); for (let i = 0; i < lsa.k; i++) q[i] += x * lsa.termVecs[j * lsa.k + i] * lsa.sigma[i]; }
  unit(q, 0, lsa.k);
  return q;
}

/** The documents nearest a vector of the space, by cosine, nearest first. */
export function lsaNearest(lsa, q, limit = 50, min = 0) {
  const n = lsa.docs.length / lsa.k, out = [];
  for (let d = 0; d < n; d++) {
    let s = 0;
    for (let i = 0; i < lsa.k; i++) s += q[i] * lsa.docs[d * lsa.k + i];
    if (s > min) out.push({ doc: d, score: s });
  }
  out.sort((a, b) => b.score - a.score || a.doc - b.doc);
  return out.slice(0, limit);
}

/**
 * The documents nearest a vector by their nearest passage: a document scored by the best cosine among its passages'
 * rows (with no units, as `lsaNearest`).
 */
export function lsaNearestByPassage(lsa, q, limit = 50, min = 0) {
  if (!lsa.units) return lsaNearest(lsa, q, limit, min);
  const best = new Map(), { doc, rows } = lsa.units;
  for (let r = 0; r < doc.length; r++) {
    if (doc[r] < 0) continue;
    let s = 0;
    for (let i = 0; i < lsa.k; i++) s += q[i] * rows[r * lsa.k + i];
    if (s > (best.get(doc[r]) ?? -Infinity)) best.set(doc[r], s);
  }
  return [...best].filter(([, s]) => s > min).map(([d, s]) => ({ doc: d, score: s })).sort((a, b) => b.score - a.score || a.doc - b.doc).slice(0, limit);
}

/** A document's vector, a view of the space. */
export function lsaDoc(lsa, d) {
  return lsa.docs.subarray(d * lsa.k, d * lsa.k + lsa.k);
}

/** The terms nearest a term in the space (by their rows of V Σ), for synonyms to offer. */
export function lsaNearTerms(lsa, term, limit = 10) {
  const j = lsa.terms.get(lsa.fold.get(term) || term);
  if (j === undefined) return [];
  const k = lsa.k, at = (i) => lsa.termVecs.subarray(i * k, i * k + k);
  const len = (v) => Math.sqrt(v.reduce((s, x, i) => s + (x * lsa.sigma[i]) ** 2, 0)) || 1;
  const base = at(j), lb = len(base), out = [];
  for (const [t, i] of lsa.terms) {
    if (i === j) continue;
    const v = at(i);
    let s = 0;
    for (let c = 0; c < k; c++) s += base[c] * v[c] * lsa.sigma[c] * lsa.sigma[c];
    out.push([t, s / (lb * len(v))]);
  }
  out.sort((a, b) => b[1] - a[1]);
  return out.slice(0, limit);
}

/**
 * What each of the space's strongest directions is about: the terms that weigh most on it, at either end.
 * @param {Lsa} lsa
 * @returns {{ sigma: number, plus: string[], minus: string[] }[]}
 */
export function lsaTopics(lsa, count = 8, words = 6) {
  const names = [...lsa.terms.keys()], k = lsa.k, out = [];
  for (let c = 0; c < Math.min(count, k); c++) {
    const order = names.map((t, j) => [t, lsa.termVecs[j * k + c]]).sort((a, b) => b[1] - a[1]);
    out.push({ sigma: lsa.sigma[c], plus: order.slice(0, words).map(([t]) => t), minus: order.slice(-words).reverse().map(([t]) => t) });
  }
  return out;
}

/**
 * Two rankings made one by reciprocal rank fusion (Cormack, Clarke and Büttcher, 2009): each document scores the sum
 * of 1 / (60 + its rank) over the rankings it is in.
 * @param {{ doc: number }[][]} rankings
 */
export function fuseRanks(rankings, k = 60) {
  const score = new Map();
  for (const list of rankings) list.forEach((r, i) => { score.set(r.doc, (score.get(r.doc) || 0) + 1 / (k + i + 1)); });
  return [...score].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([doc, s]) => ({ doc, score: s }));
}

/**
 * A word in the space, explained: its vector (its row of V Σ, the k numbers the space gives it), and the words nearest
 * it, each with its vector, the dot product with the word's, its length, and their cosine (the dot over the lengths).
 * `keep` leaves out words that are not words (codes, numbers).
 * @param {LSA} lsa
 * @param {string} term
 * @param {number} [limit]
 * @param {(t: string) => boolean} [keep]
 */
export function lsaExplain(lsa, term, limit = 15, keep = () => true) {
  const j = lsa.terms.get(lsa.fold.get(term) || term);
  if (j === undefined) return null;
  const k = lsa.k, vecOf = (i) => Float64Array.from(lsa.termVecs.subarray(i * k, i * k + k), (x, c) => x * lsa.sigma[c]);
  const norm = (v) => Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  const base = vecOf(j), nb = norm(base), near = [];
  for (const [t, i] of lsa.terms) {
    if (i === j || !keep(t)) continue;
    const v = vecOf(i);
    let dot = 0;
    for (let c = 0; c < k; c++) dot += base[c] * v[c];
    near.push({ term: t, vec: v, dot, norm: norm(v), cos: dot / (nb * norm(v)) });
  }
  near.sort((a, b) => b.cos - a.cos);
  return { k, rows: lsa.docs.length / k, terms: lsa.terms.size, sigma: Array.from(lsa.sigma), base: { term, vec: base, norm: nb }, near: near.slice(0, limit) };
}

/**
 * Vectors seen along their main directions: each scaled to length 1 (so that what shows is their angles), centred, and
 * projected on their `dims` main directions (by power iteration, seeded, so a set always lies the same way), the first
 * holding the most of their spread. Two give a plane, three a space; one more is a colour.
 * @param {ArrayLike<number>[]} vectors
 * @param {number} [dims]
 * @returns {number[][]}
 */
export function projectAxes(vectors, dims = 2) {
  const n = vectors.length;
  if (!n) return [];
  const k = vectors[0].length;
  const unit = vectors.map((v) => { const l = Math.sqrt(Array.from(v).reduce((s, x) => s + x * x, 0)) || 1; return Array.from(v, (x) => x / l); });
  const mean = new Array(k).fill(0);
  for (const v of unit) for (let c = 0; c < k; c++) mean[c] += v[c] / n;
  const X = unit.map((v) => v.map((x, c) => x - mean[c]));
  const axes = [];
  for (let a = 0; a < Math.min(dims, k); a++) {
    let w = Array.from({ length: k }, (_x, c) => Math.sin(c * 12.9898 + a * 78.233) + 0.5);
    for (let it = 0; it < 60; it++) {
      /* w ← Xᵀ X w, its earlier axes taken off, scaled to 1 */
      const s = X.map((r) => r.reduce((t, x, c) => t + x * w[c], 0));
      let next = new Array(k).fill(0);
      X.forEach((r, i) => { for (let c = 0; c < k; c++) next[c] += r[c] * s[i]; });
      for (const ax of axes) { const d = next.reduce((t, x, c) => t + x * ax[c], 0); next = next.map((x, c) => x - d * ax[c]); }
      const l = Math.sqrt(next.reduce((t, x) => t + x * x, 0)) || 1;
      w = next.map((x) => x / l);
    }
    axes.push(w);
  }
  return X.map((r) => axes.map((ax) => r.reduce((t, x, c) => t + x * ax[c], 0)).concat(new Array(Math.max(0, dims - axes.length)).fill(0)));
}

/** Vectors laid on a plane: their two main directions (projectAxes). */
export function project2d(vectors) {
  return projectAxes(vectors, 2);
}
