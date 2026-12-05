// SPDX-License-Identifier: Apache-2.0
// Relationships between the folder's tables, proposed from the dictionary: two columns of different tables that the
// dictionary names by the same term (by a name or a synonym) may join them. Whether they do is in their values:
// - one side must be a key: its values filled and each one once (the table the other points to);
// - the other side's values are looked up in the key: the share found is the evidence (`coverage`), with how many
//   distinct values the two share.
// A pair whose values share nothing, or where neither side is a key, is not proposed; nor a term the dictionary types
// as a number or a date (an amount, a deadline), unless its name says it is an identifier (번호, ID, 코드). A pair
// where both sides are keys (1:1) comes after the ones where many rows point to one; a 1:1 pair of tables with the same
// columns and rows is one table saved twice, and set aside. A person writes a term's relationships, or leaves single
// ones out, on the Ossie page; only those are written to Ossie's `relationships` (./ossie.js).

import { normalName, termNames, typeKind } from "../../domain/glossary/index.js";

const REL_MAX_COLUMNS = 40;
const REL_MIN_COVERAGE = 0.5;

/* a cell as a key's value: trimmed, lower case, a whole number written as a decimal read as the whole number */
/* a name that says its column identifies something */
const ID_NAME = /(번호|코드|아이디|식별|(^|[\s_-])(id|no|code|key)$|id$)/i;
const keyOf = (v) => String(v).trim().toLowerCase().replace(/^(-?\d+)\.0+$/, "$1");

/**
 * @typedef {{ doc: number, path: string, table: number, col: number, header: string, distinct: number, filled: number, rows: number, shape: string }} RelSide
 * @typedef {{ key: string, term: string, from: RelSide, to: RelSide, shared: number, coverage: number, samples: string[], oneToOne: boolean }} RelCandidate
 */

/**
 * @param {{ path: string, tables?: { columns: { name: string }[], rows: any[][], sql?: boolean }[] }[]} docs
 * @param {import("../../domain/glossary/glossary.js").Term[]} terms
 * @returns {RelCandidate[]} best evidence first
 */
export function proposeRelationships(docs, terms) {
  const byName = new Map();
  for (const t of terms || []) for (const n of termNames(t)) if (!byName.has(normalName(n))) byName.set(normalName(n), t);
  /* each term's columns, with their values */
  const byTerm = new Map();
  docs.forEach((d, i) => {
    (d.tables || []).forEach((t, k) => {
      if (t.sql || !t.rows || !t.rows.length) return;
      t.columns.forEach((c, j) => {
        const term = byName.get(normalName(c.name));
        if (!term || c.type === "date") return;
        const kind = typeKind(term.type);
        if ((kind === "number" || kind === "date") && !termNames(term).some((n) => ID_NAME.test(n))) return;
        const values = t.rows.map((r) => r[j]).filter((v) => v !== "" && v !== null && v !== undefined).map(keyOf);
        if (!values.length) return;
        const set = new Set(values);
        if (!byTerm.has(term)) byTerm.set(term, []);
        const list = byTerm.get(term);
        if (list.length < REL_MAX_COLUMNS) list.push({ side: { doc: i, path: d.path, table: k, col: j, header: c.name, distinct: set.size, filled: values.length, rows: t.rows.length, shape: t.columns.map((x) => normalName(x.name)).sort().join("|") }, set, unique: set.size === values.length && values.length === t.rows.length });
      });
    });
  });
  const out = [];
  for (const [term, cols] of byTerm) {
    for (let a = 0; a < cols.length; a++) {
      for (let b = a + 1; b < cols.length; b++) {
        const A = cols[a], B = cols[b];
        if (A.side.doc === B.side.doc && A.side.table === B.side.table) continue;
        /* the key is the side whose values are each once; both: the larger (the other is a subset of it) */
        let from = A, to = B;
        if (A.unique && (!B.unique || A.set.size > B.set.size)) { from = B; to = A; }
        if (!to.unique) continue;
        let shared = 0;
        const samples = [];
        for (const v of from.set) if (to.set.has(v)) { shared++; if (samples.length < 5) samples.push(v); }
        const coverage = shared / from.set.size;
        if (!shared || coverage < REL_MIN_COVERAGE) continue;
        const key = `${from.side.path}#${from.side.table}:${from.side.header}>${to.side.path}#${to.side.table}:${to.side.header}`;
        out.push({ key, term: term.name, from: from.side, to: to.side, shared, coverage, samples, oneToOne: from.unique });
      }
    }
  }
  return out.sort((x, y) => Number(x.oneToOne) - Number(y.oneToOne) || y.coverage - x.coverage || y.shared - x.shared || (x.key < y.key ? -1 : 1));
}

/** A pair that looks like one table saved twice: the same columns, as many rows, each side a key holding the same values. */
export const isCopy = (c) => c.oneToOne && c.coverage === 1 && c.from.distinct === c.to.distinct && c.from.rows === c.to.rows && !!c.from.shape && c.from.shape === c.to.shape;

/**
 * A candidate's state: the person's decision, else open; a copy is never proposed.
 * @param {RelCandidate} c
 * @param {Record<string, "accepted" | "rejected">} decisions
 * @returns {"accepted" | "rejected" | "open" | "copy"}
 */
export function relationState(c, decisions = {}) {
  if (isCopy(c)) return "copy";
  return decisions[c.key] || "open";
}

/**
 * The candidates by the term that joins them, the largest group first. The key tables are those many rows point to
 * (keys joined 1:1 to each other count as one, the most joined), else the table most joined. Besides the copies, a pair
 * is set aside as implied when both its tables already join one key (A → K and B → K make A → B nothing new).
 * @param {RelCandidate[]} list
 * @returns {{ term: string, live: RelCandidate[], copies: RelCandidate[], implied: RelCandidate[] }[]}
 */
export function relationGroups(list) {
  const byTerm = new Map();
  for (const c of list) { if (!byTerm.has(c.term)) byTerm.set(c.term, []); byTerm.get(c.term).push(c); }
  const id = (s) => s.doc + "#" + s.table;
  return [...byTerm].map(([term, cs]) => {
    const copies = cs.filter(isCopy), rest = cs.filter((c) => !isCopy(c));
    /* the key tables: those many rows point to, else the one most joined */
    const degree = new Map();
    for (const c of rest) for (const s of [c.from, c.to]) degree.set(id(s), (degree.get(id(s)) || 0) + 1);
    const most = (ids) => [...ids].sort((a, b) => degree.get(b) - degree.get(a) || (a < b ? -1 : 1))[0];
    let keys = new Set(rest.filter((c) => !c.oneToOne).map((c) => id(c.to)));
    if (!keys.size && degree.size) keys.add(most(degree.keys()));
    /* keys joined 1:1 to each other are one key (a department list and the budget kept by department): the most
       joined of them stands for them all */
    const root = new Map([...keys].map((k) => [k, k]));
    const find = (k) => (root.get(k) === k ? k : find(root.get(k)));
    for (const c of rest) if (c.oneToOne && keys.has(id(c.from)) && keys.has(id(c.to))) root.set(find(id(c.from)), find(id(c.to)));
    const classes = new Map();
    for (const k of keys) { const r = find(k); if (!classes.has(r)) classes.set(r, []); classes.get(r).push(k); }
    keys = new Set([...classes.values()].map(most));
    const joins = new Map();
    for (const c of rest) for (const [a, b] of [[id(c.from), id(c.to)], [id(c.to), id(c.from)]]) if (keys.has(b)) { if (!joins.has(a)) joins.set(a, new Set()); joins.get(a).add(b); }
    const isImplied = (c) => {
      const a = id(c.from), b = id(c.to);
      if (keys.has(a) || keys.has(b)) return false;
      return [...(joins.get(a) || [])].some((k) => (joins.get(b) || new Set()).has(k));
    };
    return { term, keys: [...keys], live: rest.filter((c) => !isImplied(c)), copies, implied: rest.filter(isImplied) };
  }).sort((a, b) => b.live.length - a.live.length || (a.term < b.term ? -1 : 1));
}
