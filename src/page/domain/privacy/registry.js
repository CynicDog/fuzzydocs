// SPDX-License-Identifier: Apache-2.0
// The company's governance files, as metchurial reads them (its docs/reshape/README.md), read the same way here:
// - **sensitive**: the sensitive columns, `server, catalog, schema, table, column, enc_type, rule`. `column` is
//   required; `*` is any column of its table; a dotted column (`MYSCHEMA.TBACCT.RRNO`) fills the empty parts.
// - **permission**: who may see a sensitive column unmasked, `employee_id, server, catalog, schema, table, column`.
// A file is given as JSON (text opening with `[` or `{`) or as CSV with a header row.
// A column is sensitive wherever it is read, matched by its name alone: case, `_` and `-` don't count. The entry that
// agrees best with the column's table gives its `enc_type` and `rule`. A column one letter off a sensitive name (four
// Latin letters or digits or more) is near it, and masked too: what is meant to be hidden is not shown by a typo; a
// Hangul syllable apart is another word, not a typo. Strictly, an entry matches only where its table agrees too.

import { editDistance } from "../glossary/index.js";

/** A name as entries compare it: case, `_`, `-`, quotes, backticks and brackets aside. */
export const keyOfName = (s) => String(s ?? "").trim().replace(/^[`"[]|[`"\]]$/g, "").toLowerCase().replace(/[_\-\s]/g, "");

/* a CSV or TSV text's rows as objects keyed by their header, quotes understood */
function csvRows(text) {
  const lines = [];
  let row = [], cell = "", q = false;
  const sep = text.split("\n", 1)[0].includes("\t") ? "\t" : ",";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); lines.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); lines.push(row); }
  const rows = lines.filter((r) => r.some((x) => x.trim()));
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}

/**
 * A governance file's rows, from JSON or CSV, each an object with lower-case keys.
 * @param {string} text
 * @returns {Record<string, any>[]}
 */
export function registryRows(text) {
  const t = String(text ?? "").replace(/^﻿/, "").trim();
  if (!t) return [];
  if (t[0] === "[" || t[0] === "{") {
    const v = JSON.parse(t), list = Array.isArray(v) ? v : [v];
    return list.filter((x) => x && typeof x === "object").map((x) => Object.fromEntries(Object.entries(x).map(([k, val]) => [k.toLowerCase(), val])));
  }
  return csvRows(t);
}

const str = (v) => (v === null || v === undefined ? "" : String(v).trim());

/**
 * @typedef {{ server: string, catalog: string, schema: string, table: string, column: string, encType: string, rule: string }} SensitiveEntry
 * @param {string} text
 * @returns {{ entries: SensitiveEntry[], skipped: number }}
 */
export function readSensitive(text) {
  const rows = registryRows(text);
  if (rows.length && rows.every((r) => r.employee_id !== undefined)) throw new Error("its entries carry employee_id: is it the permission file?");
  const entries = [];
  let skipped = 0;
  for (const r of rows) {
    const parts = str(r.column).split(".").filter(Boolean);
    if (!parts.length) { skipped++; continue; }
    const column = parts.pop();
    /* a dotted column fills the parts the entry leaves empty, from the table back */
    const table = str(r.table) || parts.pop() || "", schema = str(r.schema) || parts.pop() || "", catalog = str(r.catalog) || parts.pop() || "";
    entries.push({ server: str(r.server), catalog, schema, table, column, encType: str(r.enc_type ?? r.enctype), rule: str(r.rule) });
  }
  return { entries, skipped };
}

/**
 * @typedef {{ employeeId: string, server: string, catalog: string, schema: string, table: string, column: string }} Permission
 * @param {string} text
 * @returns {Permission[]}
 */
export function readPermissions(text) {
  const rows = registryRows(text);
  if (rows.length && rows.some((r) => r.enc_type !== undefined) && rows.every((r) => r.employee_id === undefined)) throw new Error("its entries carry enc_type: is it the sensitive file?");
  return rows.filter((r) => str(r.employee_id)).map((r) => ({ employeeId: str(r.employee_id), server: str(r.server), catalog: str(r.catalog), schema: str(r.schema), table: str(r.table), column: str(r.column) }));
}

/* the names a name is one deletion from: the index a near name is looked up by (a symmetric deletion index) */
const deletions = (k) => { const out = [k]; for (let i = 0; i < k.length; i++) out.push(k.slice(0, i) + k.slice(i + 1)); return out; };

/**
 * The entries indexed for matching columns.
 * @param {SensitiveEntry[]} entries
 * @param {{ known?: Iterable<string> }} [o] names known as columns of their own (CUST_NO is not a typo of CUST_NM)
 */
export function sensitiveIndex(entries, o = {}) {
  const byName = new Map(), byDeletion = new Map(), anyOf = new Map();
  /* names known as columns of their own (the IT meta's standards): never a typo of a sensitive one */
  const known = new Set([...(o.known || [])].map(keyOfName));
  for (const e of entries) {
    if (e.column === "*") { const t = keyOfName(e.table); if (!anyOf.has(t)) anyOf.set(t, []); anyOf.get(t).push(e); continue; }
    const k = keyOfName(e.column);
    if (!k) continue;
    if (!byName.has(k)) {
      byName.set(k, []);
      if (k.length >= 4) for (const d of deletions(k)) { if (!byDeletion.has(d)) byDeletion.set(d, new Set()); byDeletion.get(d).add(k); }
    }
    byName.get(k).push(e);
  }
  return { size: entries.length, byName, byDeletion, anyOf, known };
}

/* how well an entry agrees with where a column is: its table most, then its schema, catalog and server */
const agreement = (e, at) => {
  let s = 0;
  const same = (a, b) => a && b && keyOfName(a) === keyOfName(b);
  if (e.table) { if ((at.tables || []).some((t) => same(e.table, t))) s += 8; else if ((at.tables || []).length) s -= 8; }
  if (same(e.schema, at.schema)) s += 4;
  if (same(e.catalog, at.catalog) || same(e.server, at.server)) s += 2;
  return s;
};

/**
 * The entry a column gets, and how it was matched; null when it is not sensitive.
 * @param {ReturnType<typeof sensitiveIndex>} index
 * @param {string} column
 * @param {{ tables?: string[], schema?: string, catalog?: string, server?: string }} [at] where the column is: the names
 *   its table goes by (a file's, a sheet's, a table's title), and for a query's table its schema
 * @param {{ strict?: boolean }} [o]
 * @returns {{ entry: SensitiveEntry, how: "name" | "near" | "table" } | null}
 */
export function matchColumn(index, column, at = {}, o = {}) {
  const k = keyOfName(column);
  if (!k || !index.size) return null;
  const pick = (list, how) => {
    let best = null, score = -Infinity;
    for (const e of list) {
      const s = agreement(e, at);
      /* strictly, an entry naming a table matches only there; one naming none matches anywhere */
      if (o.strict && e.table && s < 8) continue;
      if (s > score) { best = e; score = s; }
    }
    return best ? { entry: best, how } : null;
  };
  const exact = index.byName.get(k);
  if (exact) { const r = pick(exact, "name"); if (r) return r; }
  /* every column of a table an entry names with `*` */
  for (const t of at.tables || []) { const any = index.anyOf.get(keyOfName(t)); if (any) return { entry: any[0], how: "table" }; }
  /* near names are for identifiers written in Latin letters (rrmo for rrno): a Hangul syllable apart is another word
     (주문번호 is not 주민번호) */
  if (k.length >= 4 && /^[a-z0-9]+$/.test(k) && !(index.known && index.known.has(k))) {
    const near = new Set();
    for (const d of deletions(k)) for (const n of index.byDeletion.get(d) || []) if (n !== k && editDistance(n, k, 1) <= 1) near.add(n);
    const list = [...near].flatMap((n) => index.byName.get(n));
    if (list.length) return pick(list, "near");
  }
  return null;
}

/**
 * Whether an employee may see a sensitive column unmasked: a permission naming the employee and the column's table
 * (and its schema, where the column's place has one), and the column, or no column for every one of the table's.
 * The folder has no servers, so a permission's server and catalog are not compared for a file's table.
 * @param {Permission[]} permissions
 * @param {string} employeeId
 * @param {string} column
 * @param {{ tables?: string[], schema?: string }} at
 */
export function granted(permissions, employeeId, column, at = {}) {
  const id = str(employeeId);
  if (!id || !permissions.length) return false;
  const same = (a, b) => str(a).replace(/`/g, "").toLowerCase() === str(b).replace(/`/g, "").toLowerCase();
  return permissions.some((p) => p.employeeId === id && p.table && p.table !== "*" && (at.tables || []).some((t) => same(p.table, t)) && (!at.schema || !p.schema || same(p.schema, at.schema)) && (!p.column || same(p.column, column)));
}
