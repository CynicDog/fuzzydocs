// SPDX-License-Identifier: Apache-2.0
// What is sensitive in the folder, by two sources:
// - the dictionary: a term marked 개인정보 makes every column its names head sensitive (#53);
// - the company's sensitive file (domain/privacy's registry, after metchurial): a column matched by name, near name
//   or strictly, with the entry's enc_type and rule; unless the employee id set has a permission for it.
// Every value in a sensitive column is a sensitive value, masked wherever it is shown or exported, by its column's
// type and rule.

import { normalName, termNames } from "../../domain/glossary/index.js";
import { granted, matchColumn } from "../../domain/privacy/index.js";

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
 * @returns {{ names: Set<string>, values: Map<string, { encType: string, rule: string }>, columns: number, matches: { doc: number, table: number, col: number, header: string, encType: string, rule: string, how: string, from: "dictionary" | "file", granted: boolean, entry?: any }[] }}
 */
export function sensitiveOf(docs, terms, registry = {}) {
  const names = new Set();
  for (const t of terms || []) if (t.sensitive) for (const n of termNames(t)) names.add(normalName(n));
  const values = new Map(), matches = [];
  const ix = registry.index && registry.index.size ? registry.index : null;
  if (!names.size && !ix) return { names, values, columns: 0, matches };
  docs.forEach((d, i) => {
    (d.tables || []).forEach((t, k) => {
      const at = placeOfTable(d, t);
      t.columns.forEach((c, j) => {
        let m = null;
        if (names.has(normalName(c.name))) m = { encType: "", rule: "", how: "name", from: "dictionary" };
        else if (ix) { const r = matchColumn(ix, c.name, at, { strict: registry.strict }); if (r) m = { encType: r.entry.encType, rule: r.entry.rule, how: r.how, from: "file", entry: r.entry }; }
        if (!m) return;
        const ok = m.from === "file" && granted(registry.permissions || [], registry.employeeId, c.name, at);
        matches.push({ doc: i, table: k, col: j, header: c.name, ...m, granted: ok });
        if (ok) return;
        for (const r of t.rows || []) { const v = String(r[j] ?? "").trim(); if (v && !values.has(v)) values.set(v, { encType: m.encType, rule: m.rule }); }
      });
    });
  });
  return { names, values, columns: matches.filter((m) => !m.granted).length, matches };
}
