// SPDX-License-Identifier: Apache-2.0
// The suggestion signals of every term of the built-in dictionary, each term held out: what the evaluation
// (tools/eval/suggest.mjs) scores. The space of meaning is made again without a tenth of the dictionary at a time (ten
// folds), so a held-out term's names are never folded into it, as a term not yet put in is not; the groups, the words
// and the tables are made without the one term held out (leave one out).
import { groupKey, groupModel, groupSignals, meaningVector, nearColumnsOf, synonymCandidates } from "../../src/page/application/glossary/index.js";
import { normalName, termNames } from "../../src/page/domain/glossary/index.js";
import { keyOfName } from "../../src/page/domain/privacy/index.js";
import { termsOf } from "../../src/page/domain/text/index.js";

export const FOLDS = 10;

/** The variants of the words and meaning signals measured, each alone. */
const LEX = { nameWeight: 2, synonymWeight: 1, aboutWeight: 0.5, classWeight: 0.5, k: 7, koreanK: 7 };
export const LEXICAL_VARIANTS = {
  base: { ...LEX, classWeight: 1 },
  classLow: LEX,
  classLower: { ...LEX, classWeight: 0.2 },
  classNone: { ...LEX, classWeight: 0 },
  classHigh: { ...LEX, classWeight: 2 },
  noAbout: { ...LEX, aboutWeight: 0 },
  aboutHigh: { ...LEX, aboutWeight: 1 },
  aboutHigher: { ...LEX, aboutWeight: 1.5 },
  aboutHighK15: { ...LEX, aboutWeight: 1, k: 15 },
  k1: { ...LEX, k: 1 },
  k3: { ...LEX, k: 3 },
  k15: { ...LEX, k: 15 },
  k15classLower: { ...LEX, k: 15, classWeight: 0.2 },
};
export const MEANING_VARIANTS = {};
for (const pool of ["centroid", "max", "top"]) for (const members of ["name", "names", "all"]) MEANING_VARIANTS[`${pool}-${members}`] = { pool, members, top: 3 };

const mapOf = (m) => Object.fromEntries([...m].map(([k, v]) => [k, Math.round(v * 1e5) / 1e5]));

/** A term's synonyms that the folder has (a word of two documents or more, or a column name), less the name's own words. */
export function goldSynonyms(t, corpus, index, meta, schema) {
  const own = new Set(termsOf(t.name)), self = keyOfName(t.name);
  const physical = new Set([...((meta && meta.columns) || []).map((c) => keyOfName(c.physical)), ...schema.tables.flatMap((x) => x.columns.map((c) => keyOfName(c.name)))]);
  return t.synonyms.filter((s) => {
    const w = termsOf(s);
    /* the name written another way (branch_code for Branch Code), or in its own words, is no suggestion to make */
    if (keyOfName(s) === self || (w.length && w.every((x) => own.has(x)))) return false;
    if (/[가-힣]/.test(s)) return false;
    return (w.length === 1 && (corpus.index.df.get(w[0]) || 0) >= 2) || index.has(normalName(s)) || physical.has(keyOfName(s));
  });
}

/**
 * @param {{ key: string, terms: any[], foldOf?: (t: any) => string }} dict the dictionary, and the fold each term is in
 * @param {{ corpus: any, index: Map<string, any[]>, meta: any, schema: any, log: (s: string) => void }} ctx
 */
export function signalsOf(dict, ctx) {
  const { corpus, index, meta, schema } = ctx;
  const terms = dict.terms, records = [];
  for (let f = 0; f < FOLDS; f++) {
    const held = terms.filter((_t, i) => i % FOLDS === f);
    corpus.setDictionary(terms.filter((_t, i) => i % FOLDS !== f));
    /* every term's vector in this space, by each way of writing a group's terms */
    const vecs = {};
    for (const members of ["name", "names", "all"]) {
      const textOf = (t) => (members === "names" ? termNames(t).join(" ") : members === "all" ? [t.name, ...t.synonyms, t.about].join(" ") : t.name);
      vecs[members] = terms.map((t) => meaningVector(corpus, textOf(t)));
    }
    for (const t of held) {
      const at = terms.indexOf(t), rest = terms.filter((x) => x !== t);
      const gold = groupKey(t.path), goldArea = t.path[0];
      const rec = { dict: dict.foldOf ? dict.foldOf(t) : dict.key, name: t.name, gold, goldArea, groupExists: rest.some((x) => groupKey(x.path) === gold), sizes: {}, cold: {}, warm: {} };
      for (const x of rest) rec.sizes[groupKey(x.path)] = (rec.sizes[groupKey(x.path)] || 0) + 1;
      const groups = new Map();
      for (const x of rest) { const k = groupKey(x.path); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x.name); }
      const base = groupModel(rest, { corpus, schema, docs: corpus.docs }, LEXICAL_VARIANTS.classLow);
      const schemaOnly = groupModel(rest, { schema }, LEXICAL_VARIANTS.classLow);
      const folderOnly = groupModel(rest, { docs: corpus.docs }, LEXICAL_VARIANTS.classLow);
      const lexModels = Object.fromEntries(Object.entries(LEXICAL_VARIANTS).map(([k, o]) => [k, groupModel(rest, {}, o)]));
      for (const cond of ["cold", "warm"]) {
        const draft = cond === "cold" ? { name: t.name } : { name: t.name, korean: t.korean, about: t.about, synonyms: t.synonyms };
        const text = [draft.name, draft.korean, ...(draft.synonyms || []), draft.about].filter(Boolean).join(" ");
        const out = rec[cond];
        const s = groupSignals(base, draft);
        out.korean = mapOf(s.korean);
        out.tables = mapOf(s.tables);
        out.tablesSchema = mapOf(groupSignals(schemaOnly, draft).tables);
        out.tablesFolder = mapOf(groupSignals(folderOnly, draft).tables);
        for (const [k, m] of Object.entries(lexModels)) out["lexical:" + k] = mapOf(groupSignals(m, draft).lexical);
        for (const [k, o] of Object.entries(MEANING_VARIANTS)) {
          Object.assign(base.o, o);
          base.meaning = { lsa: corpus.lsa, vectors: vecs[o.members].filter((_v, i) => i !== at) };
          out["meaning:" + k] = mapOf(groupSignals(base, draft).meaning);
        }
        /* what the page does now: the name's cosine with each group's terms' names, by their mean */
        const asNow = new Map();
        for (const [k, names] of groups) asNow.set(k, corpus.closeness(cond === "cold" ? t.name : text, names));
        out.now = mapOf(asNow);
      }
      /* synonyms: for the name alone, its own hidden */
      const goldSyn = goldSynonyms(t, corpus, index, meta, schema);
      if (goldSyn.length) {
        const have = new Set([t.name.toLowerCase()]);
        const near = (corpus.nearWords(t.name, 20) || []).filter(([w, sc]) => sc > 0.25 && w.length > 1 && !have.has(w.toLowerCase())).slice(0, 10).map(([w]) => w);
        const spelled = [...new Set(nearColumnsOf({ name: t.name, korean: "", synonyms: [] }, index).map((c) => c.header))].filter((h) => !have.has(h.toLowerCase())).slice(0, 8);
        rec.synonyms = { gold: goldSyn, now: [...near, ...spelled], nowNear: near, cands: synonymCandidates({ name: t.name }, { corpus, index, meta, schema, terms: rest }) };
      }
      records.push(rec);
    }
    ctx.log(`  ${dict.key}: fold ${f + 1}/${FOLDS}`);
  }
  return records;
}
