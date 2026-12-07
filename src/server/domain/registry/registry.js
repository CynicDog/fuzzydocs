// SPDX-License-Identifier: Apache-2.0
// The page's registry files as the repository's rows, and back as text the page reads:
// - **schema**: read as the page reads it (readSchema: JSON in every form, or the managed schema's CSV), kept as
//   tables and their columns, and written back as JSON tables (`{tables, defaults}`), which readSchema reads to the
//   same tables; a table's description, which readSchema leaves aside, is kept from a JSON file that has one;
// - **sensitive**: read as the page reads it (readSensitive), kept as entries, written back as JSON entries; how many
//   rows were skipped is kept, since the page shows it;
// - **ui-sensitive**: the columns marked sensitive in the page, JSON entries as the page writes them.
// The file's name and when it was opened are kept beside them.

import { keyOfName, readSensitive } from "../../../page/domain/privacy/index.js";
import { readSchema } from "../../../page/domain/schema/index.js";
import { NotFoundError, ShapeError } from "../errors/index.js";

export const REGISTRY_KINDS = Object.freeze(["schema", "sensitive", "ui-sensitive"]);

/* a JSON schema file's table descriptions, by server, schema and table as the page compares names */
function descriptions(text) {
  const out = new Map();
  const t = String(text ?? "").replace(/^﻿/, "").trim();
  if (t[0] !== "[" && t[0] !== "{") return out;
  let v;
  try { v = JSON.parse(t); } catch (_e) { return out; }
  const list = Array.isArray(v) ? v : Array.isArray(v && v.tables) ? v.tables : [v];
  for (const o of list) {
    if (!o || typeof o !== "object") continue;
    const lower = Object.fromEntries(Object.entries(o).map(([k, x]) => [k.toLowerCase(), x]));
    const d = lower.description ?? lower.remarks ?? lower.comment;
    if (lower.table !== undefined && typeof d === "string" && d.trim()) out.set([lower.server, lower.schema, lower.table].map(keyOfName).join("."), d.trim());
  }
  return out;
}

/**
 * A registry file's rows.
 * @param {string} kind
 * @param {string} text
 */
export function registryFileRows(kind, text) {
  if (kind === "schema") {
    const got = readSchema(text), said = descriptions(text);
    return {
      skipped: 0, defaults: got.defaults,
      tables: got.tables.map((t) => ({ server: t.server, catalog: t.catalog, schema: t.schema, table: t.table, description: said.get([t.server, t.schema, t.table].map(keyOfName).join(".")) ?? null, columns: t.columns })),
    };
  }
  if (kind === "sensitive") { const got = readSensitive(text); return { skipped: got.skipped, entries: got.entries }; }
  if (kind === "ui-sensitive") {
    const list = JSON.parse(String(text || "[]"));
    if (!Array.isArray(list)) throw new ShapeError("the page's sensitive marks are a list");
    const s = (v) => (v === null || v === undefined ? "" : String(v));
    return { skipped: 0, entries: list.map((e) => ({ server: s(e.server), catalog: s(e.catalog), schema: s(e.schema), table: s(e.table), column: s(e.column), encType: s(e.encType), rule: s(e.rule) })) };
  }
  throw new NotFoundError("no registry file of the kind " + kind);
}

/**
 * A registry file's text from its rows, as the page reads it back to the same tables or entries.
 * @param {string} kind
 * @param {{ tables?: any[], entries?: any[], defaults?: { catalog: string, schema: string } }} rows
 */
export function registryFileText(kind, rows) {
  if (kind === "schema") {
    const col = (c) => ({ name: c.name, type: c.type, length: c.length, scale: c.scale, ...(c.remarks ? { remarks: c.remarks } : {}), ...(c.key ? { keyseq: c.key } : {}) });
    const tables = rows.tables.map((t) => ({ server: t.server, catalog: t.catalog, schema: t.schema, table: t.table, ...(t.description ? { description: t.description } : {}), columns: t.columns.map(col) }));
    return JSON.stringify({ tables, defaults: rows.defaults || { catalog: "", schema: "" } });
  }
  if (kind === "sensitive") return JSON.stringify(rows.entries.map((e) => ({ server: e.server, catalog: e.catalog, schema: e.schema, table: e.table, column: e.column, enc_type: e.encType, rule: e.rule })));
  return JSON.stringify(rows.entries.map((e) => ({ ...e, from: "ui" })));
}
