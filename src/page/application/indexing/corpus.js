// SPDX-License-Identifier: Apache-2.0
// The documents of one opened folder and what the page knows of them: the index, each document's keywords, the edges
// between related documents, and the search. Documents are added as the workers read them; `build` makes the rest once
// they are all in, a slice at a time, handing the page back between slices so it stays responsive.
//
// The dictionary leads the latent space (LSA): `setDictionary` folds each term's names and synonyms into one concept,
// and the space is made again. `semantic` finds documents by meaning, `searchFused` joins that to the words' search.

import { passagesOf } from "../../domain/document/index.js";
import { ownNames, termNames } from "../../domain/glossary/index.js";
import { buildIndex, buildLsa, fuseRanks, keywordsOf, linkEdges, lsaExplain, lsaNearest, lsaNearestByPassage, lsaNearTerms, lsaQuery, lsaTopics, similarEdges } from "../../domain/relevance/index.js";
import { hasHangul, searchDocs, searchSetup, snippetOf } from "../../domain/search/index.js";
import { sqlEdges } from "../../domain/sql/index.js";
import { hangulBigrams, isHangul, normalise, phraseCount, phrasePattern, termsOf } from "../../domain/text/index.js";
import { traceFor } from "../ports/index.js";

const meaningTrace = traceFor("meaning");

/** How near a document's vector must be to a query's to count: at least MODEL_MIN, within MODEL_SPREAD of the best. */
const MODEL_MIN = 0.8, MODEL_SPREAD = 0.06;

/** How many documents' neighbours are found between two pauses. */
const SLICE = 150;

/**
 * The query's words, cut, normalised and stemmed as the documents' terms are (3분기 is cut as the text's 분기 is).
 * When none is left (a single letter, a stop word) the query's own words are kept, for the names.
 * @param {string} query
 */
/** The most rows of the space of meaning one document gives (about 77,000 characters of passages, one each). */
const ROWS_PER_DOC = 64;

/** How a term's names weigh against its definitions when it is placed in the space by them (placeTerm): alike, as in
    the term's own row of the space. */
const PLACE_NAMES = 1;

/** Whether a name is one word as written (Order, 주문), not several (Order Date, order_date). */
const oneWord = (name) => (String(name).match(/[\p{L}\p{N}]+/gu) || []).length === 1;

export function queryWords(query) {
  const stems = termsOf(query);
  if (stems.length) return [...new Set(stems)];
  return [...new Set(normalise(query).split(/[\s,;]+/).map((w) => w.replace(/^["'(]+|[)"'.?!:]+$/g, "")).filter(Boolean))];
}

const bigramsOfTerm = (t) => (isHangul(t[0]) || isHangul(t[t.length - 1]) ? hangulBigrams(t) : []);

export class Corpus {
  constructor() {
    /** @type {import("../../domain/document/model.js").Doc[]} */
    this.docs = [];
    /** @type {string[][]} */
    this.terms = [];
    this.index = null;
    this.searcher = null;
    /** @type {import("../../domain/relevance/similar.js").Edge[]} */
    this.edges = [];
    /** @type {Map<number, { doc: number, edge: import("../../domain/relevance/similar.js").Edge }[]>} */
    this.adjacent = new Map();
    /** @type {import("../../domain/relevance/lsa.js").Lsa | null} */
    this.lsa = null;
    /** the dictionary's fold: an index term to its concept */
    this.fold = new Map();
    /** a concept to its term's name, for saying why something matched */
    this.conceptNames = new Map();
  }

  /**
   * The dictionary's terms: each term whose name or synonym is one index term is folded into its concept. The latent
   * space is made again when there is an index, unless `o.space` is false (the caller makes it, or builds the whole
   * corpus again). The space is the dictionary's own names': the standard columns a term is given (IT meta) are found
   * from the space, so they do not make it again.
   * @param {{ id: number, name: string }[]} terms
   * @param {{ space?: boolean }} [o]
   * @returns {boolean} whether the space is to be made again (made, unless `o.space` is false)
   */
  setDictionary(terms, o = {}) {
    /* the same names and definitions make the same space: a dictionary told again (its page drawn, a term's note
       edited, its standards given) does not cost the space again */
    const key = (terms || []).map((t) => `${t.id}\u0001${ownNames(t).join("\u0002")}\u0001${t.about || ""}`).join("\u0003");
    if (key === this.dictKey && (this.lsa || !this.index)) { this.dictTerms = terms || []; return false; }
    this.dictKey = key;
    /* the word pairs of the dictionary's names written in Latin letters (order date: order → date): a document's are
       found once, by one pass over its words, and a name of several words is then looked up there, not in its text */
    this.namePairs = new Map();
    this.pairSets = null;
    for (const t of terms || []) for (const name of termNames(t)) {
      if (hasHangul(name)) continue;
      const ws = termsOf(name);
      for (let i = 1; i < ws.length; i++) { if (!this.namePairs.has(ws[i - 1])) this.namePairs.set(ws[i - 1], new Set()); this.namePairs.get(ws[i - 1]).add(ws[i]); }
    }
    meaningTrace.on && meaningTrace.info("dictionary:", (terms || []).length, "terms");
    this.dictTerms = terms || [];
    this.fold = new Map();
    this.conceptNames = new Map();
    for (const t of terms || []) {
      const concept = "\u2237" + t.id;
      this.conceptNames.set(concept, t.name);
      for (const name of ownNames(t)) {
        const ws = termsOf(name);
        if (ws.length === 1 && !this.fold.has(ws[0])) this.fold.set(ws[0], concept);
      }
    }
    if (this.index && o.space !== false) this.buildSemantic();
    return true;
  }

  /** The latent space of the documents, the dictionary's concepts folded in; told to the console (trace "meaning"). */
  buildSemantic() {
    const t0 = performance.now();
    /* a dictionary's own documents (read beside the folder, `dictionary`) do not shape the space: it is made of the
       folder (and the dictionary's definitions, as rows of no document), and they are placed in it after, as a query is */
    const outside = this.docs.flatMap((d, i) => (d.dictionary ? [i] : []));
    let units = this.semanticUnits === "documents" ? null : this.semanticRows();
    if (outside.length && this.index) { const out = new Set(outside); units = (units || this.index.vectors.map((vector, doc) => ({ doc, vector }))).filter((u) => !out.has(u.doc)); }
    this.lsa = this.index ? buildLsa(this.index, { fold: this.fold, ...(units ? { units } : {}) }) : null;
    if (this.lsa) for (const d of outside) { const q = lsaQuery(this.lsa, termsOf(this.docs[d].text || ""), this.index.df, this.index.n); if (q) this.lsa.docs.set(q, d * this.lsa.k); }
    if (meaningTrace.on && this.lsa) {
      const name = (t) => this.conceptNames.get(t) || t;
      meaningTrace.info("space made in", Math.round(performance.now() - t0), "ms:", this.index.n, "documents,", this.lsa.terms.size, "terms kept,", this.lsa.k, "directions;", this.fold.size, "words folded into", new Set(this.fold.values()).size, "dictionary concepts");
      meaningTrace.info("strongest directions (σ, what weighs most at each end):", lsaTopics(this.lsa, 6, 5).map((d, i) => `#${i + 1} σ=${d.sigma.toFixed(2)} [${d.plus.map(name).join(", ")}] vs [${d.minus.map(name).join(", ")}]`).join("\n"));
    }
  }

  /**
   * The rows of the space: a document of two passages or more, each passage (its terms weighted as the index weighs a
   * document's: 1 + log tf, times idf, scaled to 1); a shorter one, itself; and each dictionary term with a definition,
   * its names and definition as a row of no document, which ties their words together.
   */
  semanticRows() {
    const { df, n } = this.index;
    const vectorOf = (terms) => {
      const counts = new Map();
      for (const t of terms) counts.set(t, (counts.get(t) || 0) + 1);
      const v = new Map();
      let sum = 0;
      for (const [t, c] of counts) { const w = (1 + Math.log(c)) * (Math.log((n + 1) / ((df.get(t) || 0) + 1)) + 1); v.set(t, w); sum += w * w; }
      const norm = Math.sqrt(sum) || 1;
      for (const [t, w] of v) v.set(t, w / norm);
      return v;
    };
    /* the documents' rows hang on the folder alone: kept from one dictionary to the next, made again by a build */
    if (this.docRows && this.docRows.index === this.index) return [...this.docRows.rows, ...this.termRows(vectorOf)];
    const rows = [];
    this.docs.forEach((_d, i) => {
      const ps = this.passages(i), before = rows.length;
      /* a long document (a book) gives at most ROWS_PER_DOC rows, each of neighbouring passages together: its passages
         one by one would make the space thousands of rows longer for one document, and slow it for every other */
      const per = Math.ceil(ps.length / ROWS_PER_DOC);
      if (ps.length >= 2) for (let k = 0; k < ps.length; k += per) { const v = vectorOf(termsOf(ps.slice(k, k + per).map((p) => p.text).join("\n"))); if (v.size) rows.push({ doc: i, vector: v }); }
      if (rows.length === before) rows.push({ doc: i, vector: this.index.vectors[i] });
    });
    this.docRows = { index: this.index, rows };
    return [...rows, ...this.termRows(vectorOf)];
  }

  /* each dictionary term with a definition, its names and definition as a row of no document */
  termRows(vectorOf) {
    return (this.dictTerms || []).filter((t) => t.about).map((t) => ({ doc: -1, vector: vectorOf(termsOf([...ownNames(t), t.about].join(" "))) }));
  }

  /** What the space says about a query, for the console: its words, the concepts they fold into, and the nearest. */
  explain(query, limit = 10) {
    const words = queryWords(query);
    const folded = words.map((w) => [w, this.fold.has(w) ? this.conceptNames.get(this.fold.get(w)) : null, this.lsa ? this.lsa.terms.has(this.fold.get(w) || w) : false]);
    const near = this.semantic(query, limit).map((r) => ({ doc: this.docs[r.doc].path, score: Number(r.score.toFixed(3)) }));
    return { words: folded.map(([w, concept, known]) => ({ word: w, concept, inSpace: known })), near };
  }

  /**
   * The documents nearest a query by meaning.
   * @param {string} query
   */
  semantic(query, limit = 50) {
    if (!this.lsa) return [];
    const t0 = performance.now(), words = queryWords(query);
    const q = lsaQuery(this.lsa, words, this.index.df, this.index.n);
    const out = q ? (this.semanticPool === "mean" ? lsaNearest : lsaNearestByPassage)(this.lsa, q, limit, 0.2) : [];
    if (meaningTrace.on) meaningTrace.info(`"${query}" → words [${words.map((w) => (this.fold.has(w) ? w + "→" + this.conceptNames.get(this.fold.get(w)) : w)).join(", ")}]: ${out.length} near in ${(performance.now() - t0).toFixed(1)} ms` + (out.length ? "; " + out.slice(0, 5).map((r) => `${this.docs[r.doc].name} ${r.score.toFixed(2)}`).join(", ") : q ? "" : " (no word of it is in the space)"));
    return out;
  }

  /**
   * A dictionary term's place in the space of meaning when no column of the space is its own (its names are not in
   * the folder's text, or not as one word): its names placed as a query and its definitions (English and Korean) as
   * another, the two weighed alike (PLACE_NAMES), the sum scaled to 1; the row of V Σ a word of the space has, so it sits among
   * them. Null when none of its words is in the space.
   * @param {any} t the term
   * @returns {Float32Array | null}
   */
  placeTerm(t) {
    if (!this.lsa || !t) return null;
    const at = (text) => (text ? lsaQuery(this.lsa, queryWords(text), this.index.df, this.index.n) : null);
    const names = at(ownNames(t).join(" ")), about = at([t.about, t.aboutKo].filter(Boolean).join(" "));
    if (!names && !about) return null;
    const v = new Float32Array(this.lsa.k);
    for (let i = 0; i < v.length; i++) v[i] = PLACE_NAMES * (names ? names[i] : 0) + (about ? about[i] : 0);
    let s = 0;
    for (let i = 0; i < v.length; i++) s += v[i] * v[i];
    if (!s) return null;
    const l = Math.sqrt(s);
    for (let i = 0; i < v.length; i++) v[i] /= l;
    return v;
  }

  /**
   * How near a word sits to a set of words in the space of meaning: the cosine of its vector and their mean's (0 when
   * either is not in the space).
   * @param {string} word
   * @param {string[]} others
   */
  closeness(word, others) {
    if (!this.lsa) return 0;
    /* a word's vector, kept for the space it was made in: the bridge asks for the same names for every column */
    if (!this.vecCache || this.vecCache.lsa !== this.lsa) this.vecCache = { lsa: this.lsa, by: new Map() };
    const by = this.vecCache.by;
    const vec = (w) => { if (!by.has(w)) by.set(w, lsaQuery(this.lsa, queryWords(w), this.index.df, this.index.n)); return by.get(w); };
    const a = vec(word);
    if (!a) return 0;
    const mean = new Float32Array(this.lsa.k);
    let n = 0;
    for (const o of others) { const v = vec(o); if (!v) continue; for (let i = 0; i < mean.length; i++) mean[i] += v[i]; n++; }
    if (!n) return 0;
    let dot = 0, len = 0;
    for (let i = 0; i < mean.length; i++) { dot += a[i] * mean[i]; len += mean[i] * mean[i]; }
    return len ? dot / Math.sqrt(len) : 0;
  }

  /**
   * A word's place in the space of meaning explained, for showing: its vector, the words nearest it with theirs and
   * their cosines, and the space's size (k directions, rows, words). Codes and numbers are left out: they are values,
   * not words.
   */
  explainNear(word, limit = 15) {
    if (!this.lsa) return null;
    const [w] = queryWords(word);
    const notValue = (t) => !/\d{3,}/.test(t) && !/^[\d.,e+-]+$/i.test(t) && t.length > 1;
    const ex = lsaExplain(this.lsa, w || word, limit, notValue);
    if (!ex) return null;
    const nameOf = (t) => this.conceptNames.get(t) || t;
    return { ...ex, base: { ...ex.base, name: nameOf(ex.base.term) }, near: ex.near.map((x) => ({ ...x, name: nameOf(x.term) })) };
  }

  /** Words near a word in the space: the folder's candidates for a term's synonyms. */
  nearWords(word, limit = 10) {
    if (!this.lsa) return [];
    const [w] = queryWords(word);
    return lsaNearTerms(this.lsa, w || word, limit).map(([t, s]) => [this.conceptNames.get(t) || t, s]);
  }

  /**
   * The words' search and the search by meaning made one (reciprocal rank fusion). A result found only by meaning is
   * marked `semantic`.
   * @param {string} query
   */
  searchFused(query, limit = 50, queryVector = null) {
    const words = this.search(query, Math.max(limit, 100)), meaning = this.semantic(query, Math.max(limit, 100));
    /* with an embedding model, its ranking too: words, LSA and the model fused (R-precision 0.780 → 0.883, tests/eval) */
    const model = queryVector ? this.nearestByVectors(queryVector, Math.max(limit, 100)) : [];
    if (!meaning.length && !model.length) return words.slice(0, limit);
    const byDoc = new Map(words.map((r) => [r.doc, r]));
    return fuseRanks([words, meaning, model].filter((x) => x.length)).slice(0, limit).map((r) => byDoc.get(r.doc) || { doc: r.doc, score: r.score, semantic: true, terms: [] });
  }

  /**
   * A document's passages' vectors from an embedding model (made in its worker, kept with the folder).
   * @param {number} d
   * @param {{ at: string, v: Float32Array }[]} list
   */
  setVectors(d, list) {
    if (!this.vectors) this.vectors = new Map();
    this.vectors.set(d, list);
  }

  /**
   * The documents nearest a query's vector, each by its nearest passage: those near the best, since a model ranks
   * every document however unlike (an e5 model's cosines of unrelated texts are near 0.75): within MODEL_SPREAD of the
   * best, and MODEL_MIN at least.
   */
  nearestByVectors(qv, limit = 50) {
    if (!this.vectors || !this.vectors.size) return [];
    const out = [];
    for (const [d, list] of this.vectors) {
      let best = -2;
      for (const { v } of list) { let s = 0; for (let i = 0; i < v.length; i++) s += qv[i] * v[i]; if (s > best) best = s; }
      out.push({ doc: d, score: best });
    }
    out.sort((a, b) => b.score - a.score || a.doc - b.doc);
    const floor = out.length ? Math.max(MODEL_MIN, out[0].score - MODEL_SPREAD) : 1;
    return out.filter((r) => r.score >= floor).slice(0, limit);
  }

  /**
   * Adds one document, with its terms, as a worker read it.
   * @param {import("../../domain/document/model.js").Doc} doc
   * @param {string[]} terms
   */
  add(doc, terms) {
    this.docs.push(doc);
    this.terms.push(terms);
  }

  /**
   * Builds the index, the search and the edges.
   * @param {{ k?: number, min?: number, pause?: () => Promise<void>, progress?: (done: number, total: number) => void }} [o]
   */
  async build(o = {}) {
    this.passageCache = new Map();
    this.textCache = null;
    this.termSets = null;
    this.pairSets = null;
    this.vectors = new Map();
    /* a stable order, whatever order the workers finished in: by path */
    const order = this.docs.map((_d, i) => i).sort((a, b) => (this.docs[a].path < this.docs[b].path ? -1 : this.docs[a].path > this.docs[b].path ? 1 : 0));
    this.docs = order.map((i) => this.docs[i]);
    this.terms = order.map((i) => this.terms[i]);
    this.index = buildIndex(this.terms);
    this.searcher = searchSetup(this.docs.map((d) => ({ name: d.name, path: d.path, title: d.meta.title || "" })), this.index, this.terms, bigramsOfTerm);
    if (o.pause) await o.pause();
    await this.relate(o);
    if (o.pause) await o.pause();
    this.buildSemantic();
  }

  /**
   * Finds the edges again, with other settings: `k` neighbours a document at similarity `min` or above.
   * @param {{ k?: number, min?: number, pause?: () => Promise<void>, progress?: (done: number, total: number) => void }} [o]
   */
  async relate(o = {}) {
    const n = this.docs.length, all = new Map();
    /** The similarity from which documents are joined, as last asked. */
    this.edgeMin = o.min ?? 0.15;
    for (let from = 0; from < n; from += SLICE) {
      for (const [key, e] of similarEdges(this.index, { k: o.k, min: o.min, from, to: from + SLICE })) if (!all.has(key)) all.set(key, e);
      if (o.progress) o.progress(Math.min(n, from + SLICE), n);
      if (o.pause) await o.pause();
    }
    /* a document's own links, and queries joined to the tables they use (domain/sql) */
    for (const e of [...linkEdges(this.docs), ...sqlEdges(this.docs)]) {
      const key = e.a + "-" + e.b;
      const was = all.get(key);
      all.set(key, was ? { ...e, why: e.why.length ? e.why : was.why, weight: Math.max(e.weight, was.weight) } : e);
    }
    this.edges = [...all.values()];
    this.adjacent = new Map();
    for (const e of this.edges) {
      for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) {
        if (!this.adjacent.has(x)) this.adjacent.set(x, []);
        this.adjacent.get(x).push({ doc: y, edge: e });
      }
    }
    for (const list of this.adjacent.values()) list.sort((p, q) => q.edge.weight - p.edge.weight || p.doc - q.doc);
  }

  /** A document's keywords, heaviest first. */
  keywords(d, k = 12) {
    return this.index ? keywordsOf(this.index, d, k) : [];
  }

  /** A document's related documents, most related first. */
  neighbours(d) {
    return this.adjacent.get(d) || [];
  }

  /** The documents' texts, in order, as the searches read them: made once after a build. */
  texts() {
    if (!this.textCache || this.textCache.length !== this.docs.length) this.textCache = this.docs.map((d) => d.text);
    return this.textCache;
  }

  /**
   * The documents a name is written in, as a phrase (`phrasePattern`): its words in order, apart or joined, no near
   * spelling and no word of it alone. A term's documents are counted so: a search's typo tolerance and its any-order
   * words would find "Order Date" in every query with ORDER BY and a date, which is right for a search box and wrong
   * for a count. The index narrows the documents to those with every word; the text decides.
   * @param {string} name
   * @returns {{ doc: number, terms: string[] }[]}
   */
  exactMatches(name) {
    if (!this.index) return [];
    const words = termsOf(name), pattern = phrasePattern(name);
    if (!words.length || !pattern) return [];
    let docs = null;
    for (const w of words) {
      const here = this.index.postings.get(w);
      if (!here) return [];
      if (!docs) docs = Array.from(here);
      else { const set = new Set(here); docs = docs.filter((d) => set.has(d)); }
      if (!docs.length) return [];
    }
    const texts = this.texts(), form = String(name).toLowerCase(), one = oneWord(name);
    return docs.filter((d) => this.phraseIn(d, pattern, one, texts, words, name)).map((doc) => ({ doc, terms: [form] }));
  }

  /**
   * Whether a name is written in one document, as `exactMatches` reads it: what the reader's 용어 tab asks of the
   * document open, without finding the name's documents across the folder.
   * @param {string} name
   * @param {number} d
   */
  exactIn(name, d) {
    if (!this.index || !this.docs[d]) return false;
    const words = termsOf(name);
    if (!words.length) return false;
    if (!this.termSets) this.termSets = new Map();
    let set = this.termSets.get(d);
    if (!set) { set = new Set(this.terms[d]); this.termSets.set(d, set); }
    if (!words.every((w) => set.has(w))) return false;
    const pattern = phrasePattern(name);
    return !!pattern && this.phraseIn(d, pattern, oneWord(name), this.texts(), words, name);
  }

  /* the text decides, but for a name of one word in a document that is not a query: the index holding the word is
     enough there (the text is read only to tell a query's ORDER BY from a name), and the text is not read at all */
  phraseIn(d, pattern, one, texts, words, name) {
    const query = this.docs[d].family === "sql";
    if (one && !query) return true;
    if (!query && words && words.length > 1 && !hasHangul(name)) {
      const pairs = this.pairsOf(d);
      if (pairs) {
        let known = true, all = true;
        for (let i = 1; i < words.length && known; i++) {
          if (!(this.namePairs.get(words[i - 1]) || new Set()).has(words[i])) known = false;
          else if (!pairs.has(words[i - 1] + "\u0001" + words[i])) all = false;
        }
        if (known) return all;
      }
    }
    return phraseCount(texts[d], pattern, 1) > 0;
  }

  /* the dictionary's name pairs one document holds, its words next to each other: found by one pass over its words */
  pairsOf(d) {
    if (!this.namePairs || !this.namePairs.size || !this.terms[d]) return null;
    if (!this.pairSets) this.pairSets = new Map();
    let set = this.pairSets.get(d);
    if (!set) {
      set = new Set();
      const ts = this.terms[d];
      for (let i = 1; i < ts.length; i++) { const next = this.namePairs.get(ts[i - 1]); if (next && next.has(ts[i])) set.add(ts[i - 1] + "\u0001" + ts[i]); }
      this.pairSets.set(d, set);
    }
    return set;
  }

  /**
   * The documents that match a query and the words matched in each, without the passage and snippet a search result
   * shows: for counting and lighting documents (a term's documents, a keyword's), where finding each document's best
   * passage would cost far more than the match.
   * @param {string} query
   * @param {number} [limit]
   * @returns {{ doc: number, terms: string[] }[]}
   */
  matches(query, limit = 50) {
    if (!this.searcher) return [];
    return searchDocs(this.searcher, query, { texts: this.texts(), limit, words: queryWords, snippets: false });
  }

  /**
   * Searches names and contents.
   * @param {string} query
   * @param {number} [limit]
   */
  search(query, limit = 50) {
    if (!this.searcher) return [];
    const out = searchDocs(this.searcher, query, { texts: this.texts(), limit, words: queryWords });
    /* each result answers with its passage that holds the most of what matched, and that passage's place */
    for (const r of out) {
      const best = bestPassage(this.passages(r.doc), r.terms);
      if (!best) continue;
      r.passage = { at: best.at, place: best.place };
      const snip = snippetOf(best.text, r.terms);
      if (snip) r.snippet = snip;
    }
    return out;
  }

  /**
   * A document's passages (domain/document/passages.js), made when first asked for and kept until the next build.
   * @param {number} d
   */
  passages(d) {
    if (!this.passageCache) this.passageCache = new Map();
    let p = this.passageCache.get(d);
    if (!p) { p = passagesOf(this.docs[d]); this.passageCache.set(d, p); }
    return p;
  }
}

/** The passage holding the most occurrences of the terms; null when none holds one. */
function bestPassage(passages, terms) {
  let best = null, most = 0;
  for (const p of passages) {
    const lc = p.text.toLowerCase();
    let n = 0;
    for (const t of terms) for (let at = lc.indexOf(t); at >= 0 && n < 1000; at = lc.indexOf(t, at + t.length)) n++;
    if (n > most) { most = n; best = p; }
  }
  return best;
}
