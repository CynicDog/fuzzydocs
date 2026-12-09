// SPDX-License-Identifier: Apache-2.0
// A term's inferred mentions: the places in the folder that write it in a form its dictionary does not list (an
// initialism, an abbreviation, a standard abbreviation, a typo; domain/inferred), where the context says it is the term.
// They are the exact names' second tier: never counted with them, never lighting a document or joining the bridge or
// the pivot. A form is confirmed by adding it to the term's synonyms, after which it is an exact name.
//
// Found for one term at a time, when its page is opened, and kept for the folder and the dictionary:
// 1. the forms, from the index's vocabulary (its words grouped once by their first letter, and Hangul words by their
//    last syllable too) and the folder's column headers, never by reading every text for every name;
// 2. the places of each form: its documents from the index's postings (the most frequent first, MAX_DOCS of them),
//    and in each the first places it is written, found with indexOf and checked as a whole word;
// 3. each place's context (domain/inferred's placeContext): the passage's meaning, the term's own names near, the names
//    of its subject's terms near; for a column, its siblings and its values' kind. A typo's place needs the term's name
//    in its document, and is another term's when the typo corrected writes that term's longer name there;
// 4. the confidence of each form, from its kind and its best place; shown from INFERRED_SHOW.

import { normalName, termNames, typeKind } from "../../domain/glossary/index.js";
import { abbreviationForm, CONTEXT_MIN, INFERRED_SHOW, inferredConfidence, inferredFeatures, initialsOf, koreanTypo, nameWords, placeContext, typoEdits } from "../../domain/inferred/index.js";
import { lsaQuery } from "../../domain/relevance/index.js";
import { chosungOf } from "../../domain/search/index.js";
import { phrasePattern, termsOf } from "../../domain/text/index.js";
import { cutWords } from "../semantic/index.js";

/** How many forms are looked for in the text, the strongest first; how many documents of each; places in each. */
const MAX_FORMS = 30, MAX_DOCS = 6, PLACES_PER_DOC = 2;
/** The characters either side of a place read as its passage, and shown as its snippet. */
const WINDOW = 300, SNIPPET = 80;
/** The characters either side of a place read as its section: where the term's own name counts as near it. */
const SECTION = 3000;
/** The kinds of form in the order they are looked into, and the one a form found two ways is said to be. */
const KIND_RANK = { standard: 0, initialism: 1, abbreviation: 2, truncation: 3, typo: 4 };

/* the index's words by their first letter, and Hangul words by their last syllable, made once for an index */
const vocabMade = new WeakMap();
function vocabularyOf(index) {
  let v = vocabMade.get(index);
  if (v) return v;
  const byFirst = new Map(), byLast = new Map();
  const put = (m, k, w) => { const list = m.get(k); if (list) list.push(w); else m.set(k, [w]); };
  for (const w of index.df.keys()) {
    const c = w.charCodeAt(0);
    const latin = c >= 97 && c <= 122, hangul = c >= 0xac00 && c <= 0xd7a3;
    if (!latin && !hangul) continue;
    put(byFirst, w[0], w);
    const e = w.charCodeAt(w.length - 1);
    if (hangul && e >= 0xac00 && e <= 0xd7a3) put(byLast, w[w.length - 1], w);
  }
  v = { byFirst, byLast };
  vocabMade.set(index, v);
  return v;
}

/* the dictionary's names, each to the terms it names; its terms by subject, with their names' patterns */
const namesMade = new WeakMap();
function dictionaryOf(terms) {
  let made = namesMade.get(terms);
  if (made) return made;
  const byName = new Map(), bySubject = new Map();
  for (const t of terms) {
    for (const n of termNames(t)) { const k = normalName(n); if (!byName.has(k)) byName.set(k, new Set()); byName.get(k).add(t.id); }
    const s = t.path.join("\u0000");
    if (!bySubject.has(s)) bySubject.set(s, []);
    bySubject.get(s).push(t);
  }
  /* the names of several words, by each of their words: where a typo corrected makes another term's longer name */
  const byWord = new Map();
  for (const t of terms) for (const n of termNames(t)) {
    const ws = nameWords(n);
    if (ws.length < 2) continue;
    /* the pattern made when first asked for: a dictionary has thousands of names, a page asks for a few */
    const x = { id: t.id, name: n, pattern: null };
    for (const w of new Set(ws)) { if (!byWord.has(w)) byWord.set(w, []); byWord.get(w).push(x); }
  }
  made = { byName, bySubject, byWord, byId: new Map(terms.map((t) => [t.id, t])), patterns: new Map() };
  namesMade.set(terms, made);
  return made;
}
/* a term's names as the index cuts them, each with its pattern: a passage's words are looked at first, its text only
   when they hold every word of a name */
const patternsOf = (dict, t) => {
  if (!dict.patterns.has(t.id)) dict.patterns.set(t.id, termNames(t).filter((n) => normalName(n).length >= 2).map((n) => ({ words: termsOf(n), pattern: phrasePattern(n) })).filter((x) => x.pattern && x.words.length));
  return dict.patterns.get(t.id);
};
const holds = (text, words, names) => names.some((x) => { if (!x.words.every((w) => words.has(w))) return false; x.pattern.lastIndex = 0; return x.pattern.test(text); });

/* whether a passage, a word put back in it, writes the name of another term holding that word and longer than this
   term's names */
function longerName(dict, term, word, text, at, len) {
  const from = Math.max(0, at - 60), fixed = text.slice(from, at) + word + text.slice(at + len, at + len + 60), pos = at - from;
  for (const x of dict.byWord.get(word) || []) {
    if (x.id === term.id) continue;
    if (!x.pattern) x.pattern = phrasePattern(x.name);
    x.pattern.lastIndex = 0;
    for (let m = x.pattern.exec(fixed); m; m = x.pattern.exec(fixed)) if (m.index <= pos && m.index + m[0].length >= pos + word.length) return true;
  }
  return false;
}

/* whether a sorted list of documents holds one */
const hasDoc = (list, d) => {
  let lo = 0, hi = list.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m] === d) return true; if (list[m] < d) lo = m + 1; else hi = m - 1; }
  return false;
};
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The places a form is written in one document's text, at most `most`: [at, length] each. A token of the index is
 * looked for as written in lower case, capitalised and in capitals (some only in capitals: `inCapitals`), and kept
 * where it is a whole word; a phrase (a name with one word mistyped) by its pattern.
 */
function placesIn(text, cand, most) {
  const out = [];
  if (cand.phrase) {
    const p = phrasePattern(cand.phrase);
    if (!p) return out;
    p.lastIndex = 0;
    for (let m = p.exec(text); m && out.length < most; m = p.exec(text)) out.push([m.index, m[0].length]);
    return out;
  }
  const token = cand.token, caps = inCapitals(cand);
  if (!cand.sticky) cand.sticky = stickyOf(token, caps);
  const sticky = cand.sticky;
  if (!sticky) return out;
  const variants = caps ? [token.toUpperCase()] : [...new Set([token, capital(token), token.toUpperCase()])];
  for (const v of variants) {
    let tries = 0;
    for (let at = text.indexOf(v); at >= 0 && out.length < most * 4 && tries < 4000; at = text.indexOf(v, at + 1), tries++) {
      const before = text.charCodeAt(at - 1);
      if (before === 95) continue;
      sticky.lastIndex = at;
      const m = sticky.exec(text);
      if (!m || text.charCodeAt(at + m[0].length) === 95) continue;
      if (caps && token.length <= 3 && notTheForm(text, at, m[0].length)) continue;
      if ((cand.kind === "truncation" || (cand.kind === "standard" && caps)) && !codeLike(text, at, m[0].length)) continue;
      out.push([at, m[0].length]);
    }
  }
  return out.sort((a, b) => a[0] - b[0]).slice(0, most);
}
/* the forms counted only where written in capitals, as codes are: an initialism (AR, never "ar" or "are"), a word cut
   short (CUS, BRK, CMP: in lower case, set, act, pre and art are words), a standard abbreviation of one word (GIVE) */
const inCapitals = (cand) => /^[a-z0-9]+$/.test(cand.token) && (cand.kind === "initialism" || cand.kind === "truncation" || cand.kind === "standard");
/* where a few capitals are something else: a query's alias (HD.FIRST_NAME), the end of a path or a reference
   (2009/138/EC), a person's initials after a date in a change log (2025-03-14 DL First version) */
const notTheForm = (text, at, len) => /^\.[A-Za-z_]/.test(text.slice(at + len, at + len + 2)) || text[at - 1] === "/" || /\d{4}-\d{2}-\d{2}[ \t]+$/.test(text.slice(Math.max(0, at - 14), at));
/* a word cut short is a code where it is the term: quoted ('CUS', "BRK"), a part of a reference (KM-CAT-2025), a
   query's qualified column (L.CHNL); in running text (SRV records, MIT, a CON) it is an acronym of its own */
const ALNUM = /[A-Za-z0-9]/;
const codeLike = (text, at, len) => {
  const before = text[at - 1] || "", after = text[at + len] || "";
  return (/['"`]/.test(before) && /['"`]/.test(after)) || (before === "-" && ALNUM.test(text[at - 2] || "")) || (after === "-" && ALNUM.test(text[at + len + 1] || "")) || before === ".";
};

/**
 * What a document defines an acronym as, written "the words (FORM)": the words before it whose initials spell it
 * (content delivery network (CDN)), or "" when it defines none.
 */
export function acronymDefined(text, form) {
  const upper = form.toUpperCase();
  for (let at = text.indexOf("(" + upper + ")"), tries = 0; at >= 0 && tries < 20; at = text.indexOf("(" + upper + ")", at + 1), tries++) {
    const words = text.slice(Math.max(0, at - 120), at).split(/[^\p{L}\p{N}]+/u).filter(Boolean).filter((w) => !/^(of|and|the|for|a|an|to|in|on|or)$/i.test(w));
    const tail = words.slice(-upper.length);
    if (tail.length === upper.length && tail.map((w) => w[0].toUpperCase()).join("") === upper) return tail.join(" ");
  }
  return "";
}

/* a token checked where it is found: a whole word, in capitals as written when it must be */
function stickyOf(token, caps) {
  if (caps) return new RegExp(`(?<![\\p{L}\\p{N}])${token.toUpperCase()}s?(?![\\p{L}\\p{N}])`, "uy");
  const p = phrasePattern(token);
  return p ? new RegExp(p.source, p.flags.replace("g", "") + "y") : null;
}

/** A snippet of a place: the form marked, a few words either side, on one line. */
function snippetAt(text, at, len) {
  let from = Math.max(0, at - SNIPPET), to = Math.min(text.length, at + len + SNIPPET);
  const sp = text.lastIndexOf(" ", at - SNIPPET / 2);
  if (from > 0 && sp > from) from = sp + 1;
  const ep = text.indexOf(" ", at + len + SNIPPET / 2);
  if (to < text.length && ep > 0 && ep < to) to = ep;
  const pre = (from > 0 ? "…" : "") + text.slice(from, at).replace(/\s+/g, " ");
  const form = text.slice(at, at + len), post = text.slice(at + len, to).replace(/\s+/g, " ") + (to < text.length ? "…" : "");
  return { text: pre + form + post, marks: [[pre.length, pre.length + form.length]] };
}

/**
 * The forms a term may be written in, found in the index's words and the folder's columns: each with its kind, why it
 * is one, and where to look (an index token, a phrase, column headers).
 */
function formsOf(term, corpus, ctx, dict) {
  const index = corpus.index, df = folderDf(corpus), vocab = vocabularyOf(index), n = folderCount(corpus);
  const names = termNames(term), own = new Set(names.map(normalName));
  /* the names abbreviations and typos are made from: words, not codes, and not themselves a shortening of another */
  const base = names.filter((x) => !/[_\d]/.test(x) && !names.some((y) => y !== x && abbreviationForm(x, y)));
  const cands = new Map();
  const taken = (key) => own.has(key) || dict.byName.has(key) || (ctx.dismissed && ctx.dismissed.has(key));
  const add = (key, o) => {
    if (!key || taken(key)) return null;
    const was = cands.get(key);
    if (was && KIND_RANK[was.kind] <= KIND_RANK[o.kind]) return was;
    const c = { key, columns: was ? was.columns : [], ...o };
    cands.set(key, c);
    return c;
  };
  const rareDf = Math.max(2, Math.ceil(0.002 * n));
  /* a typo is rare in the folder: in few documents, and in a fifth as many as the word it mistypes at most (spare is
     no typo of share: it is written in too many documents) */
  const rare = (v, word) => { const d = df.get(v) || 0, w = df.get(word) || 0; return d > 0 && d <= rareDf && d * 5 <= Math.max(w, 5); };
  const columns = ctx.columns || new Map();
  for (const name of base) {
    const words = nameWords(name);
    if (words.length) {
      const whole = words.join("");
      const ini = initialsOf(name);
      for (const x of new Set([ini, initialsOf(name, true)])) if (x && (df.has(x) || columns.has(x))) add(x, { kind: "initialism", token: df.has(x) ? x : "", form: x.toUpperCase(), from: name, why: x.toUpperCase() });
      /* abbreviations: the words of the first letter, their letters in the name's order */
      for (const v of vocab.byFirst.get(words[0][0]) || []) {
        if (v.length >= whole.length || v === ini || /\d/.test(v)) continue;
        let j = 0;
        for (let i = 0; i < v.length && j >= 0; i++) { const ch = v[i]; if (ch === "_" || ch === "-" || ch === "." || ch === "/") continue; j = whole.indexOf(ch, j); if (j >= 0) j++; }
        if (j < 0) continue;
        const a = abbreviationForm(v, name);
        if (a) add(normalName(v), { kind: a.kind, token: v, form: v, from: name, why: a.pieces.join(" + ") });
      }
      /* typos of each word of five letters or more: a word alone, or the name with that word mistyped */
      const raw = String(name).match(/[\p{L}\p{N}]+/gu) || [];
      for (const w of new Set(words)) {
        if (w.length < 5) continue;
        for (const v of vocab.byFirst.get(w[0]) || []) {
          if (Math.abs(v.length - w.length) > 2 || !rare(v, w)) continue;
          const e = typoEdits(v, w);
          if (e < 0) continue;
          if (raw.length === 1) { add(normalName(v), { kind: "typo", token: v, word: w, form: v, from: name, why: `${w} → ${v}`, edits: e }); continue; }
          const phrase = raw.map((x) => (x.toLowerCase() === w ? v : x)).join(" ");
          const others = termsOf(phrase).filter((x) => x !== v);
          add(normalName(phrase), { kind: "typo", token: "", phrase, others, typo: v, form: phrase.toLowerCase(), from: name, why: `${w} → ${v}`, edits: e });
        }
      }
    }
    /* Hangul: a typo of the whole name, as many syllables; its initial consonants */
    const k = normalName(name);
    if (/^[가-힣]{2,}$/.test(k)) {
      for (const v of new Set([...(vocab.byFirst.get(k[0]) || []), ...(vocab.byLast.get(k[k.length - 1]) || [])])) {
        if (v.length !== k.length || !rare(v, k)) continue;
        const e = koreanTypo(v, k);
        if (e >= 0) add(v, { kind: "typo", token: v, form: v, from: name, why: `${k} → ${v}`, edits: e });
      }
      if (k.length >= 3) { const cs = chosungOf(k); if (df.has(cs)) add(cs, { kind: "initialism", token: cs, form: cs, from: name, why: cs }); }
    }
  }
  /* standard abbreviations: the term's 공통표준, and its names cut into the IT meta's standard words */
  const standards = new Map();
  if (term.commonStd && term.commonStd.abbr) standards.set(term.commonStd.abbr, "공통표준");
  if (ctx.words && ctx.words.length) for (const name of base) {
    const parts = cutWords(name, ctx.words);
    if (parts.length && parts.every((p) => p.abbr)) standards.set(parts.map((p) => p.abbr).join("_"), parts.map((p) => `${p.word}=${p.abbr}`).join(" + "));
  }
  for (const [abbr, why] of standards) {
    const token = abbr.toLowerCase(), key = normalName(abbr);
    if (df.has(token) || columns.has(key)) add(key, { kind: "standard", token: df.has(token) ? token : "", form: abbr, from: term.name, why });
  }
  /* column headers: abbreviations and initialisms of a name (a misspelled header is the near names' section's) */
  for (const [key, uses] of columns) {
    if (taken(key)) continue;
    const c = cands.get(key);
    if (c && c.kind !== "typo") { c.columns = uses; continue; }
    if (c) continue;
    const header = uses[0].header;
    for (const name of base) {
      const a = nameWords(name).length && key[0] === nameWords(name)[0][0] ? abbreviationForm(header, name) : null;
      if (a) { const x = add(key, { kind: a.kind, token: "", form: header, from: name, why: a.pieces.join(" + ") }); if (x) x.columns = uses; break; }
    }
  }
  return [...cands.values()];
}

/**
 * A term's inferred mentions: its forms put forward, each with its places, its context and a confidence.
 * @param {import("../../domain/glossary/glossary.js").Term} term
 * @param {any} corpus application/indexing's Corpus, built
 * @param {{ terms: any[], columns?: Map<string, any[]>, words?: { word: string, abbr: string }[], dismissed?: Set<string>,
 *   all?: boolean, show?: number }} ctx the dictionary's terms; the folder's column index (columnIndex); the IT meta's
 *   standard words; the forms dismissed for this term (by normalName); `all`: every form with a context, shown or not
 * @returns {{ form: string, key: string, kind: string, from: string, why: string, confidence: number, shown: boolean,
 *   features: Record<string, number>, docs: number, places: any[] }[]}
 */
export function inferredMentions(term, corpus, ctx) {
  if (!corpus || !corpus.index) return [];
  const index = corpus.index, dict = dictionaryOf(ctx.terms || [term]), show = ctx.show ?? INFERRED_SHOW;
  const fdf = folderDf(corpus);
  const cands = formsOf(term, corpus, ctx, dict).sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || (fdf.get(b.token || b.typo) || 0) - (fdf.get(a.token || a.typo) || 0) || (a.key < b.key ? -1 : 1));
  const lsa = corpus.lsa, names = termNames(term);
  /* the term's place in the space of meaning, when the folder writes it: a term it never writes has none worth the
     name (its words, apart, are near anything) */
  let termVec;
  const vectorOf = () => {
    if (termVec === undefined) termVec = lsa && names.some((x) => normalName(x).length >= 2 && corpus.exactMatches(x).length) ? lsaQuery(lsa, termsOf(names.join(" ")), index.df, index.n) : null;
    return termVec;
  };
  const ownPatterns = patternsOf(dict, term);
  /* the subject's other terms, by their names that say something: a name whose words are in a quarter of the folder's
     documents or more (Code, Date, Name) is near anything */
  const common = Math.max(2, folderCount(corpus) / 4);
  const subject = (dict.bySubject.get(term.path.join("\u0000")) || []).filter((t) => t.id !== term.id).slice(0, 40)
    .map((t) => patternsOf(dict, t).filter((x) => x.words.some((w) => (fdf.get(w) || 0) <= common))).filter((list) => list.length);
  /* whether a document holds one of the term's names, by the index (every word of the name in it) */
  const texts = corpus.texts();
  const out = [];
  let looked = 0;
  for (const c of cands) {
    const places = [];
    /* in text */
    let docs = [];
    if (c.token && index.postings.has(c.token)) {
      const p = index.postings.get(c.token), tf = index.tf.get(c.token);
      docs = Array.from(p, (d, i) => [d, tf[i]]);
    } else if (c.phrase) {
      const lists = [c.typo, ...c.others].map((w) => index.postings.get(w));
      if (lists.every(Boolean)) docs = Array.from(lists[0], (d) => [d, 1]).filter(([d]) => lists.every((l) => hasDoc(l, d)));
    }
    /* the dictionary's own documents (read beside the folder) are not where it is used */
    docs = docs.filter(([d]) => !corpus.docs[d].dictionary);
    const docCount = docs.length;
    if (docs.length && looked < MAX_FORMS) {
      looked++;
      docs.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
      const own = new Set(termsOf(c.form));
      for (const [d] of docs.slice(0, MAX_DOCS)) {
        const text = texts[d] || "";
        if (corpus.docs[d].unreadable || !text) continue;
        /* an acronym the document spells out as other words is not this term there */
        if (c.token && /^[a-z0-9]{2,6}$/.test(c.token) && c.kind !== "typo") {
          const defined = acronymDefined(text, c.token);
          if (defined && !names.some((x) => normalName(x) === normalName(defined))) continue;
        }
        let best = null;
        for (const [at, len] of placesIn(text, c, PLACES_PER_DOC)) {
          const window = text.slice(Math.max(0, at - WINDOW), at + len + WINDOW);
          /* a typo corrected that makes another term's longer name there (Email Addjress, Sum Insqured) is that term's */
          if (c.kind === "typo" && c.word && longerName(dict, term, c.word, text, at, len)) continue;
          const words = termsOf(window), wordSet = new Set(words);
          let meaning = 0;
          if (vectorOf()) {
            const q = lsaQuery(lsa, words.filter((w) => !own.has(w)), index.df, index.n);
            if (q) { let s = 0; for (let i = 0; i < q.length; i++) s += q[i] * termVec[i]; meaning = s; }
          }
          /* the term's own names in the passage, or in its section (a book's chapter is not one place) */
          const section = text.slice(Math.max(0, at - SECTION), at + len + SECTION);
          const near = holds(window, wordSet, ownPatterns) ? 1 : ownPatterns.some((x) => { x.pattern.lastIndex = 0; return x.pattern.test(section); }) ? 0.5 : 0;
          /* a typo is a slip in a document that writes the word right elsewhere: alone, it is most often another word
             (older of order, assumed of assured) */
          if (c.kind === "typo" && !near) continue;
          let named = 0;
          for (const list of subject) { if (holds(window, wordSet, list)) named++; if (named >= 2) break; }
          const signals = { meaning, near, subject: named >= 2 ? 1 : named ? 0.5 : 0, column: 0 };
          const ctxScore = placeContext(signals);
          if (!best || ctxScore > best.context) best = { doc: d, at, length: len, written: text.slice(at, at + len), ...signals, context: ctxScore };
        }
        if (best) places.push({ ...best, snippet: snippetAt(text, best.at, best.length) });
      }
    }
    /* in columns */
    const declared = typeKind(term.type), seen = new Set();
    for (const u of c.columns || []) {
      const k = u.doc + "\u0000" + u.header;
      if (seen.has(k) || seen.size >= MAX_DOCS) continue;
      seen.add(k);
      const table = corpus.docs[u.doc].tables && corpus.docs[u.doc].tables[u.table];
      let named = 0, same = 0;
      if (table) table.columns.forEach((col, j) => {
        if (j === u.col) return;
        const ids = dict.byName.get(normalName(col.name));
        if (!ids) return;
        named++;
        let s = 0;
        for (const id of ids) { const t = dict.byId.get(id); if (!t || id === term.id) continue; s = Math.max(s, t.path.join("\u0000") === term.path.join("\u0000") ? 1 : t.path[0] === term.path[0] ? 0.5 : 0); }
        same += s;
      });
      const siblings = named ? same / named : 0, agrees = !declared || !u.kind || u.kind === declared;
      const column = agrees ? siblings : siblings / 2;
      const signals = { meaning: 0, near: 0, subject: 0, column };
      places.push({ doc: u.doc, table: u.table, col: u.col, header: u.header, where: u.where, kind: u.kind, agrees, siblings: named, ...signals, context: placeContext(signals) });
    }
    const good = places.filter((p) => p.context >= CONTEXT_MIN).sort((a, b) => b.context - a.context || a.doc - b.doc);
    if (!good.length) {
      if (ctx.all && (places.length || docCount)) out.push({ ...result(c, 0, places, null, docCount), context: false });
      continue;
    }
    const best = good[0];
    const features = inferredFeatures(c.kind, best, good.length, c.key);
    const confidence = inferredConfidence(features, ctx.weights);
    if (confidence < show && !ctx.all) continue;
    out.push({ ...result(c, confidence, good, features, docCount), context: true, shown: confidence >= show });
  }
  return out.sort((a, b) => b.confidence - a.confidence || (a.key < b.key ? -1 : 1));
}

const result = (c, confidence, places, features, docs) => ({ form: c.form, key: c.key, kind: c.kind, from: c.from, why: c.why, edits: c.edits || 0, confidence, shown: false, features, docs: docs + new Set((c.columns || []).map((u) => u.doc)).size, places });

/*
 * How many of the folder's documents hold a word, and how many it has: the dictionary's own documents (read beside the
 * folder, `dictionary`) not counted, since they name every term and would make its words seem common. Made once an
 * index; the index's own counts when there are none.
 */
const folderCounts = new WeakMap();
function folderStats(corpus) {
  const index = corpus.index;
  let made = folderCounts.get(index);
  if (made) return made;
  const outside = corpus.docs.some((d) => d.dictionary);
  if (!outside) made = { df: index.df, n: index.n };
  else {
    const df = new Map();
    for (const [t, p] of index.postings) { let k = 0; for (const d of p) if (!corpus.docs[d].dictionary) k++; if (k) df.set(t, k); }
    made = { df, n: corpus.docs.filter((d) => !d.dictionary).length };
  }
  folderCounts.set(index, made);
  return made;
}
const folderDf = (corpus) => folderStats(corpus).df;
const folderCount = (corpus) => folderStats(corpus).n;

/* found once a term, for a folder and a dictionary: the cache follows the space of meaning and the dictionary's terms */
const inferredMade = new WeakMap();

/**
 * A term's inferred mentions as its page shows them: found once for the folder, the dictionary and the standard words,
 * kept, and the forms dismissed for it left out.
 * @param {any} term
 * @param {any} corpus
 * @param {Parameters<typeof inferredMentions>[2]} ctx
 */
export function inferredOf(term, corpus, ctx) {
  if (!corpus || !corpus.index || !ctx.terms) return [];
  const anchor = corpus.lsa || corpus.index;
  let byTerms = inferredMade.get(anchor);
  if (!byTerms) { byTerms = new WeakMap(); inferredMade.set(anchor, byTerms); }
  let byId = byTerms.get(ctx.terms);
  if (!byId || byId.columns !== ctx.columns || byId.words !== ctx.words) { byId = { columns: ctx.columns, words: ctx.words, map: new Map() }; byTerms.set(ctx.terms, byId); }
  if (!byId.map.has(term.id)) byId.map.set(term.id, inferredMentions(term, corpus, { ...ctx, dismissed: null }));
  const dismissed = ctx.dismissed;
  return byId.map.get(term.id).filter((m) => !dismissed || !dismissed.has(m.key));
}
