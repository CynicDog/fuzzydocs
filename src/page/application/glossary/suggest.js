// SPDX-License-Identifier: Apache-2.0
// A term drafted from a column name the folder uses and no term names (POL_NO), for the person to check before adding:
// - its name, readable: the logical name the schema or the IT meta gives that physical name (POL_NO is Policy Number),
//   else its parts spelled out by the abbreviations learned (POL = policy, NO = number), else as written;
// - its synonyms: the name dropped, and the other spellings of the same name the folder's columns use (pol_no,
//   policy_number, policy no), none a name of another term;
// - its definition, from the logical name's explanation (Policy: the policy period…) or the standard's description;
// - its Korean name, from the IT meta, or put together from the dictionary's terms' Korean names word by word;
// - its place: the group suggestions.js's fusion puts it in (its words, Korean name, meaning and the columns beside it
//   in the schema's tables), when sure.

import { normalName, termNames } from "../../domain/glossary/index.js";
import { fuseGroups, groupModelOf, groupSignals, placeChips } from "./suggestions.js";

const HANGUL = /[가-힣]/;

/** A column name cut into its words: at "_", "-", ".", "/", spaces and a change from lower case to upper case. */
export function nameParts(name) {
  return String(name || "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[\s_\-./]+/).filter(Boolean);
}
const titled = (w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w);
/* a logical name as a name, without what explains it after a ":" or in "(…)" */
const nameOfLogical = (s) => String(s || "").split(/\s*[:(]/)[0].trim();
const aboutOfLogical = (s) => {
  const m = String(s || "").match(/^[^:]+:\s*(.+)$/);
  return m ? m[1][0].toUpperCase() + m[1].slice(1) : "";
};

/**
 * The words abbreviations stand for, learned from pairs of a physical name and its logical name (POL_STAT_CD, Policy
 * Status Code: POL = policy) where they have as many parts, each starting with the same letter; and from the IT meta's
 * standard words that are one word.
 * @param {[string, string][]} pairs physical, logical
 * @param {{ word: string, abbr: string }[]} [words]
 * @returns {Map<string, string>} abbreviation in lower case → word in lower case
 */
export function abbreviationsOf(pairs, words = []) {
  const votes = new Map();
  const vote = (a, w, n) => {
    const k = String(a).toLowerCase(), x = String(w).toLowerCase();
    if (!/^[a-z0-9]+$/.test(k) || !/^[a-z][a-z0-9]*$/.test(x)) return;
    if (!votes.has(k)) votes.set(k, new Map());
    votes.get(k).set(x, (votes.get(k).get(x) || 0) + n);
  };
  for (const [physical, logical] of pairs) {
    const parts = nameParts(physical), ws = nameParts(nameOfLogical(logical));
    if (parts.length < 2 || parts.length !== ws.length) continue;
    parts.forEach((p, i) => { if (p[0].toLowerCase() === ws[i][0].toLowerCase()) vote(p, ws[i], 1); });
  }
  for (const w of words) if (/^[a-z]+$/i.test(w.word) && w.word.length <= 14) vote(w.abbr, w.word, 2);
  const out = new Map();
  for (const [a, m] of votes) out.set(a, [...m].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0][0]);
  return out;
}

/**
 * What a term drafted from a column name is helped by.
 * @typedef {{ terms: { id: number, name: string, korean?: string, synonyms: string[], path: string[], standard?: string[] }[],
 *   pairs?: [string, string][], words?: { word: string, abbr: string }[], about?: (physical: string) => string,
 *   tables?: { columns: { name: string, remarks?: string }[] }[], headers?: string[], corpus?: any, schema?: { tables: any[] } | null,
 *   docs?: any[] | null }} SuggestContext `corpus`: the folder's, for the space of meaning; `schema` (or `tables`) and
 *   `docs`: the tables whose columns sit beside it
 */

/**
 * A readable name for a column name.
 * @param {string} header
 * @param {{ logical: Map<string, string>, abbr: Map<string, string> }} known logical names by normalName, abbreviations
 */
export function readableName(header, known) {
  const h = String(header || "").trim();
  if (!h || HANGUL.test(h)) return { name: h, about: "", from: "folder" };
  /* a name written as words already (Claims paid) is kept; one written as a code is the schema's logical name for
     it, else spelled out */
  const coded = /_/.test(h) || h === h.toUpperCase() || h === h.toLowerCase();
  if (!coded) return { name: h, about: "", from: "folder" };
  const logical = known.logical.get(normalName(h));
  if (logical && nameOfLogical(logical)) return { name: nameOfLogical(logical), about: aboutOfLogical(logical), from: "schema" };
  return { name: nameParts(h).map((p) => titled(known.abbr.get(p.toLowerCase()) || p)).join(" "), about: "", from: "words" };
}

/**
 * A term drafted from a column name: its name, synonyms, definition, Korean name and place, each only when found.
 * @param {string} header
 * @param {SuggestContext} ctx
 * @returns {{ name: string, synonyms: string[], about: string, korean: string, path: string[] | null }}
 */
export function suggestTerm(header, ctx) {
  const pairs = ctx.pairs || [], terms = ctx.terms || [];
  /* the logical name each physical name is given, the most often given first */
  const counts = new Map();
  for (const [p, l] of pairs) {
    if (!l) continue;
    const k = normalName(p);
    if (!counts.has(k)) counts.set(k, new Map());
    counts.get(k).set(l, (counts.get(k).get(l) || 0) + 1);
  }
  const logical = new Map([...counts].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1])[0][0]]));
  const known = { logical, abbr: abbreviationsOf([...pairs, ...terms.flatMap((t) => t.synonyms.map((s) => [s, t.name]))], ctx.words || []) };
  const r = readableName(header, known), name = r.name, want = normalName(name);
  /* the names other terms have: not to be this one's synonyms */
  const owned = new Set();
  for (const t of terms) for (const n of termNames(t)) owned.add(normalName(n));
  /* another spelling: the same words once its abbreviations are spelled out (pol_no, policy_number, Policy No) */
  const spelled = (x) => normalName(nameParts(x).map((p) => known.abbr.get(p.toLowerCase()) || p).join(""));
  const synonyms = [], seen = new Set([name.toLowerCase()]);
  for (const x of [header, ...(ctx.headers || []).filter((x) => normalName(x) === want || spelled(x) === want)]) {
    const k = String(x).toLowerCase();
    if (!k || seen.has(k) || (owned.has(normalName(x)) && x !== header)) continue;
    seen.add(k);
    synonyms.push(x);
    if (synonyms.length >= 8) break;
  }
  /* the definition: the logical name's explanation, else the standard's description */
  const about = r.about || (ctx.about ? ctx.about(String(header)) : "") || "";
  /* the Korean name: given as the logical name, else each word's, from the terms whose names have as many words */
  let korean = HANGUL.test(logical.get(normalName(header)) || "") ? nameOfLogical(logical.get(normalName(header))) : "";
  if (!korean && !HANGUL.test(name)) {
    const ko = new Map();
    for (const t of terms) {
      if (!t.korean) continue;
      const a = nameParts(t.name).map((w) => w.toLowerCase()), b = String(t.korean).split(/\s+/).filter(Boolean);
      if (a.length === b.length) a.forEach((w, i) => { if (!ko.has(w)) ko.set(w, b[i]); });
    }
    const ws = nameParts(name).map((w) => w.toLowerCase()), got = ws.map((w) => ko.get(w));
    if (ws.length && got.every(Boolean)) korean = got.join(" ");
  }
  return { name, synonyms, about, korean, path: placeOf({ name, korean, about, synonyms }, ctx) };
}

/* the group a new term belongs in: suggestions.js's group fusion (the dictionary's words, the Korean names, the space
   of meaning and the schema's tables, measured held out in docs/concepts/suggestions.md), taken only when sure: the
   subject when its confidence reaches the sure threshold, else its subject area alone when that is sure, else none,
   so a place filled in is right about five times in six */
function placeOf(draft, ctx) {
  const terms = ctx.terms || [];
  if (!terms.some((t) => t.path && t.path.some(Boolean))) return null;
  const schema = ctx.schema || (ctx.tables ? { tables: ctx.tables } : null);
  const model = groupModelOf(terms, { corpus: ctx.corpus || null, schema, docs: ctx.docs || null });
  const first = placeChips(fuseGroups(model, groupSignals(model, draft)))[0];
  return first && first.sure ? first.path : null;
}
