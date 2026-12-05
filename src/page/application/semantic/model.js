// SPDX-License-Identifier: Apache-2.0
// The company's data as an Apache Ossie semantic model (core spec 0.1.1), read from the IT meta, the source of truth:
// - datasets: the tables of the schema (SYSCAT), each by its server, schema and name;
// - fields: each column, its label the column's description in the DDL (REMARKS, its Korean name) or its standard's
//   logical name; through its standard (as named, or near), the business term it is, with its names as synonyms and
//   its definition, its role (key, label, value), and whether it is personal data under which rule;
// - relationships: where a table holds a key standard whose home is another table of the same server (the table whose
//   primary key, KEYSEQ, is that standard alone), the table points to it; a join the folder's queries make between
//   two tables of the schema confirms one, or adds one;
// - metrics: the business terms' formulas, and the aggregates the folder's queries compute.
// What is written is what the page read; nothing is invented.

import { termNames } from "../../domain/glossary/index.js";
import { keyOfName } from "../../domain/privacy/index.js";

/* a name for the model: lower case, its underscores kept (CUST_NO is cust_no), anything else between words an underscore */
const modelIdent = (s) => String(s || "").trim().toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, "_").replace(/^_+|_+$/g, "") || "column";
const modelQuoted = (s) => '"' + String(s).replace(/"/g, '""') + '"';
const typeOf = (c) => (c.type ? c.type + (c.length !== null && c.length !== undefined ? `(${c.length}${c.scale !== null && c.scale !== undefined ? "," + c.scale : ""})` : "") : "");

/**
 * @param {{
 *   name: string,
 *   schema: { tables: { server: string, schema: string, table: string, columns: { name: string, type: string, length: number | null, scale: number | null, remarks?: string, key?: number }[] }[] },
 *   standards: { column: any, term: any, role: string }[],
 *   conformance: { columns: { server: string, schema: string, table: string, column: string, status: string, standard: any, near: any }[] } | null,
 *   terms?: any[],
 *   docs?: { path: string, sql?: { joins: { on: [string, string][] }[], aggregates: { fn: string, over: string, as: string }[] } }[],
 * }} o
 */
export function semanticModel(o) {
  const tables = o.schema.tables, byStd = new Map(o.standards.map((r) => [r.column.physical.toUpperCase(), r]));
  const confOf = new Map((o.conformance ? o.conformance.columns : []).map((c) => [[c.server, c.schema, c.table, c.column].join("|"), c]));
  /* a dataset a table, named by its schema and table, its server added where two servers have the same */
  const twice = new Set(), seen = new Set();
  for (const t of tables) { const k = keyOfName(t.schema + "." + t.table); if (seen.has(k)) twice.add(k); seen.add(k); }
  const dsName = (t) => modelIdent((twice.has(keyOfName(t.schema + "." + t.table)) ? t.server + "_" : "") + t.schema + "_" + t.table);
  const tableKey = (t) => [t.server, t.schema, t.table].join("|");
  /* a column's standard, as named or near, and its row (term, role) */
  const standardOf = (t, c) => { const k = confOf.get([t.server, t.schema, t.table, c.name].join("|")); const std = k ? k.standard || k.near : null; return { k, std, row: std ? byStd.get(std.physical.toUpperCase()) || null : null }; };
  let named = 0;
  const datasets = tables.map((t) => {
    const fields = t.columns.map((c) => {
      const { k, std, row } = standardOf(t, c), term = row && row.term;
      const field = { name: modelIdent(c.name), expression: { dialects: [{ dialect: "ANSI_SQL", expression: modelQuoted(c.name) }] }, label: c.remarks || (std && std.logical) || c.name };
      if (/^(DATE|TIMESTAMP|TIME)/i.test(c.type || "")) field.dimension = { is_time: true };
      const notes = [];
      if (term) {
        named++;
        field.description = term.korean || term.name;
        notes.push(`Term ${term.name}${term.path && term.path.length ? " (" + term.path.join(" > ") + ")" : ""}${row.role !== "value" ? ", its " + row.role : ""}`);
        if (term.about) notes.push(term.about);
      }
      if (std && std.sensitive) notes.push(`Personal data${std.encType ? " (" + std.encType + (std.rule ? ", " + std.rule : "") + ")" : ""}: mask it as the company's rule says; do not return it unmasked.`);
      const synonyms = [...new Set([...(term ? termNames({ ...term, standard: [] }) : []), ...(std ? [std.physical, std.logical] : []), c.remarks].filter(Boolean))];
      if (notes.length || synonyms.length) field.ai_context = { ...(notes.length ? { instructions: notes.join("; ") } : {}), ...(synonyms.length ? { synonyms } : {}) };
      const ext = { type: typeOf(c) || null, ...(c.remarks ? { remarks: c.remarks } : {}), ...(c.key ? { primary_key: c.key } : {}) };
      if (std) Object.assign(ext, { standard: std.physical, conformance: k ? k.status : null, ...(k && k.near ? { near: k.near.physical } : {}) });
      if (row) ext.role = row.role;
      if (term) ext.term = term.name;
      if (std && std.sensitive) ext.sensitive = { enc_type: std.encType || null, rule: std.rule || null };
      field.custom_extensions = [{ vendor_name: "COMMON", data: JSON.stringify(ext) }];
      return field;
    });
    const pk = t.columns.filter((c) => c.key).sort((a, b) => a.key - b.key).map((c) => c.name);
    return {
      name: dsName(t),
      source: [t.server, t.schema, t.table].filter(Boolean).join("."),
      ...(pk.length ? { primary_key: pk.map(modelIdent) } : {}),
      description: `${t.schema}.${t.table} on ${t.server || "the server"}`,
      fields,
      custom_extensions: [{ vendor_name: "COMMON", data: JSON.stringify({ server: t.server, schema: t.schema, table: t.table }) }],
    };
  });
  /* the relationships: key standards to their home tables, server by server */
  const relationships = [], relKey = new Set();
  const addRel = (from, to, fromCols, toCols, why, how) => {
    const k = tableKey(from) + ">" + tableKey(to) + ":" + fromCols.join(",");
    if (relKey.has(k)) return null;
    relKey.add(k);
    const r = { name: modelIdent(dsName(from) + "_" + dsName(to)), from: dsName(from), to: dsName(to), from_columns: fromCols.map(modelIdent), to_columns: toCols.map(modelIdent), ai_context: { instructions: why }, custom_extensions: [{ vendor_name: "COMMON", data: JSON.stringify({ how, confirmed_by: [] }) }] };
    relationships.push(r);
    return r;
  };
  const byServer = new Map();
  for (const t of tables) { if (!byServer.has(t.server)) byServer.set(t.server, []); byServer.get(t.server).push(t); }
  for (const ts of byServer.values()) {
    for (const row of o.standards.filter((r) => r.role === "key")) {
      const p = row.column.physical.toUpperCase();
      const colOf = (t) => t.columns.find((c) => { const s = standardOf(t, c).std; return s && s.physical.toUpperCase() === p; });
      const homes = ts.filter((t) => { const pk = t.columns.filter((c) => c.key); const c = colOf(t); return c && pk.length === 1 && pk[0] === c; });
      if (homes.length !== 1) continue;
      const home = homes[0], hc = colOf(home);
      for (const t of ts) {
        const c = t === home ? null : colOf(t);
        if (c) addRel(t, home, [c.name], [hc.name], `${c.name} is the standard ${row.column.physical}${row.term ? " (" + row.term.name + ")" : ""}, the primary key of ${home.schema}.${home.table}.`, "key");
      }
    }
  }
  /* the folder's queries: their joins between tables of the schema confirm a relationship, or add one */
  const tableByName = new Map();
  for (const t of tables) { tableByName.set(keyOfName(t.schema + "." + t.table), t); if (!tableByName.has(keyOfName(t.table))) tableByName.set(keyOfName(t.table), t); }
  const find = (qualified) => { const parts = String(qualified).split("."); const col = parts.pop(); const name = parts.slice(-2).join("."); return { t: tableByName.get(keyOfName(name)) || tableByName.get(keyOfName(parts[parts.length - 1] || "")), col }; };
  const metricsFromQueries = [];
  for (const d of o.docs || []) {
    if (!d.sql) continue;
    for (const j of d.sql.joins) for (const [l, r] of j.on) {
      const a = find(l), b = find(r);
      if (!a.t || !b.t || a.t === b.t) continue;
      const hit = relationships.find((x) => (x.from === dsName(a.t) && x.to === dsName(b.t)) || (x.from === dsName(b.t) && x.to === dsName(a.t)));
      const ext = (x) => JSON.parse(x.custom_extensions[0].data);
      if (hit) { const e = ext(hit); if (!e.confirmed_by.includes(d.path)) e.confirmed_by.push(d.path); hit.custom_extensions[0].data = JSON.stringify(e); }
      else { const nr = addRel(a.t, b.t, [a.col], [b.col], `Joined so in ${d.path}.`, "query"); if (nr) { const e = ext(nr); e.confirmed_by.push(d.path); nr.custom_extensions[0].data = JSON.stringify(e); } }
    }
    for (const a of d.sql.aggregates) {
      const col = a.over ? a.over.split(".").pop() : "*", name = modelIdent(a.as || a.fn.toLowerCase() + "_" + col);
      if (metricsFromQueries.some((m) => m.name === name)) continue;
      metricsFromQueries.push({ name, expression: { dialects: [{ dialect: "ANSI_SQL", expression: `${a.fn}(${col === "*" ? "*" : modelQuoted(col)})` }] }, description: `${a.fn} over ${a.over || "*"}, in ${d.path}` });
    }
  }
  const metrics = (o.terms || []).filter((t) => t.formula).map((t) => ({
    name: modelIdent(t.name),
    expression: { dialects: [{ dialect: "ANSI_SQL", expression: t.formula }] },
    description: (t.korean || t.name) + (t.about ? ": " + t.about : ""),
    ai_context: { instructions: "The business dictionary's formula, in its terms' names.", synonyms: termNames({ ...t, standard: [] }) },
  }));
  const allMetrics = [...metrics, ...metricsFromQueries.filter((m) => !metrics.some((x) => x.name === m.name))];
  return {
    semantic_model: [{
      name: modelIdent(o.name || "company"),
      description: "The company's tables as the IT meta defines them, their columns named by the business dictionary.",
      ai_context: { instructions: "Built by fuzzydocs from the schema (SYSCAT), the IT meta (the standard columns: types, personal data) and the business dictionary joined to it; a field's synonyms are its term's names." },
      datasets,
      ...(relationships.length ? { relationships } : {}),
      ...(allMetrics.length ? { metrics: allMetrics } : {}),
    }],
    stats: { datasets: datasets.length, fields: datasets.reduce((n, d) => n + d.fields.length, 0), named, relationships: relationships.length, metrics: allMetrics.length },
  };
}
