// SPDX-License-Identifier: Apache-2.0
// Prints how well each way of searching finds the evaluation set's right answers (#52):
//   node tests/eval/semantic.mjs [--docs 480]
import { Corpus } from "../../src/page/application/indexing/index.js";
import { scores, semanticCorpus } from "./semantic-corpus.mjs";

export async function evaluate(o = {}) {
  const set = semanticCorpus(o);
  const corpus = new Corpus();
  /* the rows of the space (passages, the default, or whole documents) and how a document is scored by its passages */
  if (o.units) corpus.semanticUnits = o.units;
  if (o.pool) corpus.semanticPool = o.pool;
  for (const d of set.docs) corpus.add(d.doc, d.terms);
  await corpus.build({});
  /* the documents' order after build is by path: map back to the set's indexes */
  const at = new Map(corpus.docs.map((d, i) => [d.path, i]));
  const rel = (topic) => new Set([...set.relevant(topic)].map((i) => at.get(set.docs[i].doc.path)));
  const ways = {
    "words (BM25)": (q) => corpus.search(q, 200).map((r) => r.doc),
    "meaning (LSA)": (q) => corpus.semantic(q, 200).map((r) => r.doc),
    /* the words with the dictionary's other names put in their place, as Ask does */
    "words, synonyms tried": (q) => {
      const t = set.dictionary.find((x) => [x.name, ...x.synonyms].includes(q));
      if (!corpus.fold.size || !t) return corpus.search(q, 200).map((r) => r.doc);
      const best = new Map();
      for (const name of [t.name, ...t.synonyms]) for (const r of corpus.search(name, 200)) best.set(r.doc, Math.max(best.get(r.doc) || 0, r.score));
      return [...best].sort((a, b) => b[1] - a[1]).map(([d]) => d);
    },
  };
  const run = () => {
    const out = {};
    for (const [name, f] of Object.entries(ways)) {
      const all = set.questions.map((x) => scores(f(x.q), rel(x.topic)));
      out[name] = Object.fromEntries(["recall", "mrr", "ndcg"].map((m) => [m, all.reduce((s, r) => s + r[m], 0) / all.length]));
    }
    out["words + meaning (fused)"] = (() => {
      const all = set.questions.map((x) => scores(corpus.searchFused(x.q, 200).map((r) => r.doc), rel(x.topic)));
      return Object.fromEntries(["recall", "mrr", "ndcg"].map((m) => [m, all.reduce((s, r) => s + r[m], 0) / all.length]));
    })();
    return out;
  };
  const plain = run();
  corpus.setDictionary(set.dictionary);
  const led = run();
  return { docs: set.docs.length, questions: set.questions.length, plain, led };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const at = process.argv.indexOf("--docs");
  const r = await evaluate({ docs: at >= 0 ? Number(process.argv[at + 1]) : 480 });
  console.log(`${r.docs} documents, ${r.questions} questions (R-precision, MRR, nDCG at R: R is the number of right answers)`);
  for (const [label, res] of [["without the dictionary", r.plain], ["with the dictionary", r.led]]) {
    console.log(label);
    for (const [name, m] of Object.entries(res)) console.log(`  ${name.padEnd(26)} ${m.recall.toFixed(3)}  ${m.mrr.toFixed(3)}  ${m.ndcg.toFixed(3)}`);
  }
}
