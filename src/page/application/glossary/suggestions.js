// SPDX-License-Identifier: Apache-2.0
// Help for a term put in by hand (용어 입력), from the dictionary it goes in, the folder and the IT meta:
// - **Its group** (subject area › subject): four signals, each a score for every group, fused by weights tuned on two
//   built-in dictionaries and tested on the third (tools/eval/suggest.mjs, docs/concepts/suggestions.md):
//   - words: the terms nearest it by their words (TF-IDF over names, synonyms and definitions, the class words such as
//     Code or Date weighing half: they are shared by groups that have little else in common), each voting for its own
//     group;
//   - Korean: the same over the Korean names' two-letter pieces;
//   - meaning: its cosine, in the folder's space of meaning (LSA), with the mean of the group's terms (their names,
//     synonyms and definitions);
//   - tables: the columns it names in the schema or the folder's tables (by name, description or abbreviation), and the
//     groups of the terms that name the other columns of those tables.
//   The fused scores give a calibrated confidence for the best subject and the best subject area (a logistic fit, the
//   same protocol). The best subject is marked sure from GROUP_SHOW.subject; else its subject area, when sure, is put
//   first alone; else the best subjects are shown unmarked.
// - **Its synonyms**: the IT meta's or the schema's column it describes (BR_CD described Branch Code), columns and words
//   that abbreviate it (POL_NO, MCR), columns spelled a few letters from it; a word only near in meaning is rarely a
//   synonym (measured), so it needs more. Proper names (written capitalised, not in capitals, in the middle of
//   sentences, never a column), rare words and the name's own words are left out.
// - **Columns no term names**, worth a term: months, weekdays, ordinals, unnamed columns, columns of notes and a term's
//   own name with a unit after it left out; the schema's columns first, then the most used across the most files.

import { editDistance, editsAllowed, normalName, termNames } from "../../domain/glossary/index.js";
import { keyOfName } from "../../domain/privacy/index.js";
import { lsaQuery } from "../../domain/relevance/index.js";
import { hangulBigrams, termsOf } from "../../domain/text/index.js";
import { queryWords } from "../indexing/index.js";
import { unknownColumns } from "./usage.js";

/** The weights of the group signals, tuned on the built-in dictionaries (docs/concepts/suggestions.md). */
export const GROUP_WEIGHTS = { lexical: 1, korean: 0.25, meaning: 0.5, tables: 0.25 };
/** The fused scores' logistic calibration: confidence = σ(a + b × best + c × (best − second)), by level. */
export const GROUP_CALIBRATION = { subject: [-1.5, 2.23, 4.86], area: [-0.77, 1.44, 6.56] };
/** The confidence from which a subject, or else its subject area, is sure; the one any chip needs; how many chips. */
export const GROUP_SHOW = { subject: 0.5, area: 0.7, floor: 0.1, chips: 3 };

/** How the group signals are made: the knobs the evaluation turns; these are the ones shipped. */
export const GROUP_OPTIONS = { k: 7, koreanK: 7, classWeight: 0.5, nameWeight: 2, synonymWeight: 1, aboutWeight: 1, pool: "centroid", top: 3, members: "all", areaBy: "max" };

/* the words naming a kind of value, not a thing: a term's last word, often; shared by groups that have little else in
   common */
const CLASS_WORDS = new Set(["code", "date", "number", "amount", "rate", "ratio", "name", "identifier", "id", "indicator", "flag", "count", "type", "status", "value", "percentage", "percent", "timestamp", "time", "period", "year", "month", "day", "quantity", "total", "level", "factor", "reference", "description", "category", "class", "sequence", "no", "text", "key"]);

/* a text's words for matching: as the index cuts them, a snake_case name cut at its underscores too */
const wordsOfText = (s) => termsOf(String(s || "").replace(/[_./]+/g, " "));
const koreanPieces = (s) => String(s || "").split(/\s+/).flatMap((w) => hangulBigrams(w));

/** A sparse vector's length. */
const normOf = (v) => { let s = 0; for (const x of v.values()) s += x * x; return Math.sqrt(s) || 1; };
const sparseCos = (a, b) => {
  if (!a.size || !b.size) return 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [t, x] of small) { const y = big.get(t); if (y) dot += x * y; }
  return dot / (normOf(a) * normOf(b));
};

/** The key of a group: its path, levels joined. */
export const groupKey = (path) => path.filter(Boolean).join("\u0000");

/* a term's or a draft's fields as weighted words, for the TF-IDF of the words signal */
function weightedWords(t, o) {
  const out = new Map();
  const add = (words, w) => { if (w > 0) for (const x of words) out.set(x, (out.get(x) || 0) + w * (CLASS_WORDS.has(x) ? o.classWeight : 1)); };
  add(wordsOfText(t.name), o.nameWeight);
  for (const s of t.synonyms || []) add(wordsOfText(s), o.synonymWeight / Math.max(1, (t.synonyms || []).length) * 2);
  if (t.about) add(wordsOfText(t.about), o.aboutWeight);
  return out;
}

/* a count weighed (fractional, by the field it is in) taken by its logarithm, so a word said often does not drown the rest */
const tfidf = (counts, idf) => { const v = new Map(); for (const [t, c] of counts) { const w = idf.get(t); if (w && c > 0) v.set(t, Math.log1p(c) * w); } return v; };

/**
 * What the group suggestions need of a dictionary, made once for it: its groups, its terms' words weighed, their Korean
 * pieces, their places in the space of meaning (made when first asked) and the columns that name them.
 * @param {{ path: string[], name: string, synonyms: string[], korean?: string, about?: string, record?: number }[]} terms
 * @param {{ corpus?: any, schema?: { tables: { table: string, columns: { name: string, remarks?: string }[] }[] } | null,
 *   docs?: { tables?: { columns: { name: string }[] }[] }[] }} [ctx]
 * @param {Partial<typeof GROUP_OPTIONS>} [options]
 */
export function groupModel(terms, ctx = {}, options = {}) {
  const o = { ...GROUP_OPTIONS, ...options };
  const placed = terms.filter((t) => t.path && t.path.filter(Boolean).length);
  const groups = new Map();
  placed.forEach((t, i) => {
    const key = groupKey(t.path);
    if (!groups.has(key)) groups.set(key, { key, path: t.path.filter(Boolean), area: t.path[0], members: [] });
    groups.get(key).members.push(i);
  });
  /* the words signal: each term's words, weighed by how few terms use them */
  const counts = placed.map((t) => weightedWords(t, o));
  const df = new Map();
  for (const c of counts) for (const t of c.keys()) df.set(t, (df.get(t) || 0) + 1);
  const idf = new Map([...df].map(([t, n]) => [t, Math.log((placed.length + 1) / (n + 1)) + 1]));
  const vectors = counts.map((c) => tfidf(c, idf));
  /* the Korean signal: the Korean names' two-letter pieces, and any Korean synonym's */
  const koCounts = placed.map((t) => { const m = new Map(); for (const p of [t.korean, ...(t.synonyms || []).filter((s) => /[가-힣]/.test(s))].flatMap(koreanPieces)) m.set(p, (m.get(p) || 0) + 1); return m; });
  const kdf = new Map();
  for (const c of koCounts) for (const t of c.keys()) kdf.set(t, (kdf.get(t) || 0) + 1);
  const kidf = new Map([...kdf].map(([t, n]) => [t, Math.log((placed.length + 1) / (n + 1)) + 1]));
  const koVectors = koCounts.map((c) => tfidf(c, kidf));
  /* the tables signal: a column name (its key) to the terms naming it, and to the tables it is in */
  const termOfName = new Map();
  placed.forEach((t, i) => { for (const n of termNames(t)) { const k = keyOfName(n); if (k && !termOfName.has(k)) termOfName.set(k, i); } });
  const tables = [];
  for (const t of (ctx.schema && ctx.schema.tables) || []) tables.push(t.columns.map((c) => ({ name: c.name, remarks: c.remarks || "" })));
  for (const d of ctx.docs || []) for (const t of d.tables || []) if (t.columns && t.columns.length > 1) tables.push(t.columns.map((c) => ({ name: c.name, remarks: "" })));
  const columnTerm = (c) => { const a = termOfName.get(keyOfName(c.name)); return a !== undefined ? a : c.remarks ? termOfName.get(keyOfName(c.remarks)) : undefined; };
  const tableTerms = tables.map((cols) => cols.map(columnTerm));
  return { o, terms: placed, groups: [...groups.values()], idf, vectors, kidf, koVectors, tables, tableTerms, corpus: ctx.corpus || null, meaning: null };
}

/* the words signal, or the Korean one: the k terms nearest the draft, each voting its cosine for its group; a group's
   score is its share of the votes times the nearest's cosine, so a weak match scores low however one-sided */
function knnVotes(model, sims, k = model.o.k) {
  const ranked = sims.map((s, i) => [i, s]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, k);
  const out = new Map();
  if (!ranked.length) return out;
  const total = ranked.reduce((n, [, s]) => n + s, 0), best = ranked[0][1];
  for (const [i, s] of ranked) { const key = groupKey(model.terms[i].path); out.set(key, (out.get(key) || 0) + (s / total) * best); }
  return out;
}

/** A text's unit vector in the folder's space of meaning, or null when none of its words is in it. */
export function meaningVector(corpus, text) {
  if (!corpus || !corpus.lsa || !corpus.index) return null;
  return lsaQuery(corpus.lsa, queryWords(String(text || "")), corpus.index.df, corpus.index.n);
}

const dotOf = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/* the terms' vectors in the space of meaning, made once for the space */
function memberVectors(model) {
  const c = model.corpus;
  if (!c || !c.lsa) return null;
  if (model.meaning && model.meaning.lsa === c.lsa) return model.meaning.vectors;
  const textOf = (t) => (model.o.members === "names" ? termNames(t).join(" ") : model.o.members === "all" ? [t.name, ...(t.synonyms || []), t.about || ""].join(" ") : t.name);
  const vectors = model.terms.map((t) => meaningVector(c, textOf(t)));
  model.meaning = { lsa: c.lsa, vectors };
  return vectors;
}

/* the meaning signal: a group's cosine with the draft, by the mean of its terms' vectors (centroid), its nearest term
   (max), or the mean of its `top` nearest (top) */
function meaningScores(model, text) {
  const out = new Map(), vectors = memberVectors(model), q = vectors && meaningVector(model.corpus, text);
  if (!q) return out;
  for (const g of model.groups) {
    const vs = g.members.map((i) => vectors[i]).filter(Boolean);
    if (!vs.length) continue;
    let s;
    if (model.o.pool === "centroid") {
      const mean = new Float32Array(q.length);
      for (const v of vs) for (let i = 0; i < q.length; i++) mean[i] += v[i];
      const len = Math.sqrt(dotOf(mean, mean));
      s = len ? dotOf(q, mean) / len : 0;
    } else {
      const cos = vs.map((v) => dotOf(q, v)).sort((a, b) => b - a);
      const top = model.o.pool === "max" ? 1 : Math.min(model.o.top, cos.length);
      s = cos.slice(0, top).reduce((n, x) => n + x, 0) / top;
    }
    if (s > 0) out.set(g.key, s);
  }
  return out;
}

/* the words a name is written in, lower case, for matching abbreviations */
const partsOf = (s) => String(s || "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9가-힣]+/).filter(Boolean);
const STOP_PARTS = new Set(["of", "the", "and", "a", "an", "to", "for", "in", "on", "by", "per", "or", "at"]);
/* abbreviations by convention that a letter's order cannot find */
const CONVENTIONS = { no: ["number"], nbr: ["number"], num: ["number"], id: ["identifier", "identification"], ind: ["indicator"], ts: ["timestamp"], yr: ["year"], pct: ["percent", "percentage"], ccy: ["currency"], qty: ["quantity"], ref: ["reference"] };

/** Whether `part` abbreviates `word`: its first letter, the rest of its letters in order (BR, BRCH for branch). */
export function abbreviates(part, word) {
  if (part === word) return true;
  if ((CONVENTIONS[part] || []).includes(word)) return true;
  if (part.length < 2 || part.length >= word.length || part[0] !== word[0]) return false;
  let j = 1;
  for (let i = 1; i < part.length; i++) { j = word.indexOf(part[i], j); if (j < 0) return false; j++; }
  return true;
}

/**
 * Whether a column name is an abbreviation of a name: its parts, in order, each abbreviating one of the name's words, or
 * the first letters of several (GWP_AMT for Gross Written Premium Amount); not the name written out again.
 */
export function abbreviationOf(column, name) {
  const p = partsOf(column), w = partsOf(name).filter((x) => !STOP_PARTS.has(x));
  if (!p.length || !w.length || p.join("") === w.join("")) return false;
  /* at[i][j]: the first i parts cover the first j words */
  const at = Array.from({ length: p.length + 1 }, () => new Array(w.length + 1).fill(false));
  at[0][0] = true;
  for (let i = 0; i < p.length; i++) for (let j = 0; j < w.length; j++) {
    if (!at[i][j]) continue;
    if (abbreviates(p[i], w[j])) at[i + 1][j + 1] = true;
    for (let n = 2; n <= Math.min(5, w.length - j); n++) if (p[i] === w.slice(j, j + n).map((x) => x[0]).join("")) at[i + 1][j + n] = true;
  }
  return at[p.length][w.length];
}

/* the tables signal: the tables with a column the draft names (by name, by description, or abbreviated), and the
   groups of the terms naming their other columns, each table's votes summing to one */
function tableScores(model, draft) {
  const names = [draft.name, draft.korean, ...(draft.synonyms || [])].filter(Boolean);
  const keys = new Set(names.map(keyOfName));
  const named = (c) => keys.has(keyOfName(c.name)) || (c.remarks && keys.has(keyOfName(c.remarks))) || names.some((n) => abbreviationOf(c.name, n));
  const votes = new Map();
  let tablesFound = 0;
  model.tables.forEach((cols, ti) => {
    if (!cols.some(named)) return;
    const others = model.tableTerms[ti].filter((i, ci) => i !== undefined && !named(cols[ci]));
    if (!others.length) return;
    tablesFound++;
    for (const i of others) { const key = groupKey(model.terms[i].path); votes.set(key, (votes.get(key) || 0) + 1 / others.length); }
  });
  for (const [k, v] of votes) votes.set(k, v / tablesFound);
  return votes;
}

/**
 * Each signal's score for each group, for a draft term.
 * @param {ReturnType<typeof groupModel>} model
 * @param {{ name: string, korean?: string, about?: string, synonyms?: string[] }} draft
 * @returns {{ lexical: Map<string, number>, korean: Map<string, number>, meaning: Map<string, number>, tables: Map<string, number> }}
 */
export function groupSignals(model, draft) {
  const q = tfidf(weightedWords(draft, model.o), model.idf);
  const lexical = knnVotes(model, model.vectors.map((v) => sparseCos(q, v)));
  const ko = new Map();
  for (const p of [draft.korean, draft.name, ...(draft.synonyms || [])].flatMap(koreanPieces)) ko.set(p, (ko.get(p) || 0) + 1);
  const kq = tfidf(ko, model.kidf);
  const korean = kq.size ? knnVotes(model, model.koVectors.map((v) => sparseCos(kq, v)), model.o.koreanK) : new Map();
  const text = [draft.name, draft.korean, ...(draft.synonyms || []), draft.about].filter(Boolean).join(" ");
  return { lexical, korean, meaning: meaningScores(model, text), tables: tableScores(model, draft) };
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
/** A fused best score and its margin over the second, as a confidence, by the level's calibration. */
export const confidenceOf = ([a, b, c], best, second) => sigmoid(a + b * best + c * (best - second));

/**
 * The groups ranked by the signals' weighted sum, and the subject areas by their subjects' (summed, or the best);
 * each list with its confidence for the first.
 * @param {ReturnType<typeof groupModel>} model
 * @param {ReturnType<typeof groupSignals>} signals
 */
export function fuseGroups(model, signals, weights = GROUP_WEIGHTS, calibration = GROUP_CALIBRATION) {
  const subjects = model.groups.map((g) => {
    let s = 0;
    for (const [name, w] of Object.entries(weights)) s += w * ((signals[name] && signals[name].get(g.key)) || 0);
    return { key: g.key, path: g.path, area: g.area, score: s };
  }).filter((g) => g.score > 0).sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
  const byArea = new Map();
  for (const g of subjects) byArea.set(g.area, model.o.areaBy === "max" ? Math.max(byArea.get(g.area) || 0, g.score) : (byArea.get(g.area) || 0) + g.score);
  const areas = [...byArea].map(([area, score]) => ({ key: area, path: [area], area, score })).sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
  const conf = (list, cal) => (list.length ? confidenceOf(cal, list[0].score, list[1] ? list[1].score : 0) : 0);
  return { subjects, areas, subjectConfidence: conf(subjects, calibration.subject), areaConfidence: conf(areas, calibration.area) };
}

/**
 * The chips for fused groups: the best subjects when the best is sure (its confidence reaches `subject`); else, when its
 * subject area is sure (`area`), that subject area alone, then its best subjects; else the best subjects while the first
 * reaches `floor`; else none. A further subject is shown while its own confidence (the calibration at its score and its
 * margin below the best, negative) reaches `floor`. Each chip says whether it is sure.
 * @param {ReturnType<typeof fuseGroups>} f
 * @returns {{ path: string[], level: "subject" | "area", confidence: number, sure: boolean }[]}
 */
export function placeChips(f, show = GROUP_SHOW, calibration = GROUP_CALIBRATION) {
  const ps = f.subjectConfidence, pa = f.areaConfidence, top = f.subjects.length ? f.subjects[0].score : 0;
  const subjects = (list) => list.slice(0, show.chips).map((g) => {
    const confidence = g.score === top ? ps : confidenceOf(calibration.subject, g.score, top);
    return { path: g.path, level: "subject", confidence, sure: confidence >= show.subject };
  }).filter((c, i) => i === 0 || c.confidence >= show.floor);
  if (f.subjects.length && ps >= show.subject) return subjects(f.subjects);
  if (f.areas.length && pa >= show.area) {
    const area = f.areas[0].area;
    return [{ path: [area, ""], level: "area", confidence: pa, sure: true }, ...subjects(f.subjects.filter((g) => g.area === area)).slice(0, show.chips - 1).filter((c) => c.confidence >= show.floor)];
  }
  if (f.subjects.length && ps >= show.floor) return subjects(f.subjects);
  return [];
}

/**
 * The groups to put forward for a draft, as chips (`placeChips`).
 * @param {ReturnType<typeof groupModel>} model
 * @param {{ name: string, korean?: string, about?: string, synonyms?: string[] }} draft
 */
export function suggestGroups(model, draft, show = GROUP_SHOW) {
  if (!String(draft.name || "").trim() || !model.groups.length) return [];
  return placeChips(fuseGroups(model, groupSignals(model, draft)), show);
}

/* models made for a dictionary's terms, kept while the terms, the term left out, the space and the schema are the same */
const modelsMade = new WeakMap();
/**
 * The group model for a dictionary's terms, made once for them and the context given; `exclude`: the record of a term
 * being edited, which is not its own neighbour.
 * @param {any[]} terms
 * @param {{ corpus?: any, schema?: any, docs?: any[] }} ctx
 * @param {number} [exclude]
 */
export function groupModelOf(terms, ctx, exclude = -1) {
  const was = modelsMade.get(terms);
  if (was && was.exclude === exclude && was.schema === ctx.schema && was.docs === ctx.docs && was.corpus === ctx.corpus) return was.model;
  const model = groupModel(exclude >= 0 ? terms.filter((t) => t.record !== exclude) : terms, ctx);
  modelsMade.set(terms, { exclude, schema: ctx.schema, docs: ctx.docs, corpus: ctx.corpus, model });
  return model;
}

/* how often the folder writes each word capitalised (Joost, not MCR) in the middle of a sentence, and how often at all:
   made once for a folder's documents */
const casesMade = new WeakMap();
function casesOf(docs) {
  if (casesMade.has(docs)) return casesMade.get(docs);
  const cases = new Map();
  for (const d of docs) {
    const text = String(d.text || "");
    for (const m of text.matchAll(/[\p{L}][\p{L}\p{N}'-]*/gu)) {
      const w = m[0], k = w.toLowerCase();
      let c = cases.get(k);
      if (!c) { c = [0, 0]; cases.set(k, c); }
      c[1]++;
      /* capitalised, not in capitals throughout (an acronym), and not where a sentence or a line starts */
      if (w[0] !== k[0] && (w.length < 2 || w.slice(1) === k.slice(1))) {
        let i = m.index - 1;
        while (i >= 0 && (text[i] === " " || text[i] === "\t")) i--;
        if (i >= 0 && !/[.!?:\n\r"'(\-•*#|>]/.test(text[i])) c[0]++;
      }
    }
  }
  casesMade.set(docs, cases);
  return cases;
}

/** The weights of the synonym features, tuned as the groups' are. */
export const SYNONYM_WEIGHTS = { meaning: 0.5, abbreviation: 1.5, spelled: 1, column: 0, standard: 2, proper: 1, rare: 1, minScore: 0.5, minMeaning: 0.3 };

/* the space's words as unit vectors, made once for a space */
const wordVectorsMade = new WeakMap();
function wordVectors(lsa) {
  if (wordVectorsMade.has(lsa)) return wordVectorsMade.get(lsa);
  const k = lsa.k, n = lsa.terms.size, out = new Float32Array(n * k), words = new Array(n);
  for (const [t, j] of lsa.terms) {
    words[j] = t;
    let len = 0;
    for (let i = 0; i < k; i++) { const x = lsa.termVecs[j * k + i] * lsa.sigma[i]; out[j * k + i] = x; len += x * x; }
    len = Math.sqrt(len) || 1;
    for (let i = 0; i < k; i++) out[j * k + i] /= len;
  }
  const made = { words, vectors: out, k };
  wordVectorsMade.set(lsa, made);
  return made;
}

/**
 * The candidates for a draft term's synonyms, each with what speaks for it: its meaning's cosine with the name, whether
 * it abbreviates the name, how near it is spelled, how much it is used as a column, whether it is the physical name of
 * the IT meta's column the name describes, in how many documents it is, and whether it looks a proper name.
 * @param {{ name: string, synonyms?: string[], korean?: string }} draft
 * @param {{ corpus?: any, index?: Map<string, { header: string, doc: number }[]> | null, meta?: { columns: { physical: string, logical: string }[] } | null,
 *   schema?: { tables: { columns: { name: string, remarks?: string }[] }[] } | null, terms?: any[] }} ctx `terms`: the dictionary's, whose names are not
 *   put forward for another term
 */
export function synonymCandidates(draft, ctx, minMeaning = SYNONYM_WEIGHTS.minMeaning) {
  const name = String(draft.name || "").trim();
  if (!name) return [];
  const corpus = ctx.corpus, have = new Set([name, draft.korean, ...(draft.synonyms || [])].filter(Boolean).map(keyOfName));
  const own = new Set(wordsOfText(name));
  const taken = new Set();
  for (const t of ctx.terms || []) for (const n of termNames(t)) taken.add(keyOfName(n));
  const q = meaningVector(corpus, name);
  const cands = new Map();
  const cand = (word) => {
    const k = keyOfName(word);
    if (!k || have.has(k) || taken.has(k)) return null;
    if (!cands.has(k)) cands.set(k, { word, meaning: 0, abbreviation: 0, spelled: 0, column: 0, standard: 0, docs: 0, proper: 0 });
    return cands.get(k);
  };
  /* words near in meaning */
  if (q && corpus.lsa) {
    const { words, vectors, k } = wordVectors(corpus.lsa), near = [];
    for (let j = 0; j < words.length; j++) {
      let s = 0;
      for (let i = 0; i < k; i++) s += q[i] * vectors[j * k + i];
      if (s >= minMeaning) near.push([j, s]);
    }
    near.sort((a, b) => b[1] - a[1]);
    for (const [j, s] of near.slice(0, 80)) {
      const t = words[j], shown = (corpus.conceptNames && corpus.conceptNames.get(t)) || t;
      /* a word that is a value, a dotted path or one of the name's own words is no synonym */
      if (own.has(t) || /\d{3,}|^[\d.,]+$|\./.test(t) || t.length < 2) continue;
      const c = cand(shown);
      if (c) { c.meaning = Math.max(c.meaning, s); c.docs = Math.max(c.docs, corpus.index.df.get(t) || 0); if (abbreviationOf(shown, name)) c.abbreviation = 1; }
    }
  }
  /* the name's initials, when the folder writes them (MCR for Minimum Capital Requirement) */
  const initials = partsOf(name).filter((x) => !STOP_PARTS.has(x)).map((x) => x[0]).join("");
  const df = corpus && corpus.index ? corpus.index.df.get(initials) || 0 : 0;
  if (initials.length >= 2 && df) {
    const c = cand(initials), v = meaningVector(corpus, initials);
    if (c) { c.abbreviation = 1; c.docs = Math.max(c.docs, df); if (q && v) c.meaning = Math.max(c.meaning, dotOf(q, v)); }
  }
  /* column names, of the folder's tables and the IT meta: abbreviated, spelled near, or near in meaning */
  const columns = new Map();
  for (const [k, uses] of ctx.index || []) columns.set(k, { header: uses[0].header, uses: uses.length, docs: new Set(uses.map((u) => u.doc)).size, standard: false });
  /* the IT meta's standard columns and the schema's columns: a column the name describes is how the data writes it */
  const described = [...((ctx.meta && ctx.meta.columns) || []).map((c) => [c.physical, c.logical]), ...((ctx.schema && ctx.schema.tables) || []).flatMap((t) => t.columns.map((c) => [c.name, c.remarks || ""]))];
  for (const [physical, logical] of described) {
    const k = keyOfName(physical), was = columns.get(k);
    columns.set(k, { header: was ? was.header : physical, uses: (was ? was.uses : 0) + 1, docs: was ? was.docs : 0, standard: true });
    if (logical && keyOfName(logical) === keyOfName(name)) { const x = cand(physical); if (x) x.standard = 1; }
  }
  const spelledName = normalName(name).normalize("NFD"), allowed = editsAllowed(spelledName.length);
  for (const [, col] of columns) {
    const abbr = abbreviationOf(col.header, name);
    const sp = normalName(col.header).normalize("NFD");
    const edits = allowed && Math.abs(sp.length - spelledName.length) <= allowed ? editDistance(sp, spelledName, allowed) : allowed + 1;
    const near = allowed > 0 && edits <= allowed && edits > 0;
    let s = 0;
    if (q && !abbr && !near) { const v = meaningVector(corpus, col.header); s = v ? dotOf(q, v) : 0; if (s < 0.6) continue; }
    if (!abbr && !near && !s) continue;
    const c = cand(col.header);
    if (!c) continue;
    if (abbr) c.abbreviation = 1;
    if (near) c.spelled = 1 - edits / (allowed + 1);
    c.meaning = Math.max(c.meaning, s);
    c.column = Math.max(c.column, Math.min(1, Math.log(1 + col.uses) / Math.log(10)));
    c.docs = Math.max(c.docs, col.docs, col.standard ? 2 : 0);
  }
  const cases = corpus && corpus.docs ? casesOf(corpus.docs) : new Map();
  for (const c of cands.values()) {
    const cs = cases.get(c.word.toLowerCase());
    /* proper names: written capitalised in the middle of sentences most times, and never a column */
    c.proper = !c.column && cs && cs[1] >= 2 && cs[0] / cs[1] > 0.6 ? 1 : 0;
  }
  return [...cands.values()];
}

/**
 * The candidates scored by the weights, best first: rare words (in fewer than three documents, and no column), proper
 * names and what scores below the floor left out.
 * @param {ReturnType<typeof synonymCandidates>} cands
 * @param {Partial<typeof SYNONYM_WEIGHTS>} [weights]
 * @returns {{ word: string, score: number, why: string[] }[]}
 */
export function rankSynonyms(cands, limit = 10, weights = {}) {
  const w = { ...SYNONYM_WEIGHTS, ...weights }, out = [];
  for (const c of cands) {
    const rare = !c.column && !c.abbreviation && !c.standard && c.docs < 3 ? 1 : 0;
    const score = w.meaning * c.meaning + w.abbreviation * c.abbreviation + w.spelled * c.spelled + w.column * c.column + w.standard * c.standard - w.proper * c.proper - w.rare * rare;
    if (score < w.minScore) continue;
    out.push({ word: c.word, score, why: ["standard", "abbreviation", "spelled", "meaning", "column"].filter((f) => c[f] > 0) });
  }
  return out.sort((a, b) => b.score - a.score || (a.word < b.word ? -1 : 1)).slice(0, limit);
}

/**
 * Synonyms for a draft term, best first: each with its score and why it is put forward.
 * @param {{ name: string, synonyms?: string[], korean?: string }} draft
 * @param {Parameters<typeof synonymCandidates>[1]} ctx
 */
export function suggestSynonyms(draft, ctx, limit = 10, weights = {}) {
  return rankSynonyms(synonymCandidates(draft, ctx, { ...SYNONYM_WEIGHTS, ...weights }.minMeaning), limit, weights);
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/** Whether a column name names no thing: a month, a weekday, an ordinal, a number or a year, or an unnamed column. */
export function isNoiseHeader(header) {
  const h = String(header || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!h || h.length < 2) return true;
  if (/^(column|col|field|unnamed)[ _:-]*\d*$/.test(h) || /^(no|nr|num|#)\.?$/.test(h)) return true;
  if (/^[\d\s.,:/%()€$£#+-]*$/.test(h)) return true;
  if (/^\d{1,2}\s*(월|일|분기|차|번째|주)$/.test(h) || /^(제\s*)?\d+\s*(기|차)$/.test(h)) return true;
  if (/^[월화수목금토일]요일$/.test(h)) return true;
  if (/^(q[1-4]|h[12]|fy ?\d{2,4}|\d{4} ?(q[1-4]|h[12])|(q[1-4]|h[12]) ?\d{2,4})$/.test(h)) return true;
  if (/^\d+(st|nd|rd|th)$/.test(h) || /^(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)$/.test(h)) return true;
  const word = h.replace(/[\s.,-]*\d{2,4}$/, "").replace(/^\d{2,4}[\s.,-]*/, "");
  return [...MONTHS, ...WEEKDAYS].some((m) => word === m || (m.length > 3 && word === m.slice(0, 3)) || word === m.slice(0, 4));
}

/* how many of the most used columns no term names are weighed */
const UNKNOWN_POOL = 80;
/** The weights the columns no term names are ranked by, and what is left out: notes (`prose`), and, from `minMeaning`,
 * a column whose name sits no nearer than that to any term's in the space of meaning. */
export const UNKNOWN_WEIGHTS = { columns: 1, docs: 1, standard: 1.5, prose: 1, minMeaning: 0 };

/** A column name without the currency or unit it is given in: gross_written_premium_eur, Premium (EUR), Paid (€k). */
export const withoutUnit = (header) => String(header || "").replace(/\s*\([^)]*\)\s*$/, "").replace(/[\s_-]+(eur|usd|gbp|krw|pct|percent|k|m|bn|€k|€m|€)$/i, "").trim();

/* the share of a column's values that are sentences (five words or more): a column of notes, not of data */
const proseOf = (uses) => {
  const samples = uses.flatMap((u) => u.samples);
  return samples.length ? samples.filter((v) => String(v).trim().split(/\s+/).length >= 5).length / samples.length : 0;
};

/**
 * The columns no term names, worth a term: months, weekdays, ordinals, unnamed columns and columns of notes left out;
 * ranked by how much they are used, across how many files, and whether the schema or the IT meta has them.
 * @param {any[]} terms
 * @param {Map<string, any[]>} index application/glossary's columnIndex
 * @param {{ corpus?: any, meta?: { columns: { physical: string, logical: string }[] } | null, schema?: { tables: { columns: { name: string, remarks?: string }[] }[] } | null }} [ctx]
 * @param {Partial<typeof UNKNOWN_WEIGHTS>} [weights]
 */
export function suggestUnknownColumns(terms, index, ctx = {}, limit = 14, weights = {}) {
  const w = { ...UNKNOWN_WEIGHTS, ...weights };
  const standard = new Set();
  for (const c of (ctx.meta && ctx.meta.columns) || []) for (const n of [c.physical, c.logical]) if (n) standard.add(keyOfName(n));
  for (const t of (ctx.schema && ctx.schema.tables) || []) for (const c of t.columns) for (const n of [c.name, c.remarks]) if (n) standard.add(keyOfName(n));
  const vectors = w.minMeaning > 0 && ctx.corpus && ctx.corpus.lsa ? memberVectors(groupModelOf(terms, { corpus: ctx.corpus })) : null;
  const nearest = (header) => {
    const q = meaningVector(ctx.corpus, header);
    let best = 0;
    if (q) for (const v of vectors) if (v) { const s = dotOf(q, v); if (s > best) best = s; }
    return best;
  };
  const known = new Set();
  for (const t of terms) for (const n of termNames(t)) known.add(keyOfName(n));
  const out = [];
  for (const u of unknownColumns(terms, index, UNKNOWN_POOL)) {
    if (isNoiseHeader(u.header) || known.has(keyOfName(withoutUnit(u.header)))) continue;
    const std = standard.has(keyOfName(u.header)) ? 1 : 0;
    if (!std && w.prose && proseOf(index.get(normalName(u.header)) || []) >= 0.5) continue;
    /* one generic word no term is near: left out when asked */
    if (vectors && !std && !u.nearest && nearest(u.header) < w.minMeaning) continue;
    const score = w.columns * Math.log(1 + u.columns) + w.docs * Math.log(1 + u.docs) + w.standard * std;
    out.push({ ...u, score, standard: !!std });
  }
  return out.sort((a, b) => b.score - a.score || (a.header < b.header ? -1 : 1)).slice(0, limit);
}
