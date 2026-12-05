// SPDX-License-Identifier: Apache-2.0
// The semantic bridge (#136): each business term linked to the standard columns (IT meta) it is. A link is proposed
// by signals, each from 0 to 1, fused as independent evidence (1 − Π(1 − s)), and explained by the signals that made it:
// - name: a name of the term (its name, 한글명, synonyms) is the standard's logical name, spaces aside (1);
// - the logical name begun by a name of the term (고객등급 of 고객등급코드: a term for a coded column) (0.6);
// - spelling: the nearest of them to the logical name, by letters (jamo for Hangul), only when nearly the same: in
//   Hangul a syllable apart is another word (주민번호 is not 주문번호), so spelling alone never makes a link (0.45 at most);
// - words: a name cut into the standard words (고객번호 → 고객 + 번호) and joined by their abbreviations (CUST_NO): the
//   physical name itself (0.9); the physical name but for a last part of its domain (CUST_GRD for CUST_GRD_CD) (0.75);
//   else the share of its parts it has (0.6 at most);
// - meaning: how near the term's names and the logical name sit in the folder's space of meaning (LSA), when a folder is
//   open (0.5 at most);
// - context: the values of a folder's column the term names, found in a column the standard names (0.8 at most).
// Links under MIN_LINK are left out; a term keeps its three best. A link is sure when it is at SURE_LINK or more and
// the next is well below it.

import { normalName, termNames } from "../../domain/glossary/index.js";
import { keyOfName } from "../../domain/privacy/index.js";
import { jamoDistance, jamoOf } from "../../domain/search/index.js";

const MIN_LINK = 0.5, SURE_LINK = 0.9;

/* the parts a name is cut into, by the standard words, longest first; a part no word is stays a part of its own */
export function cutWords(name, words) {
  const s = normalName(name), parts = [];
  let i = 0;
  while (i < s.length) {
    const w = words.find((x) => s.startsWith(normalName(x.word), i));
    if (w) { parts.push(w); i += normalName(w.word).length; }
    else { parts.push({ word: s[i], abbr: "" }); i++; }
  }
  /* a run of letters no word is: one unknown part */
  return parts.reduce((out, p) => { const last = out[out.length - 1]; if (!p.abbr && last && !last.abbr) last.word += p.word; else out.push({ ...p }); return out; }, []);
}

const similarity = (a, b) => {
  const x = normalName(a), y = normalName(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const ja = jamoOf(x), jb = jamoOf(y), n = Math.max(ja.length, jb.length);
  return 1 - jamoDistance(ja, jb, n) / n;
};

/**
 * @param {import("../../domain/glossary/glossary.js").Term[]} terms
 * @param {{ columns: import("../../domain/meta/meta.js").StandardColumn[], words: { word: string, abbr: string }[] }} meta
 * @param {{ docs?: { tables?: { columns: { name: string }[], rows: any[][] }[] }[], meaning?: (a: string[], b: string) => number }} [ctx]
 * @returns {{ term: any, links: { column: any, score: number, signals: { name: string, score: number, why: string }[] }[], sure: boolean }[]}
 */
export function proposeBridge(terms, meta, ctx = {}) {
  /* the folder's columns' values, by the name heading them: for the context signal */
  const valuesBy = new Map();
  for (const d of ctx.docs || []) for (const t of d.tables || []) t.columns.forEach((c, j) => {
    const k = keyOfName(c.name);
    if (!k || !t.rows || !t.rows.length) return;
    if (!valuesBy.has(k)) valuesBy.set(k, new Set());
    for (const r of t.rows) { const v = String(r[j] ?? "").trim(); if (v) valuesBy.get(k).add(v); }
  });
  const overlap = (a, b) => { if (!a || !b || !a.size || !b.size) return 0; let n = 0; for (const v of a) if (b.has(v)) n++; return n / Math.min(a.size, b.size); };
  return terms.map((term) => {
    /* the term's own names, not those of a standard it was given */
    const names = termNames({ ...term, standard: [] }), keys = new Set(names.map(normalName));
    /* the term's values in the folder: every column its names head */
    const mine = new Set();
    for (const n of names) for (const v of valuesBy.get(keyOfName(n)) || []) mine.add(v);
    const cut = names.map((n) => cutWords(n, meta.words || [])).filter((p) => p.every((x) => x.abbr) && p.length);
    const links = [];
    for (const c of meta.columns) {
      const signals = [];
      if (c.logical && keys.has(normalName(c.logical))) signals.push({ name: "name", score: 1, why: c.logical });
      else if (c.logical) {
        const begun = names.find((n) => normalName(n).length >= 2 && normalName(c.logical).startsWith(normalName(n)) && normalName(c.logical).length - normalName(n).length <= 2);
        if (begun) signals.push({ name: "name", score: 0.6, why: `${begun} ⊂ ${c.logical}` });
        else {
          let best = 0, by = "";
          for (const n of names) { const s = similarity(n, c.logical); if (s > best) { best = s; by = n; } }
          if (best >= 0.85) signals.push({ name: "spelling", score: Math.min(0.45, (best - 0.8) * 3), why: `${by} ≈ ${c.logical}` });
        }
      }
      const phys = c.physical.toUpperCase().split(/[_\s]+/).filter(Boolean);
      let words = 0, wordsWhy = "";
      for (const p of cut) {
        const joined = p.map((x) => x.abbr).join("_");
        if (keyOfName(joined) === keyOfName(c.physical)) { words = 0.9; wordsWhy = p.map((x) => `${x.word}=${x.abbr}`).join(" + "); break; }
        /* the physical name but for its last part, a domain's (CD, NM, NO, DT, AMT, …): a term for a coded column */
        if (phys.length > 1 && keyOfName(joined) === keyOfName(phys.slice(0, -1).join("_")) && 0.75 > words) { words = 0.75; wordsWhy = p.map((x) => `${x.word}=${x.abbr}`).join(" + ") + " + " + phys[phys.length - 1]; continue; }
        const mineParts = new Set(joined.split("_")), share = phys.filter((x) => mineParts.has(x)).length / Math.max(phys.length, mineParts.size);
        if (share * 0.6 > words) { words = share * 0.6; wordsWhy = p.map((x) => `${x.word}=${x.abbr}`).join(" + ") + " ~ " + c.physical; }
      }
      if (words >= 0.3) signals.push({ name: "words", score: words, why: wordsWhy });
      if (ctx.meaning && c.logical) { const m = ctx.meaning(names, c.logical); if (m > 0.3) signals.push({ name: "meaning", score: Math.min(0.5, m * 0.5), why: m.toFixed(2) }); }
      const ov = overlap(mine, valuesBy.get(keyOfName(c.physical)) || (c.logical ? valuesBy.get(keyOfName(c.logical)) : null));
      if (ov >= 0.3) signals.push({ name: "context", score: Math.min(0.8, ov), why: `${Math.round(ov * 100)}%` });
      if (!signals.length) continue;
      const score = 1 - signals.reduce((p, s) => p * (1 - s.score), 1);
      if (score >= MIN_LINK) links.push({ column: c, score, signals });
    }
    links.sort((a, b) => b.score - a.score || (a.column.physical < b.column.physical ? -1 : 1));
    const top = links.slice(0, 3);
    return { term, links: top, sure: !!top[0] && top[0].score >= SURE_LINK && (!top[1] || top[1].score < top[0].score - 0.2) };
  });
}

/**
 * Where the term and its standard column disagree, once linked: personal data on one side only, types that differ.
 * @param {any} term
 * @param {import("../../domain/meta/meta.js").StandardColumn} column
 * @param {(t: string) => string} kindOf a type's kind (domain/glossary's typeKind)
 */
export function bridgeIssues(term, column, kindOf) {
  const out = [];
  if (column.sensitive && !term.sensitive) out.push({ what: "sensitive-term", column: column.physical, encType: column.encType });
  if (term.sensitive && !column.sensitive) out.push({ what: "sensitive-meta", column: column.physical });
  const tk = kindOf(term.type), ck = kindOf(column.type);
  if (tk && ck && tk !== ck) out.push({ what: "type", term: term.type, column: column.type + (column.length !== null ? `(${column.length}${column.scale !== null ? "," + column.scale : ""})` : "") });
  return out;
}

/**
 * A term's standard column through the bridge: the person's choice (kept with the dictionary: a physical name, or ""
 * for none), else its sure link; null when neither.
 * @param {ReturnType<typeof proposeBridge>[number]} b
 * @param {Record<string, string>} [choices] by the term's record (or name)
 * @param {(physical: string) => any} [byPhysical]
 */
export function bridgeLink(b, choices = {}, byPhysical = () => null) {
  const chosen = choices[String(b.term.record ?? b.term.name)];
  if (chosen === "") return null;
  if (chosen) { const l = b.links.find((x) => x.column.physical === chosen); return l ? l.column : byPhysical(chosen); }
  return b.sure ? b.links[0].column : null;
}

/**
 * Personal data both ways between a term and its standard column:
 * - a standard that is personal data makes every name of its term (its name, 한글명, synonyms) sensitive, with the
 *   standard's type and rule: a sheet headed 휴대폰 번호, a synonym of 휴대전화번호, is masked as MBL_TEL_NO is;
 * - a term marked 개인정보 makes its standard sensitive, by its physical and logical names, in every table of every
 *   server that has it: the term defines the column.
 */
export function bridgeEntries(bridge, choices, byPhysical) {
  const out = [];
  const entry = (column, encType, rule, from) => ({ server: "", catalog: "", schema: "", table: "", column, encType: encType || "", rule: rule || "", from });
  for (const b of bridge) {
    const c = bridgeLink(b, choices, byPhysical);
    if (!c) continue;
    if (c.sensitive) for (const column of termNames(b.term)) out.push(entry(column, c.encType, c.rule, "bridge"));
    else if (b.term.sensitive) for (const column of [c.physical, c.logical].filter(Boolean)) out.push(entry(column, c.encType, c.rule, "term"));
  }
  return out;
}
