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
// the next is well below it, or when it alone names the standard exactly: 부서명 is the standard 부서명, while 부서,
// which only begins it, is its neighbour (in Korean a compound begun by another term's name is the rule, not a doubt).

import { normalName, termNames } from "../../domain/glossary/index.js";
import { keyOfName } from "../../domain/privacy/index.js";
import { jamoDistance, jamoOf } from "../../domain/search/index.js";

const MIN_LINK = 0.5, SURE_LINK = 0.9;
/* a link whose term names the standard's logical name exactly */
const exact = (l) => !!l && l.signals.some((s) => s.name === "name" && s.score === 1);
/* sure: at SURE_LINK or more, and the next well below it or not an exact name when this one is */
const sureOver = (top, next, gap) => !!top && top.score >= SURE_LINK && (!next || next.score < top.score - gap || (exact(top) && !exact(next)));

/* the parts a name is cut into, by the standard words, longest first; a part no word is stays a part of its own */
export function cutWords(name, words) {
  /* the longest word first, however the list came */
  if (words.some((w, i) => i && normalName(w.word).length > normalName(words[i - 1].word).length)) words = [...words].sort((a, b) => normalName(b.word).length - normalName(a.word).length);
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

/* 1 − distance ÷ length, of two names cut to jamo; 0 when the lengths alone keep it below `floor` (the distance is at
   least the difference in length), so most pairs of a dictionary and a schema are not measured at all */
const closeJamo = (ja, jb, floor) => {
  const n = Math.max(ja.length, jb.length);
  if (!n || 1 - Math.abs(ja.length - jb.length) / n < floor) return 0;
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
  /* each column's logical name, normalised and cut to jamo once, not once for each term */
  const logicalOf = new Map(meta.columns.map((c) => { const k = c.logical ? normalName(c.logical) : ""; return [c, { key: k, jamo: k ? jamoOf(k) : null }]; }));
  return terms.map((term) => {
    /* the term's own names, not those of a standard it was given */
    const names = termNames({ ...term, standard: [] }), keys = new Set(names.map(normalName));
    const nameKeys = names.map((n) => { const k = normalName(n); return { n, k, jamo: k ? jamoOf(k) : null }; });
    /* the term's values in the folder: every column its names head */
    const mine = new Set();
    for (const n of names) for (const v of valuesBy.get(keyOfName(n)) || []) mine.add(v);
    const cut = names.map((n) => cutWords(n, meta.words || [])).filter((p) => p.every((x) => x.abbr) && p.length);
    const links = [];
    for (const c of meta.columns) {
      const signals = [];
      const lg = logicalOf.get(c);
      if (c.logical && keys.has(lg.key)) signals.push({ name: "name", score: 1, why: c.logical });
      else if (c.logical) {
        const begun = nameKeys.find((x) => x.k.length >= 2 && lg.key.startsWith(x.k) && lg.key.length - x.k.length <= 2);
        if (begun) signals.push({ name: "name", score: 0.6, why: `${begun.n} ⊂ ${c.logical}` });
        else if (lg.key) {
          let best = 0, by = "";
          for (const x of nameKeys) { if (!x.k) continue; const s = x.k === lg.key ? 1 : closeJamo(x.jamo, lg.jamo, 0.85); if (s > best) { best = s; by = x.n; } }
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
    return { term, links: top, sure: sureOver(top[0], top[1], 0.2) };
  });
}

/**
 * The role a standard column plays for its business term: the key (a code, a number, an identifier), the label (a
 * name), or a value. 부서 is DEPT_CD as its key and DEPT_NM as its label.
 * @param {{ physical: string, domain?: string }} c
 * @returns {"key" | "label" | "value"}
 */
export function roleOf(c) {
  const p = String(c.physical || "").toUpperCase(), d = String(c.domain || "");
  if (/(_CD|_NO|_ID|_KEY|_SN|_SEQ)$/.test(p) || /코드|번호|식별/.test(d)) return "key";
  if (/(_NM|_NAME)$/.test(p) || /^명$|이름|명칭/.test(d)) return "label";
  return "value";
}

/**
 * The IT meta as the source of truth, the business terms left-joined to it: every standard column, with at most one
 * term. A term may be several standards (its key and its label). Each standard's candidates are the terms that proposed
 * it (proposeBridge), best first; its term is the person's choice (kept by the standard's physical name: a term's key,
 * or "" for none), else the best candidate where it is sure (SURE_LINK or more, the next well below or, the best naming
 * the standard exactly, the next not), else none: to be
 * chosen when it has candidates.
 * @param {ReturnType<typeof proposeBridge>} bridge
 * @param {import("../../domain/meta/meta.js").StandardColumn[]} columns
 * @param {Record<string, string>} [choices] by physical name
 * @param {(t: any) => string} [keyOf] a term's key in the choices
 * @param {(key: string) => any} [termOf] a term by its key, for a choice no proposal made
 */
export function assignStandards(bridge, columns, choices = {}, keyOf = (t) => String(t.record ?? t.name), termOf = () => null) {
  const cands = new Map();
  for (const b of bridge) for (const l of b.links) {
    const k = l.column.physical.toUpperCase();
    if (!cands.has(k)) cands.set(k, []);
    cands.get(k).push({ term: b.term, score: l.score, signals: l.signals });
  }
  return columns.map((column) => {
    const candidates = (cands.get(column.physical.toUpperCase()) || []).sort((a, b) => b.score - a.score), role = roleOf(column);
    const chosen = choices[column.physical];
    if (chosen === "") return { column, term: null, how: "none", declined: true, candidates, role };
    if (chosen) {
      const c = candidates.find((x) => keyOf(x.term) === chosen), t = c ? c.term : termOf(chosen);
      if (t) return { column, term: t, how: "chosen", link: c || null, candidates, role };
    }
    const [top, next] = candidates;
    if (sureOver(top, next, 0.15)) return { column, term: top.term, how: "sure", link: top, candidates, role };
    return { column, term: null, how: candidates.length ? "ask" : "none", candidates, role };
  });
}

/**
 * Where a term and its standard disagree on the type.
 * @param {any} term
 * @param {import("../../domain/meta/meta.js").StandardColumn} column
 * @param {(t: string) => string} kindOf a type's kind (domain/glossary's typeKind)
 */
export function bridgeIssues(term, column, kindOf) {
  const out = [];
  const tk = kindOf(term.type), ck = kindOf(column.type);
  if (tk && ck && tk !== ck) out.push({ what: "type", term: term.type, column: column.type + (column.length !== null && column.length !== undefined ? `(${column.length}${column.scale !== null && column.scale !== undefined ? "," + column.scale : ""})` : "") });
  return out;
}
