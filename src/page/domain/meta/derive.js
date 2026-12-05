// SPDX-License-Identifier: Apache-2.0
// The IT meta made from what the company already keeps: the schema of every server (SYSCAT: names, types, the DDL's
// descriptions, REMARKS) and the sensitive file. No file of its own.
// - a standard column a physical name, used across the servers' tables: its type, length and scale the ones most of
//   its columns have (the others deviate), its logical name the description most of them carry;
// - a name another standard is by its description (CUST_EMAIL, described 이메일주소 as EMAIL_ADDR is) or by its spelling
//   but for `_` and case (MBL_TELNO for MBL_TEL_NO), and used less, is no standard: it is near that one;
// - its domain by the name's last part (_CD 코드, _NO 번호, _NM 명, _DT 일자, _AMT 금액, …);
// - personal data, and its masking rule, as the sensitive file says of a column of that name.
// The standard words (고객 = CUST) are learned from the pairs of a name and its description: a last part whose domain
// word ends the description is that word (NO = 번호 in CUST_NO, 고객번호); a name of one part gives its word at once
// (ADDR = 주소); a name all of whose parts but one are known gives the last (CUST_NO = 고객번호, with 번호 = NO known,
// gives 고객 = CUST), again until nothing more is learned.

import { normalName } from "../glossary/index.js";
import { keyOfName } from "../privacy/index.js";

const DOMAINS = [["_CD", "코드"], ["_NO", "번호"], ["_NM", "명"], ["_DT", "일자"], ["_DTM", "일시"], ["_YM", "년월"], ["_AMT", "금액"], ["_QTY", "수량"], ["_CNT", "건수"], ["_PRC", "단가"], ["_RT", "율"], ["_YN", "여부"], ["_ADDR", "주소"], ["_ID", "아이디"]];

/* the value most of a list has, the first of a tie */
const mostOf = (list) => {
  const n = new Map();
  for (const v of list) n.set(v, (n.get(v) || 0) + 1);
  let best = null, count = 0;
  for (const [v, k] of n) if (k > count) { best = v; count = k; }
  return { value: best, count, of: list.length, all: [...n].sort((a, b) => b[1] - a[1]) };
};

/**
 * @param {{ server: string, schema: string, table: string, columns: { name: string, type: string, length: number | null, scale: number | null, remarks?: string }[] }[]} tables
 * @param {{ table?: string, column: string, encType: string, rule: string }[]} [sensitive]
 * @returns {import("./meta.js").StandardColumn[]} each with `seen`: how many columns, and their types by count
 */
export function deriveMeta(tables, sensitive = []) {
  const byName = new Map();
  for (const t of tables) for (const c of t.columns) {
    const k = String(c.name || "").trim().toUpperCase();
    if (!k) continue;
    if (!byName.has(k)) byName.set(k, []);
    byName.get(k).push(c);
  }
  const typeOf = (c) => [String(c.type || "").toUpperCase(), c.length ?? null, c.scale ?? null];
  const draft = [...byName].map(([physical, cols]) => {
    const t = mostOf(cols.map((c) => JSON.stringify(typeOf(c)))), [type, length, scale] = JSON.parse(t.value);
    const said = cols.map((c) => String(c.remarks || "").trim()).filter(Boolean);
    return { physical, cols, type, length, scale, logical: said.length ? mostOf(said).value : "", types: t.all.map(([v, n]) => { const [ty, l, s] = JSON.parse(v); return { type: ty, length: l, scale: s, n }; }) };
  });
  /* a name another is, by its description or its spelling, and used less: near it, no standard */
  const near = new Set();
  const groups = new Map();
  for (const d of draft) for (const key of [d.logical ? "L:" + normalName(d.logical) : "", "P:" + keyOfName(d.physical)].filter(Boolean)) { if (!groups.has(key)) groups.set(key, []); groups.get(key).push(d); }
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    /* the most used stands; on a tie, the one spelt in more words (MBL_TEL_NO over MBL_TELNO) */
    const [first, ...rest] = [...g].sort((a, b) => b.cols.length - a.cols.length || b.physical.split("_").length - a.physical.split("_").length || (a.physical < b.physical ? -1 : 1));
    for (const d of rest) if (d !== first) near.add(d.physical);
  }
  const sens = new Map();
  for (const e of sensitive) { const k = keyOfName(e.column); if (k && !sens.has(k)) sens.set(k, e); }
  return draft.filter((d) => !near.has(d.physical)).map((d) => {
    const dom = DOMAINS.find(([suffix]) => d.physical.endsWith(suffix)), s = sens.get(keyOfName(d.physical)) || (d.logical ? sens.get(keyOfName(d.logical)) : null);
    return { physical: d.physical, logical: d.logical, type: d.type, length: d.length, scale: d.scale, domain: dom ? dom[1] : "", sensitive: !!s, encType: s ? s.encType || "" : "", rule: s ? s.rule || "" : "", about: "", seen: { columns: d.cols.length, types: d.types } };
  });
}

/**
 * The standard words learned from the standards' names and logical names.
 * @param {{ physical: string, logical: string }[]} columns
 * @param {{ word: string, abbr: string }[]} [known] words given (they win)
 * @returns {{ word: string, abbr: string, from: "learned" | "given", n: number }[]}
 */
export function learnWords(columns, known = []) {
  const byAbbr = new Map(known.map((w) => [w.abbr.toUpperCase(), { word: w.word, abbr: w.abbr.toUpperCase(), from: "given", n: 0 }]));
  const pairs = columns.filter((c) => c.logical && /^[A-Z0-9_]+$/i.test(c.physical)).map((c) => ({ parts: c.physical.toUpperCase().split("_").filter(Boolean), logical: normalName(c.logical) }));
  /* the seeds: a last part whose domain word ends the description (NO = 번호 in CUST_NO, 고객번호) */
  for (const p of pairs) {
    const last = p.parts[p.parts.length - 1], dom = DOMAINS.find(([suffix]) => suffix === "_" + last);
    if (p.parts.length > 1 && dom && !byAbbr.has(last) && p.logical.endsWith(normalName(dom[1]))) byAbbr.set(last, { word: dom[1], abbr: last, from: "learned", n: 0 });
  }
  for (let changed = true, round = 0; changed && round < 10; round++) {
    changed = false;
    for (const p of pairs) {
      const unknown = p.parts.filter((x) => !byAbbr.has(x));
      if (unknown.length !== 1) continue;
      /* the known parts' words taken off the logical name, front and back; what is left is the unknown part's */
      let rest = p.logical, ok = true;
      const at = p.parts.indexOf(unknown[0]);
      for (const x of p.parts.slice(0, at)) { const w = normalName(byAbbr.get(x).word); if (rest.startsWith(w)) rest = rest.slice(w.length); else ok = false; }
      for (const x of p.parts.slice(at + 1).reverse()) { const w = normalName(byAbbr.get(x).word); if (rest.endsWith(w)) rest = rest.slice(0, rest.length - w.length); else ok = false; }
      if (!ok || !rest) continue;
      byAbbr.set(unknown[0], { word: rest, abbr: unknown[0], from: "learned", n: 0 });
      changed = true;
    }
  }
  for (const p of pairs) for (const x of p.parts) if (byAbbr.has(x)) byAbbr.get(x).n++;
  return [...byAbbr.values()].sort((a, b) => b.n - a.n || (a.abbr < b.abbr ? -1 : 1));
}
