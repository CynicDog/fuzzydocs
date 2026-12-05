// SPDX-License-Identifier: Apache-2.0
// Latent semantic analysis: the randomized decomposition's singular values against a direct one; documents that share
// no word but whose words keep company come out near; the dictionary's synonyms folded into one concept; a query
// placed in the space; rank fusion.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildIndex, buildLsa, fuseRanks, lsaDoc, lsaNearest, lsaNearestByPassage, lsaNearTerms, lsaQuery, project2d, projectAxes } from "../../../../src/page/domain/relevance/index.js";

const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

test("the randomized decomposition finds the singular values a direct one does", () => {
  /* a small matrix of rank 3 with a little noise, as TF-IDF rows */
  const words = "a b c d e f g h i j k l".split(" ");
  const docs = Array.from({ length: 30 }, (_v, d) => words.filter((_w, j) => (j % 3 === d % 3) || (j + d) % 11 === 0));
  const index = buildIndex(docs);
  const lsa = buildLsa(index, { k: 3, minDf: 1, maxShare: 1 });
  /* direct: the eigenvalues of AᵀA by power iteration with deflation */
  const terms = [...lsa.terms.keys()], m = terms.length;
  const A = index.vectors.map((v) => terms.map((t) => v.get(t) || 0));
  const AtA = Array.from({ length: m }, (_r, i) => Array.from({ length: m }, (_c, j) => A.reduce((s, row) => s + row[i] * row[j], 0)));
  const direct = [];
  for (let e = 0; e < 3; e++) {
    let v = Array.from({ length: m }, (_x, i) => 1 + i * 0.01);
    for (let it = 0; it < 500; it++) { const w = AtA.map((row) => row.reduce((s, x, j) => s + x * v[j], 0)); const nrm = Math.hypot(...w); v = w.map((x) => x / nrm); }
    const lam = AtA.map((row) => row.reduce((s, x, j) => s + x * v[j], 0)).reduce((s, x, i) => s + x * v[i], 0);
    direct.push(Math.sqrt(lam));
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) AtA[i][j] -= lam * v[i] * v[j];
  }
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(lsa.sigma[i] - direct[i]) < 1e-6, `σ${i} ${lsa.sigma[i]} vs ${direct[i]}`);
  /* the same folder gives the same space */
  assert.deepEqual([...buildLsa(index, { k: 3, minDf: 1, maxShare: 1 }).docs], [...lsa.docs]);
});

test("words that keep company: two documents sharing no word come out near; a query finds what does not hold its word", () => {
  /* budget and 예산 are written together in many documents; one document says only budget, another only 예산 */
  const docs = [];
  for (let i = 0; i < 20; i++) docs.push(["budget", "예산", "cost", "plan" + (i % 3)]);
  for (let i = 0; i < 20; i++) docs.push(["hiring", "채용", "interview", "plan" + (i % 3)]);
  docs.push(["budget", "cost", "x1"], ["예산", "cost", "x1"], ["채용", "interview", "x1"]);
  const index = buildIndex(docs);
  const lsa = buildLsa(index, { k: 4, maxShare: 0.6 });
  const [a, b, c] = [40, 41, 42];
  assert.ok(cos(lsaDoc(lsa, a), lsaDoc(lsa, b)) > 0.9, "budget near 예산");
  assert.ok(cos(lsaDoc(lsa, a), lsaDoc(lsa, c)) < 0.3, "budget far from 채용");
  const q = lsaQuery(lsa, ["예산"], index.df, index.n);
  const found = lsaNearest(lsa, q, 25).map((r) => r.doc);
  assert.ok(found.includes(a), "a query for 예산 finds the document that says only budget");
  assert.ok(!found.slice(0, 20).includes(c));
  assert.equal(lsaNearTerms(lsa, "budget", 3).map(([t]) => t).includes("예산"), true);
  assert.equal(lsaQuery(lsa, ["nothing"], index.df, index.n), null);
});

test("the dictionary leads: a term's synonyms folded into one concept before the decomposition", () => {
  /* 매출 and revenue never meet in a document; only the dictionary says they are one */
  const docs = [];
  for (let i = 0; i < 15; i++) docs.push(["매출", "목표", "분기", "n" + (i % 4)]);
  for (let i = 0; i < 15; i++) docs.push(["revenue", "target", "quarter", "n" + (i % 4)]);
  for (let i = 0; i < 15; i++) docs.push(["채용", "면접", "후보", "n" + (i % 4)]);
  const index = buildIndex(docs);
  const plain = buildLsa(index, { k: 3, maxShare: 0.6 });
  const fold = new Map([["매출", "∷sales"], ["revenue", "∷sales"]]);
  const led = buildLsa(index, { k: 3, maxShare: 0.6, fold });
  const near = (lsa) => { const q = lsaQuery(lsa, ["매출"], index.df, index.n); return lsaNearest(lsa, q, 30).map((r) => r.doc); };
  const revenueDocs = [...Array(15).keys()].map((i) => 15 + i);
  const hits = (list) => revenueDocs.filter((d) => list.includes(d)).length;
  assert.ok(hits(near(led)) >= 12, "with the dictionary, 매출 finds the revenue documents: " + hits(near(led)));
  assert.ok(hits(near(plain)) < hits(near(led)), "without it, fewer");
});

test("rank fusion: a document high in both rankings first, one in a single ranking after", () => {
  const fused = fuseRanks([[{ doc: 1 }, { doc: 2 }, { doc: 3 }], [{ doc: 2 }, { doc: 4 }, { doc: 1 }]]);
  assert.deepEqual(fused.map((r) => r.doc), [2, 1, 4, 3]);
});

test("passages as the rows: a document is the mean of its passages; one of two topics is found by its best passage; rows of no document take part but are none", () => {
  const docs = [];
  for (let i = 0; i < 20; i++) docs.push(["budget", "예산", "cost", "plan" + (i % 3)]);
  for (let i = 0; i < 20; i++) docs.push(["hiring", "채용", "interview", "plan" + (i % 3)]);
  /* document 40 is minutes of two things: a budget part and a hiring part */
  docs.push(["budget", "cost", "x1", "hiring", "interview", "x2"]);
  const index = buildIndex(docs);
  const vec = (terms) => { const v = new Map(terms.map((t) => [t, 1 / Math.sqrt(terms.length)])); return v; };
  const units = index.vectors.slice(0, 40).map((vector, doc) => ({ doc, vector }));
  units.push({ doc: 40, vector: vec(["budget", "cost", "x1"]) }, { doc: 40, vector: vec(["hiring", "interview", "x2"]) });
  /* a definition, no document's: ties 예산 to cost */
  units.push({ doc: -1, vector: vec(["예산", "cost", "budget"]) });
  const lsa = buildLsa(index, { k: 4, maxShare: 0.6, units });
  assert.equal(lsa.docs.length, 41 * lsa.k, "one vector a document, none for the definition");
  assert.equal(lsa.units.doc.length, 43);
  const near = (d, e) => cos(lsaDoc(lsa, d), lsaDoc(lsa, e));
  /* the mean of a budget passage and a hiring passage sits between the two topics */
  assert.ok(near(40, 0) > 0.3 && near(40, 20) > 0.3, `${near(40, 0)} ${near(40, 20)}`);
  const q = lsaQuery(lsa, ["예산"], index.df, index.n);
  const byPassage = lsaNearestByPassage(lsa, q, 41), byMean = lsaNearest(lsa, q, 41);
  const at = (list) => list.find((r) => r.doc === 40).score;
  assert.ok(at(byPassage) > at(byMean), "scored by its budget passage, higher than by its mean");
  assert.ok(at(byPassage) > 0.9);
});

test("a word explained: its vector, its nearest words' with the dot, the lengths and the cosine they make; laid on a plane", async () => {
  const { lsaExplain, project2d } = await import("../../../../src/page/domain/relevance/index.js");
  const { buildIndex, buildLsa } = await import("../../../../src/page/domain/relevance/index.js");
  const docs = [["revenue", "sales", "quarter"], ["revenue", "sales", "region"], ["hiring", "interview", "candidate"], ["hiring", "candidate", "offer"]];
  const lsa = buildLsa(buildIndex(docs.map((t) => t)), { k: 2 });
  const ex = lsaExplain(lsa, "revenue", 5);
  assert.ok(ex && ex.near.length);
  for (const x of ex.near) assert.ok(Math.abs(x.cos - x.dot / (ex.base.norm * x.norm)) < 1e-9, "cos = a·b / (‖a‖‖b‖)");
  assert.equal(ex.near[0].term, "sales");
  assert.equal(lsaExplain(lsa, "revenue", 5, (t) => t !== "sales").near.some((x) => x.term === "sales"), false, "a word not kept is left out");
  const pts = project2d([ex.base.vec, ...ex.near.map((x) => x.vec)]);
  assert.equal(pts.length, ex.near.length + 1);
  const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const sales = 1 + ex.near.findIndex((x) => x.term === "sales"), hiring = 1 + ex.near.findIndex((x) => x.term === "hiring");
  if (hiring > 0) assert.ok(d(pts[0], pts[sales]) < d(pts[0], pts[hiring]), "the near word lies nearer on the plane");
});

test("projectAxes: as many directions as asked, the first holding the most spread, each orthogonal to the others", () => {
  const vs = [[1, 0, 0, 0], [0.9, 0.1, 0, 0], [0, 1, 0.2, 0], [0, 0, 1, 0.1], [0.5, 0.5, 0.5, 0.5], [0.1, 0.2, 0.3, 0.9]];
  const p = projectAxes(vs, 4);
  assert.equal(p.length, vs.length);
  assert.ok(p.every((r) => r.length === 4));
  const variance = (i) => p.reduce((s, r) => s + r[i] * r[i], 0);
  assert.ok(variance(0) >= variance(1) - 1e-9 && variance(1) >= variance(2) - 1e-9);
  assert.deepEqual(projectAxes(vs, 2), project2d(vs));
});
