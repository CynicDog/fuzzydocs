// SPDX-License-Identifier: Apache-2.0
// The company's schema laid over the folder (domain/schema): what ties its files and queries to real tables.
// - A table found in a sheet, a CSV or a document is an extract of the database table holding most of its columns
//   (two at least, and three in five of them): `t.db` says which, and how many of its columns it holds.
// - A SQL file's lineage: a column the query names without its table is the one table it reads whose schema has it
//   (`?.amount` becomes `MYSCHEMA.TBACCT.amount`); a `*` is its table's columns, each its own lineage.
// Laid again from the reading as it was when the schema changes; no schema, nothing laid.

import { normalName } from "../../domain/glossary/index.js";
import { tableName } from "../../domain/schema/index.js";

/**
 * @param {{ tables?: any[], sql?: any }[]} docs
 * @param {ReturnType<import("../../domain/schema/schema.js").schemaIndex> | null} schema
 * @returns {{ extracts: number, resolved: number }}
 */
export function applySchema(docs, schema) {
  let extracts = 0, resolved = 0;
  for (const d of docs) {
    for (const t of d.tables || []) {
      if (t.sql) continue;
      delete t.db;
      const e = schema && schema.size ? schema.extractOf(t.columns.map((c) => c.name)) : null;
      if (e) {
        /* the database's types, by the column's name as the dictionary compares names */
        const types = Object.fromEntries(e.table.columns.filter((c) => c.type).map((c) => [normalName(c.name), c.type + (c.length !== null ? `(${c.length}${c.scale !== null ? "," + c.scale : ""})` : "")]));
        t.db = { name: tableName(e.table), server: e.table.server, schema: e.table.schema, table: e.table.table, found: e.found, of: e.of, types };
        extracts++;
      }
    }
    if (!d.sql) continue;
    /* the lineage as metchurial-js read it, kept, so a schema laid again starts from it */
    if (!d.sql.lineageRead) d.sql.lineageRead = d.sql.lineage;
    if (!schema || !schema.size) { d.sql.lineage = d.sql.lineageRead; continue; }
    const reads = [...d.sql.reads.map((r) => r.full), ...d.sql.writes];
    d.sql.lineage = d.sql.lineageRead.map((l) => ({
      ...l,
      columns: l.columns.flatMap((c) => {
        /* a * in the output: its table's columns, each from itself */
        if (/\.\*$/.test(c.name) && c.from.length === 1 && c.from[0].endsWith(".*")) {
          const table = c.from[0].slice(0, -2), cols = schema.columnsOf(table);
          if (cols.length) { resolved += cols.length; return cols.map((x) => ({ name: x.name, from: [table + "." + x.name] })); }
        }
        return [{ ...c, from: c.from.map((f) => { if (!f.startsWith("?.")) return f; const col = f.slice(2), owner = schema.ownerOf(col, reads); if (!owner) return f; resolved++; return owner + "." + col; }) }];
      }),
    }));
  }
  return { extracts, resolved };
}
