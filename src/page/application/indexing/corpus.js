// SPDX-License-Identifier: Apache-2.0
// The documents of one opened folder and what the page knows of them: the index, each document's keywords, the edges
// between related documents, and the search. Documents are added as the workers read them; `build` makes the rest once
// they are all in, a slice at a time, handing the page back between slices so it stays responsive.

import { buildIndex, keywordsOf, linkEdges, similarEdges } from "../../domain/relevance/index.js";
import { searchDocs, searchSetup } from "../../domain/search/index.js";
import { hangulBigrams, isHangul, normalise, termsOf } from "../../domain/text/index.js";

/** How many documents' neighbours are found between two pauses. */
const SLICE = 150;

/**
 * The query's words, cut, normalised and stemmed as the documents' terms are (3분기 is cut as the text's 분기 is).
 * When none is left (a single letter, a stop word) the query's own words are kept, for the names.
 * @param {string} query
 */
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
   * Puts a document in, in place of the one at its path when there is one (a note written again), before `build`.
   * @param {import("../../domain/document/model.js").Doc} doc
   * @param {string[]} terms
   */
  replace(doc, terms) {
    const at = this.docs.findIndex((d) => d.path === doc.path);
    if (at < 0) this.add(doc, terms);
    else {
      this.docs[at] = doc;
      this.terms[at] = terms;
    }
  }

  /**
   * Builds the index, the search and the edges.
   * @param {{ k?: number, min?: number, pause?: () => Promise<void>, progress?: (done: number, total: number) => void }} [o]
   */
  async build(o = {}) {
    /* a stable order, whatever order the workers finished in: by path */
    const order = this.docs.map((_d, i) => i).sort((a, b) => (this.docs[a].path < this.docs[b].path ? -1 : this.docs[a].path > this.docs[b].path ? 1 : 0));
    this.docs = order.map((i) => this.docs[i]);
    this.terms = order.map((i) => this.terms[i]);
    this.index = buildIndex(this.terms);
    this.searcher = searchSetup(this.docs.map((d) => ({ name: d.name, path: d.path, title: d.meta.title || "" })), this.index, this.terms, bigramsOfTerm);
    if (o.pause) await o.pause();
    await this.relate(o);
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
    for (const e of linkEdges(this.docs)) {
      const key = e.a + "-" + e.b;
      const was = all.get(key);
      all.set(key, was ? { ...e, why: was.why, weight: Math.max(1, was.weight) } : e);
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

  /**
   * Searches names and contents.
   * @param {string} query
   * @param {number} [limit]
   */
  search(query, limit = 50) {
    if (!this.searcher) return [];
    return searchDocs(this.searcher, query, { texts: this.docs.map((d) => d.text), limit, words: queryWords });
  }
}
