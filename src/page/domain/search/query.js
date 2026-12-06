// SPDX-License-Identifier: Apache-2.0
// The search over documents' names and contents.
//
// 1. Each word of the query is matched against the vocabulary of the documents, not against their text: the word
//    itself, the terms it begins (budg finds budget), the terms it is a tight subsequence of (fzf's scoring, ./fuzzy.js)
//    and, for a word of five letters or more, the terms one typo away (budjet finds budget). Each match keeps a weight,
//    1 for the word itself and less for the rest. A Korean word is read as it is typed (./korean.js): a typo is counted
//    by letters (jamo), the vowels people mix up at half (메출 finds 매출); initial consonants alone find the words
//    they start (ㅁㅊ finds 매출); a word typed in the other keyboard layout is read in this one (aocnf finds 매출).
// 2. The documents holding those terms are scored by BM25 (Robertson and Zaragoza's Okapi BM25, k1 = 1.2, b = 0.75),
//    each term's score times its weight. A Korean word the folder does not hold, and its vocabulary cannot cut (4.), is
//    also looked up by its two-syllable pieces, at half weight.
// 3. The file's name, its folder and its title are matched by fzf's scoring too, and a match there counts for more than
//    one in the content: a person who remembers a file's name is looking for that file.
//
// 4. Korean compounds are one whether spaced or not: a query word the vocabulary does not hold as it is is cut at the
//    words it does (매출보고서 → 매출 + 보고서), and a document holding every piece matches it; query words next to
//    each other are joined (매출 보고서 → 매출보고서), and a document holding the joined word matches them all; and a
//    word finds the compounds of the folder it is a piece of (보고서 finds 월간보고서).
//
// Every word of the query must match, in the name or the content. Each result carries a line of the document with the
// matched words marked.

import { BM25_B, BM25_K1, bm25 } from "./bm25.js";
import { FZ_TYPO_MIN, fuzzyEntry, fuzzyOneEdit, fuzzyScore, fuzzySearch } from "./fuzzy.js";
import { chosungOf, compatJamo, hasHangul, isChosung, jamoDistance, jamoOf, koreanEdits, splitCompound, syllablesOf, toHangul, toQwerty, unshiftedKey } from "./korean.js";

const EXPAND_MAX = 12;
const BIGRAM_WEIGHT = 0.5;
const NAME_WEIGHT = 6;
/* a compound found by its pieces, or spaced words found written as one: a little under the word itself */
const COMPOUND_WEIGHT = 0.8;

/**
 * What the search needs, made once after the index: the vocabulary sorted and by first character, the Korean pieces'
 * postings and the names' entries.
 * @param {{ name: string, path: string, title?: string }[]} docs
 * @param {import("../relevance/index-build.js").Index} index
 * @param {string[][]} terms each document's terms
 * @param {(t: string) => string[]} bigramsOf a term's two-syllable pieces
 */
export function searchSetup(docs, index, terms, bigramsOf) {
  const vocab = [...index.df.keys()].sort();
  const byFirst = new Map();
  for (const t of vocab) {
    const c = t[0];
    if (!byFirst.has(c)) byFirst.set(c, []);
    byFirst.get(c).push(t);
  }
  const bigram = new Map(), bigramLengths = new Int32Array(docs.length);
  terms.forEach((list, d) => {
    for (const t of list) {
      for (const g of bigramsOf(t)) {
        if (!bigram.has(g)) bigram.set(g, new Map());
        const m = bigram.get(g);
        m.set(d, (m.get(d) || 0) + 1);
        bigramLengths[d]++;
      }
    }
  });
  const avgBigrams = docs.length ? bigramLengths.reduce((a, b) => a + b, 0) / docs.length : 0;
  const names = docs.map((d, i) => fuzzyEntry(i, [d.name, d.title || "", d.path]));
  /* the Korean words of the vocabulary, with their letters, syllables and initial consonants, for typos and 초성 */
  const korean = vocab.filter(hasHangul).map((t) => ({ t, jamo: jamoOf(t), syllables: syllablesOf(t), chosung: chosungOf(t) }));
  /* the folder's compounds, by the words they are made of: 월간보고서 under 월간 and 보고서 */
  const compounds = new Map();
  const has = (p) => index.df.has(p);
  for (const w of korean) {
    const parts = splitCompound(w.t, has);
    if (!parts) continue;
    for (const p of new Set(parts)) {
      if (!compounds.has(p)) compounds.set(p, []);
      compounds.get(p).push(w.t);
    }
  }
  return { index, vocab, byFirst, bigram, bigramLengths, avgBigrams, names, bigramsOf, korean, compounds };
}

/** The first index in sorted `list` whose item is not less than `key`. */
function lowerBound(list, key) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] < key) lo = mid + 1; else hi = mid; }
  return lo;
}

/**
 * The vocabulary's terms a query word stands for, each with a weight from 0 to 1, best first.
 * @param {ReturnType<typeof searchSetup>} s
 * @param {string} q a normalised query word
 * @param {boolean} [layouts] whether a word typed in the other keyboard layout is read in this one (once, not back)
 * @returns {[string, number][]}
 */
export function expandWord(s, q, layouts = true) {
  const found = new Map();
  const put = (t, w) => { if ((found.get(t) || 0) < w) found.set(t, w); };
  if (s.index.df.has(q)) put(q, 1);
  for (let i = lowerBound(s.vocab, q); i < s.vocab.length && s.vocab[i].startsWith(q) && found.size < 60; i++) put(s.vocab[i], 0.85 * Math.sqrt(q.length / s.vocab[i].length));
  if (q.length >= 3) {
    const exact = fuzzyScore(q, q).score;
    for (const t of s.byFirst.get(q[0]) || []) {
      if (t.length > q.length * 3 || found.has(t)) continue;
      const m = fuzzyScore(q, t);
      if (!m) continue;
      const spread = m.positions[m.positions.length - 1] - m.positions[0] + 1;
      if (spread > q.length * 2 + 2) continue;
      put(t, Math.min(0.75, 0.75 * (m.score / exact)));
    }
  }
  if (q.length >= FZ_TYPO_MIN) {
    for (const t of s.vocab) {
      if (t.length < q.length - 1 || found.has(t)) continue;
      if (fuzzyOneEdit(q, t) || (t.length > q.length && fuzzyOneEdit(q, t.slice(0, q.length)))) put(t, 0.55);
    }
  }
  /* Korean, as typed: a typo counted by letters (the vowels mixed up at half), the word or the start of a longer one */
  const syl = syllablesOf(q);
  if (syl >= 2 && s.korean) {
    /* a word the folder holds as typed is taken at its word: one letter off at most, not two */
    const max = s.index.df.has(q) ? Math.min(1, koreanEdits(syl)) : koreanEdits(syl), qj = jamoOf(q);
    for (const w of s.korean) {
      if (found.has(w.t) || w.syllables < syl - 1) continue;
      let d = w.syllables <= syl + 1 ? jamoDistance(qj, w.jamo, max) : max + 1;
      let weight = 0.6;
      if (d > max && w.syllables > syl) { d = jamoDistance(qj, jamoOf([...w.t].slice(0, syl).join("")), max); weight = 0.45; }
      if (d <= max) put(w.t, weight - 0.15 * d);
    }
  }
  /* a piece of the folder's compounds: the compounds it is in (보고서 finds 월간보고서) */
  for (const t of (s.compounds && s.compounds.get(q)) || []) put(t, 0.7);
  /* initial consonants alone: the words whose syllables start with them */
  const typed = compatJamo(q);
  if (isChosung(typed) && s.korean) {
    for (const w of s.korean) if (w.chosung.startsWith(typed)) put(w.t, 0.6 * Math.sqrt(typed.length / w.syllables));
  }
  /* typed in the other keyboard layout: read in this one, and what that finds, a little lower */
  if (layouts && (!found.size || [...found.values()].every((w) => w < 1))) {
    const other = /^[a-z]+$/.test(q) ? toHangul(q) : hasHangul(typed) || /^[ㄱ-ㅣ]+$/.test(typed) ? toQwerty(typed) : "";
    if (other && other !== q) for (const [t, w] of expandWord(s, other, false)) if (w >= 0.85) put(t, 0.8 * w);
    /* typed in English mode, Shift is lost to lower case: the words with the same keys, Shift aside, or starting so */
    if (other && /^[a-z]+$/.test(q) && s.korean) {
      const key = unshiftedKey(jamoOf(other));
      for (const w of s.korean) {
        if (!w.unshifted) w.unshifted = unshiftedKey(w.jamo);
        const wk = w.unshifted;
        if (wk === key) put(w.t, 0.8);
        else if (wk.startsWith(key) && key.length >= 4) put(w.t, 0.8 * 0.85 * Math.sqrt(key.length / wk.length));
      }
    }
  }
  return [...found].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, EXPAND_MAX);
}

/**
 * Searches.
 * @param {ReturnType<typeof searchSetup>} s
 * @param {string} query
 * @param {{ texts: string[], limit?: number, words: (q: string) => string[], snippets?: boolean }} o
 *   `texts` the documents' text, for the snippets; `words` cuts the query into normalised words (stemmed); `snippets`
 *   false leaves them out, for a caller that only counts or lights the documents
 * @returns {{ doc: number, score: number, positions: number[], field: number, terms: string[], snippet: { text: string, marks: [number, number][] } | null }[]}
 */
export function searchDocs(s, query, o) {
  const words = o.words(query);
  if (!words.length) return [];
  const { index } = s;
  const n = index.n;
  const content = new Float64Array(n);
  const matchedWords = new Map(), matchedTerms = new Map();
  const mark = (d, wi, term) => {
    if (!matchedWords.has(d)) matchedWords.set(d, new Set());
    matchedWords.get(d).add(wi);
    if (term) {
      if (!matchedTerms.has(d)) matchedTerms.set(d, new Set());
      matchedTerms.get(d).add(term);
    }
  };
  words.forEach((q, wi) => {
    for (const [t, w] of expandWord(s, q)) {
      const docs = index.postings.get(t), tfs = index.tf.get(t), df = docs.length;
      for (let i = 0; i < docs.length; i++) {
        const d = docs[i];
        content[d] += w * bm25(tfs[i], df, n, index.lengths[d], index.avgLength, BM25_K1, BM25_B);
        mark(d, wi, t);
      }
    }
    /* a compound the folder writes apart: every piece in the document (매출보고서 finds 매출 보고서) */
    const parts = s.compounds ? splitCompound(q, (p) => index.df.has(p)) : null;
    if (parts) {
      let docsOf = null;
      for (const p of parts) {
        const here = new Set(index.postings.get(p));
        docsOf = docsOf ? new Set([...docsOf].filter((d) => here.has(d))) : here;
      }
      for (const p of parts) {
        const docs = index.postings.get(p), tfs = index.tf.get(p);
        for (let i = 0; i < docs.length; i++) {
          if (!docsOf.has(docs[i])) continue;
          content[docs[i]] += COMPOUND_WEIGHT * bm25(tfs[i], docs.length, n, index.lengths[docs[i]], index.avgLength, BM25_K1, BM25_B);
          mark(docs[i], wi, p);
        }
      }
    }
    /* the two-syllable pieces, only for a word the folder does not hold and the vocabulary could not cut: they are
       looser than its words (회의록's piece 회의 is in every minute's heading) */
    for (const g of q.length >= 2 && !parts && !index.df.has(q) ? s.bigramsOf(q) : []) {
      const m = s.bigram.get(g);
      if (!m) continue;
      for (const [d, tf] of m) {
        content[d] += BIGRAM_WEIGHT * bm25(tf, m.size, n, s.bigramLengths[d], s.avgBigrams, BM25_K1, BM25_B);
        mark(d, wi, g);
      }
    }
  });
  /* Korean words next to each other, joined: 매출 보고서 finds 매출보고서; a document holding the joined word (or a
     compound it begins) matches every word joined */
  for (let i = 0; i < words.length; i++) {
    if (!hasHangul(words[i])) continue;
    let joined = words[i];
    for (let j = i + 1; j < words.length && j < i + 4 && hasHangul(words[j]); j++) {
      joined += words[j];
      const found = [];
      if (index.df.has(joined)) found.push([joined, 1]);
      for (let k = lowerBound(s.vocab, joined); k < s.vocab.length && s.vocab[k].startsWith(joined) && found.length < 12; k++) if (s.vocab[k] !== joined) found.push([s.vocab[k], 0.85 * Math.sqrt(joined.length / s.vocab[k].length)]);
      for (const [t, w] of found) {
        const docs = index.postings.get(t), tfs = index.tf.get(t);
        for (let x = 0; x < docs.length; x++) {
          content[docs[x]] += COMPOUND_WEIGHT * w * (j - i + 1) * bm25(tfs[x], docs.length, n, index.lengths[docs[x]], index.avgLength, BM25_K1, BM25_B);
          for (let wi = i; wi <= j; wi++) mark(docs[x], wi, t);
        }
      }
    }
  }
  const byName = new Map();
  words.forEach((q, wi) => {
    for (const r of fuzzySearch(q, s.names)) {
      const prev = byName.get(r.item) || { score: 0, positions: [], field: -1 };
      byName.set(r.item, { score: prev.score + r.score / (16 * q.length + 48), positions: wi === 0 ? r.positions : prev.positions, field: wi === 0 ? r.field : prev.field });
      mark(r.item, wi, "");
    }
  });
  const out = [];
  for (const [d, set] of matchedWords) {
    if (set.size < words.length) continue;
    const name = byName.get(d);
    const terms = [...(matchedTerms.get(d) || [])];
    out.push({ doc: d, score: content[d] + (name ? NAME_WEIGHT * name.score : 0), positions: name ? name.positions : [], field: name ? name.field : -1, terms, snippet: null });
  }
  out.sort((a, b) => b.score - a.score || a.doc - b.doc);
  const limited = o.limit ? out.slice(0, o.limit) : out;
  if (o.snippets !== false) for (const r of limited) r.snippet = snippetOf(o.texts[r.doc] || "", r.terms);
  return limited;
}

/**
 * The line of a text that holds the most of the terms, cut to about 160 characters around the first, with each
 * occurrence marked as [start, end) in the cut text.
 * @param {string} text
 * @param {string[]} terms
 */
export function snippetOf(text, terms) {
  if (!text || !terms.length) return null;
  const lc = text.toLowerCase();
  let best = null;
  let start = 0;
  while (start <= text.length) {
    let end = lc.indexOf("\n", start);
    if (end < 0) end = text.length;
    const line = lc.slice(start, end);
    let have = 0;
    for (const t of terms) if (line.includes(t)) have++;
    if (have && (!best || have > best.have)) best = { start, end, have };
    start = end + 1;
  }
  if (!best) return null;
  const line = lc.slice(best.start, best.end);
  let first = line.length;
  for (const t of terms) { const at = line.indexOf(t); if (at >= 0 && at < first) first = at; }
  const from = Math.max(0, first - 50), to = Math.min(line.length, from + 160);
  const cut = text.slice(best.start + from, best.start + to);
  const lcCut = line.slice(from, to);
  const marks = [];
  for (const t of terms) {
    for (let at = lcCut.indexOf(t); at >= 0; at = lcCut.indexOf(t, at + t.length)) marks.push([at, at + t.length]);
  }
  marks.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged = [];
  for (const m of marks) {
    const last = merged[merged.length - 1];
    if (last && m[0] <= last[1]) last[1] = Math.max(last[1], m[1]);
    else merged.push([m[0], m[1]]);
  }
  return { text: (from > 0 ? "…" : "") + cut + (to < line.length ? "…" : ""), marks: merged.map(([a, b]) => (from > 0 ? [a + 1, b + 1] : [a, b])) };
}
