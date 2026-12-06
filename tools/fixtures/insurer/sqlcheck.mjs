// SPDX-License-Identifier: Apache-2.0
// Holds Kestrelmoor's SQL documents to its databases (tools/fixtures/insurer/databases.mjs, written to
// fixtures/insurer/world/registry/schema.json), by the same engine the page reads SQL with (metchurial-js, vendored):
// - the file parses, with no errors, as the dialect its front matter declares (`dialect`: db2, postgres, tsql, spark);
// - every table it reads or writes is one of the server's tables, or one it creates itself (a staging or temporary
//   table, a view) or a system catalog's (SYSIBM, SYSCAT, information_schema, pg_catalog, sys);
// - every column it names is a column of its table;
// - every equality join between two tables of the estate follows a declared relationship (world/registry/relations.json),
//   or joins two columns that hold the same business term: the relationships the corpus teaches are the estate's.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { summarizeSql } from "../../../src/page/domain/sql/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(here, "..", "..", "..");
let engine = null;
/** metchurial-js, loaded once. */
function metchurial() {
  if (!engine) { globalThis.self = globalThis; vm.runInThisContext(readFileSync(path.join(REPO, "vendor", "metchurial-js", "metchurial.js"), "utf8")); engine = globalThis.Metchurial; }
  return engine;
}

/** The registry's tables: `schema.table` (lower case) → its columns, and the servers each is on. */
export function schemaTables(schemaJsonText) {
  const out = new Map();
  for (const t of JSON.parse(schemaJsonText)) {
    const key = `${t.schema}.${t.table}`.toLowerCase();
    if (!out.has(key)) out.set(key, { servers: new Set(), columns: new Set(), terms: new Map() });
    out.get(key).servers.add(t.server);
    for (const c of t.columns) { out.get(key).columns.add(c.name.toLowerCase()); out.get(key).terms.set(c.name.toLowerCase(), c.remarks || ""); }
  }
  return out;
}

/** The declared relationships as pairs of `schema.table.column` (lower case), each way. */
export function relationPairs(relationsJsonText) {
  const pairs = new Set();
  const last2 = (t) => t.toLowerCase().split(".").slice(-2).join(".");
  for (const r of JSON.parse(relationsJsonText)) r.columns.forEach((c, i) => { const a = `${last2(r.child)}.${c.toLowerCase()}`, b = `${last2(r.parent)}.${r.parentColumns[i].toLowerCase()}`; pairs.add(a + "=" + b); pairs.add(b + "=" + a); });
  return pairs;
}

/* the tables a script makes for itself: CREATE [GLOBAL TEMPORARY|TEMP] TABLE / VIEW / TABLE AS, DECLARE GLOBAL TEMPORARY
   TABLE (Db2), #temp tables (T-SQL), CREATE OR REPLACE TEMP VIEW (Spark) */
const created = (sql) => new Set([
  ...sql.matchAll(/\b(?:CREATE\s+(?:OR\s+REPLACE\s+)?(?:GLOBAL\s+)?(?:TEMPORARY\s+|TEMP\s+)?(?:TABLE|VIEW)(?:\s+IF\s+NOT\s+EXISTS)?|DECLARE\s+GLOBAL\s+TEMPORARY\s+TABLE)\s+([#\w.[\]"`]+)/gi),
  /* T-SQL's SELECT … INTO, within one statement: no semicolon between the SELECT and its INTO */
  ...sql.matchAll(/\bSELECT\b[^;]*?\bINTO\s+([#\w.[\]"`]+)\s+FROM\b/gi),
].map((m) => m[1].replace(/[[\]"`]/g, "").toLowerCase()));

/**
 * The problems of one SQL text against the registry.
 * @param {string} sql
 * @param {string} dialect db2 | postgres | tsql | spark
 * @param {Map<string, { servers: Set<string>, columns: Set<string> }>} tables
 */
export function checkSql(sql, dialect, tables, relations = null) {
  const s = summarizeSql(metchurial(), sql, dialect), problems = [];
  if (s.dialect !== dialect) problems.push(`does not parse as ${dialect} (read as ${s.dialect})`);
  if (s.errors) problems.push(`${s.errors} parse error(s) as ${s.dialect}`);
  const own = created(sql), known = (full) => tables.has(full) || own.has(full) || own.has(full.split(".").pop()) || full.startsWith("#") || /^(session|sysibm|syscat|sysibmadm|information_schema|pg_catalog|sys)\./.test(full);
  const fullOf = (t) => (typeof t === "string" ? t : t.full || t.name).toLowerCase();
  for (const t of [...s.reads.map(fullOf), ...s.writes.map(fullOf)]) {
    const key = t.split(".").slice(-2).join(".");
    if (!known(key)) problems.push(`no such table: ${t}`);
  }
  for (const { table, column } of s.columns) {
    const key = table.toLowerCase().split(".").slice(-2).join(".");
    if (tables.has(key) && !tables.get(key).columns.has(column.toLowerCase())) problems.push(`no such column: ${table}.${column}`);
  }
  /* joins: a declared relationship, or the same business term on both sides */
  if (relations) {
    const split = (q) => { const p = q.toLowerCase().split("."); return { table: p.slice(-3, -1).join("."), column: p[p.length - 1] }; };
    for (const j of s.joins) for (const [l, r] of j.on) {
      const a = split(l), b = split(r);
      if (!tables.has(a.table) || !tables.has(b.table) || a.table === b.table && a.column === b.column) continue;
      if (relations.has(`${a.table}.${a.column}=${b.table}.${b.column}`)) continue;
      const ta = tables.get(a.table).terms.get(a.column), tb = tables.get(b.table).terms.get(b.column);
      if (ta && ta === tb) continue;
      problems.push(`a join neither declared nor on one business term: ${l} (${ta || "?"}) = ${r} (${tb || "?"})`);
    }
  }
  return { problems: [...new Set(problems)], summary: s };
}
