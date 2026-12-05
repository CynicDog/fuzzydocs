// SPDX-License-Identifier: Apache-2.0
// What is sensitive in the folder, by two sources:
// - the dictionary: a term marked 개인정보 makes every column its names head sensitive (#53);
// - the company's sensitive file (domain/privacy's registry, after metchurial): a column matched by name, near name
//   or strictly, with the entry's enc_type and rule; unless the employee id set has a permission for it.
// Every value in a sensitive column is a sensitive value, masked wherever it is shown or exported, by its column's
// type and rule.

import { normalName, termNames } from "../../domain/glossary/index.js";
import { formFor, formOf, granted, matchColumn } from "../../domain/privacy/index.js";

/**
 * The names a table goes by, where its columns are matched: its file's name (without its extension), its sheet, its
 * title; a query's table by its own name, with its schema.
 * @returns {{ tables: string[], schema?: string }}
 */
export function placeOfTable(doc, t) {
  if (t.sql) { const parts = String(t.title).split("."); return { tables: [parts[parts.length - 1]], ...(parts.length > 1 ? { schema: parts[parts.length - 2] } : {}) }; }
  /* an extract of a database table (application/schema) goes by that table's name too, in its schema */
  return { tables: [doc.name.replace(/\.[^.]+$/, ""), t.sheet, t.title, t.db && t.db.table].filter(Boolean), ...(t.db && t.db.schema ? { schema: t.db.schema } : {}) };
}

/**
 * @param {{ name: string, tables?: { columns: { name: string }[], rows: any[][], sheet?: string, title?: string, sql?: boolean }[] }[]} docs
 * @param {{ sensitive?: boolean }[]} terms
 * @param {{ index?: ReturnType<import("../../domain/privacy/registry.js").sensitiveIndex>, strict?: boolean, permissions?: any[], employeeId?: string }} [registry]
 * @returns {{ names: Set<string>, values: Map<string, { encType: string, rule: string }>, columns: number, matches: { doc: number, table: number, col: number, header: string, encType: string, rule: string, how: string, from: "dictionary" | "file", granted: boolean, entry?: any }[], suspects: { doc: number, table: number, col: number, header: string, kind: string, share: number, sample: string, place: { tables: string[], schema?: string } }[] }}
 */
export function sensitiveOf(docs, terms, registry = {}) {
  const names = new Set();
  for (const t of terms || []) if (t.sensitive) for (const n of termNames(t)) names.add(normalName(n));
  const values = new Map(), matches = [], suspects = [];
  const ix = registry.index && registry.index.size ? registry.index : null;
  docs.forEach((d, i) => {
    (d.tables || []).forEach((t, k) => {
      const at = placeOfTable(d, t);
      t.columns.forEach((c, j) => {
        /* the registry first (the sensitive file, the IT meta, the bridge: they carry a rule), then the dictionary */
        let m = null;
        const r = ix ? matchColumn(ix, c.name, at, { strict: registry.strict }) : null;
        if (r) m = { encType: r.entry.encType, rule: r.entry.rule, how: r.how, from: "file", entry: r.entry };
        else if (names.has(normalName(c.name))) { const f = formFor(c.name); m = { encType: f ? f.kind : "", rule: "", how: "name", from: "dictionary" }; }
        if (!m) {
          /* not named sensitive, but its values have a sensitive form: a suspect, to be added to the file */
          const f = formOf((t.rows || []).slice(0, 200).map((r) => r[j]));
          if (f) suspects.push({ doc: i, table: k, col: j, header: c.name, ...f, place: at });
          return;
        }
        const ok = granted(registry.permissions || [], registry.employeeId, c.name, at);
        matches.push({ doc: i, table: k, col: j, header: c.name, ...m, granted: ok });
        if (ok) return;
        for (const r of t.rows || []) { const v = String(r[j] ?? "").trim(); if (v && !values.has(v)) values.set(v, { encType: m.encType, rule: m.rule }); }
      });
    });
  });
  return { names, values, columns: matches.filter((m) => !m.granted).length, matches, suspects };
}

/**
 * Suspects as entries of a sensitive file, to be added to it: each column by its table (its database table when it is
 * an extract of one) and the kind its values have.
 * @param {ReturnType<typeof sensitiveOf>["suspects"]} suspects
 */
export function suspectEntries(suspects) {
  const seen = new Set(), out = [];
  for (const s of suspects) {
    const table = s.place.tables[s.place.tables.length - 1] || "", key = [s.place.schema, table, s.header, s.kind].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...(s.place.schema ? { schema: s.place.schema } : {}), table, column: s.header, enc_type: s.kind });
  }
  return out;
}

/**
 * What the folder's queries expose: each output column whose lineage comes from a sensitive column (the final
 * projection a query returns, as metchurial's reshape sees it).
 * @param {{ path: string, sql?: { lineage: { statement: number, target: string, columns: { name: string, from: string[] }[] }[] } }[]} docs
 * @param {(column: string, at: { tables: string[], schema?: string }) => { encType: string, rule: string } | null} ruleOf
 * @returns {{ doc: number, statement: number, target: string, output: string, from: string, encType: string, rule: string }[]}
 */
export function queryExposures(docs, ruleOf) {
  const out = [];
  docs.forEach((d, i) => {
    if (!d.sql) return;
    for (const l of d.sql.lineage || []) {
      for (const c of l.columns) {
        for (const f of c.from) {
          const parts = f.split("."), col = parts.pop(), table = parts.pop() || "", schema = parts.pop() || "";
          if (!col || col === "*") continue;
          const r = ruleOf(col, { tables: table && table !== "?" ? [table] : [], ...(schema ? { schema } : {}) });
          if (r) out.push({ doc: i, statement: l.statement, target: l.target, output: c.name, from: f, encType: r.encType, rule: r.rule });
        }
      }
    }
  });
  return out;
}

/**
 * Entries of the sensitive file that name a column their table does not have in the company's schema: stale, or
 * misspelt.
 * @param {{ table: string, schema: string, column: string }[]} entries
 * @param {{ find: (name: string) => { columns: { name: string }[] }[] } | null} schema
 * @param {(s: string) => string} key how names are compared
 */
export function staleEntries(entries, schema, key) {
  if (!schema) return [];
  return entries.filter((e) => {
    if (!e.table || e.column === "*") return false;
    const ts = schema.find(e.schema ? e.schema + "." + e.table : e.table);
    return ts.length > 0 && !ts.some((t) => t.columns.some((c) => key(c.name) === key(e.column)));
  });
}
