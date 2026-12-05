// SPDX-License-Identifier: Apache-2.0
// The company's database schema, as metchurial reads it (its docs/reshape/README.md, "schema"): the tables kept, each
// with its server and its columns, a column perhaps with its type. Read in every form metchurial reads:
// - `{"SCHEMA.TABLE": {"server": …, "columns": [name | {"name": …} | {NAME: {type, length, scale}}]}}` (the key may
//   be CATALOG.SCHEMA.TABLE);
// - a list of such objects, one table each;
// - a table, or a list of tables: `{server, catalog, schema, table, columns}`;
// - `{tables: [...], defaults: {catalog, schema}}`;
// - the managed schema's CSV or TSV, a row a column: `SERVER,SCHEMA,TABLE,COLNAME,TYPENAME,LENGTH,SCALE`, and the
//   same rows as JSON objects (SYSCAT's `TABSCHEMA`, `TABNAME` too).
// The schema is what ties the folder's sheets and queries to real tables (application/schema).

import { keyOfName, registryRows } from "../privacy/index.js";

/**
 * @typedef {{ name: string, type: string, length: number | null, scale: number | null, remarks?: string, key?: number }} SchemaColumn
 * `remarks`: the column's description in the DDL (Db2's REMARKS, COMMENT ON COLUMN): the Korean name of an English
 * physical name, by the company's convention. `key`: its place in the table's primary key (Db2's KEYSEQ), from 1.
 * @typedef {{ server: string, catalog: string, schema: string, table: string, columns: SchemaColumn[] }} SchemaTable
 */

const schemaStr = (v) => (v === null || v === undefined ? "" : String(v).trim());
const num = (v) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
const schemaColumnOf = (c) => {
  if (typeof c === "string") return { name: c, type: "", length: null, scale: null };
  if (!c || typeof c !== "object") return null;
  const said = (o) => schemaStr(o && (o.remarks ?? o.description ?? o.comment ?? o.REMARKS));
  const withRemarks = (col, o) => {
    const r = said(o), k = num(o && (o.key ?? o.keyseq ?? o.KEYSEQ));
    return { ...col, ...(r ? { remarks: r } : {}), ...(k ? { key: k } : {}) };
  };
  if (c.name !== undefined) return withRemarks({ name: schemaStr(c.name), type: schemaStr(c.type), length: num(c.length), scale: num(c.scale) }, c);
  const [name, d] = Object.entries(c)[0] || [];
  if (!name) return null;
  return withRemarks({ name, type: schemaStr(d && d.type), length: num(d && d.length), scale: num(d && d.scale) }, d);
};
/* a dotted key as CATALOG.SCHEMA.TABLE, SCHEMA.TABLE or TABLE */
const named = (key) => { const p = String(key).split("."); return { table: p.pop() || "", schema: p.pop() || "", catalog: p.pop() || "" }; };

/**
 * @param {string} text
 * @returns {{ tables: SchemaTable[], defaults: { catalog: string, schema: string } }}
 */
export function readSchema(text) {
  const t = String(text ?? "").replace(/^﻿/, "").trim();
  if (!t) return { tables: [], defaults: { catalog: "", schema: "" } };
  const tables = new Map(), defaults = { catalog: "", schema: "" };
  const add = (where, columns) => {
    const key = [where.server, where.catalog, where.schema, where.table].map(keyOfName).join(".");
    if (!where.table) return;
    if (!tables.has(key)) tables.set(key, { server: schemaStr(where.server), catalog: schemaStr(where.catalog), schema: schemaStr(where.schema), table: schemaStr(where.table), columns: [] });
    const at = tables.get(key);
    for (const c of columns) { const col = schemaColumnOf(c); if (col && col.name && !at.columns.some((x) => keyOfName(x.name) === keyOfName(col.name))) at.columns.push(col); }
  };
  /* the rows of a column each: SERVER, SCHEMA, TABLE, COLNAME (TABSCHEMA, TABNAME), TYPENAME, LENGTH, SCALE */
  const columnRows = (rows) => {
    for (const r of rows) {
      const table = schemaStr(r.table ?? r.tabname), column = schemaStr(r.colname ?? r.column);
      if (!table || !column) continue;
      add({ server: schemaStr(r.server), catalog: schemaStr(r.catalog), schema: schemaStr(r.schema ?? r.tabschema), table }, [{ name: column, type: schemaStr(r.typename ?? r.type), length: r.length, scale: r.scale, remarks: r.remarks ?? r.description ?? r.comment, keyseq: r.keyseq }]);
    }
  };
  const tableObject = (o) => add({ server: schemaStr(o.server), catalog: schemaStr(o.catalog), schema: schemaStr(o.schema), table: schemaStr(o.table) }, o.columns || []);
  const keyed = (o) => { for (const [k, v] of Object.entries(o)) if (v && typeof v === "object" && !Array.isArray(v)) add({ server: schemaStr(v.server), catalog: schemaStr(v.catalog) || named(k).catalog, schema: schemaStr(v.schema) || named(k).schema, table: named(k).table }, v.columns || []); };
  if (t[0] !== "[" && t[0] !== "{") columnRows(registryRows(t));
  else {
    const v = JSON.parse(t);
    const one = (o) => {
      if (!o || typeof o !== "object") return;
      const lower = Object.fromEntries(Object.entries(o).map(([k, x]) => [k.toLowerCase(), x]));
      if (lower.colname !== undefined || lower.tabname !== undefined) columnRows([lower]);
      else if (lower.table !== undefined && lower.columns !== undefined) tableObject(lower);
      else keyed(o);
    };
    if (Array.isArray(v)) for (const o of v) one(o);
    else if (Array.isArray(v.tables)) { Object.assign(defaults, { catalog: schemaStr(v.defaults && v.defaults.catalog), schema: schemaStr(v.defaults && v.defaults.schema) }); for (const o of v.tables) one(o); }
    else one(v);
  }
  return { tables: [...tables.values()], defaults };
}

/** A table's full name: its catalog (else server), schema and table, those it has. */
export const tableName = (t) => [t.catalog || t.server, t.schema, t.table].filter(Boolean).join(".");

/**
 * The schema indexed: tables by their name (and schema.name), and by each column's name.
 * @param {SchemaTable[]} tables
 */
export function schemaIndex(tables) {
  const byName = new Map(), byColumn = new Map();
  tables.forEach((t, i) => {
    for (const k of [keyOfName(t.table), keyOfName(t.schema + "." + t.table)]) { if (!byName.has(k)) byName.set(k, []); byName.get(k).push(i); }
    for (const c of t.columns) { const k = keyOfName(c.name); if (!byColumn.has(k)) byColumn.set(k, []); byColumn.get(k).push(i); }
  });
  /** The tables a name (TABLE or SCHEMA.TABLE) is. */
  const find = (name) => (byName.get(keyOfName(name)) || []).map((i) => tables[i]);
  /**
   * The database table a folder's table is an extract of: the one holding most of its columns, when it holds at least
   * two and at least `share` of them; null when none.
   */
  const extractOf = (headers, share = 0.6) => {
    const counts = new Map(), keys = [...new Set(headers.map(keyOfName).filter(Boolean))];
    for (const k of keys) for (const i of new Set(byColumn.get(k) || [])) counts.set(i, (counts.get(i) || 0) + 1);
    let best = -1, n = 0;
    for (const [i, c] of counts) if (c > n || (c === n && tables[i].columns.length < tables[best].columns.length)) { best = i; n = c; }
    return best >= 0 && n >= 2 && n / keys.length >= share ? { table: tables[best], found: n, of: keys.length } : null;
  };
  /** A column's table among those a query reads: the one of them whose schema has it, when only one does. */
  const ownerOf = (column, readTables) => {
    const k = keyOfName(column), owners = readTables.filter((r) => find(r).some((t) => t.columns.some((c) => keyOfName(c.name) === k)));
    return owners.length === 1 ? owners[0] : "";
  };
  /** A table's columns, by its name. */
  const columnsOf = (name) => { const t = find(name)[0]; return t ? t.columns : []; };
  return { tables, size: tables.length, find, extractOf, ownerOf, columnsOf };
}
