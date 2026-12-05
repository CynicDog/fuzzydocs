// SPDX-License-Identifier: Apache-2.0
// The embedding model measured on the meaning evaluation set (#52, #60), against the words (BM25) and meaning by LSA
// with the dictionary: R-precision, MRR and nDCG for the model's cosine alone and fused with BM25 (reciprocal rank
// fusion), and the time to embed. Needs the model's folder:
//   FUZZYDOCS_MODEL=/path/to/multilingual-e5-small node tests/eval/embedding.mjs [--docs 480] [--mixed 0.5]
import { readFileSync } from "node:fs";
import path from "node:path";
import { Corpus } from "../../src/page/application/indexing/index.js";
import { loadModel } from "../../src/page/infrastructure/model/index.js";
import { scores, semanticCorpus } from "./semantic-corpus.mjs";

export async function evaluateEmbedding(o = {}) {
  const dir = o.model || process.env.FUZZYDOCS_MODEL;
  const buf = readFileSync(path.join(dir, "model.safetensors"));
  const model = loadModel({ weights: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), tokenizer: JSON.parse(readFileSync(path.join(dir, "tokenizer.json"), "utf8")), config: JSON.parse(readFileSync(path.join(dir, "config.json"), "utf8")) });
  const set = semanticCorpus({ docs: o.docs ?? 480, mixed: o.mixed ?? 0 });
  const corpus = new Corpus();
  for (const d of set.docs) corpus.add(d.doc, d.terms);
  await corpus.build({});
  corpus.setDictionary(set.dictionary);
  const at = new Map(corpus.docs.map((d, i) => [d.path, i]));
  const rel = (topic) => new Set([...set.relevant(topic)].map((i) => at.get(set.docs[i].doc.path)));
  /* each document embedded as its passages, scored by its nearest passage, as the page does */
  const t0 = performance.now();
  const rows = [];
  corpus.docs.forEach((_d, i) => { const ps = corpus.passages(i); for (const p of ps.length ? ps : [{ text: corpus.docs[i].text }]) rows.push({ doc: i, v: model.embed(p.text, "passage") }); });
  const perPassage = (performance.now() - t0) / rows.length;
  /* the vectors given to the corpus, and searched as the page searches them */
  const byDoc = new Map();
  for (const r of rows) { if (!byDoc.has(r.doc)) byDoc.set(r.doc, []); byDoc.get(r.doc).push({ at: "", v: r.v }); }
  for (const [d, list] of byDoc) corpus.setVectors(d, list);
  const qvs = new Map(set.questions.map((x) => [x.q, model.embed(x.q, "query")]));
  const ways = {
    "words (BM25)": (q) => corpus.search(q, 300),
    "meaning (LSA, dictionary)": (q) => corpus.semantic(q, 300),
    "model (e5), near the best": (q) => corpus.nearestByVectors(qvs.get(q), 300),
    "words + LSA (the page without a model)": (q) => corpus.searchFused(q, 300),
    "words + LSA + model (the page with one)": (q) => corpus.searchFused(q, 300, qvs.get(q)),
  };
  const out = {};
  for (const [name, f] of Object.entries(ways)) {
    const all = set.questions.map((x) => scores(f(x.q).map((r) => r.doc), rel(x.topic)));
    out[name] = Object.fromEntries(["recall", "mrr", "ndcg"].map((m) => [m, all.reduce((s, r) => s + r[m], 0) / all.length]));
  }
  return { docs: corpus.docs.length, passages: rows.length, msPerPassage: perPassage, fast: model.fast, results: out };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (f, d) => { const i = process.argv.indexOf(f); return i >= 0 ? Number(process.argv[i + 1]) : d; };
  const r = await evaluateEmbedding({ docs: arg("--docs", 480), mixed: arg("--mixed", 0) });
  console.log(`${r.docs} documents, ${r.passages} passages embedded at ${r.msPerPassage.toFixed(1)} ms each (WebAssembly kernel: ${r.fast})`);
  for (const [k, v] of Object.entries(r.results)) console.log(`  ${k.padEnd(40)} R-precision ${v.recall.toFixed(3)}  MRR ${v.mrr.toFixed(3)}  nDCG ${v.ndcg.toFixed(3)}`);
}
