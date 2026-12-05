// SPDX-License-Identifier: Apache-2.0
// The folder's tables and the company's dictionary as an Apache Ossie semantic model (formerly Open Semantic
// Interchange, OSI; core-spec 0.1.1): a vendor-neutral YAML file a semantic layer, a BI tool or an AI agent can read.
// - datasets: each table found whose columns the dictionary names (or every table, with no dictionary), its source the
//   file and where in it; its fields every column, the expression its quoted name (ANSI SQL), its label the column's
//   name as written, a date column a time dimension;
// - a field named by a term carries the term: its names and synonyms as ai_context.synonyms, its place in the
//   dictionary, declared type and definition as ai_context.instructions, and in a COMMON custom extension the declared
//   type, the kind of values seen and whether they agree;
// - metrics: each term with a formula, the formula as the dictionary writes it; one the page ran on a table of the
//   folder (./formulas.js) is marked checked, with the tables it ran on;
// - relationships: the joins the folder's queries make, and the ones proposed from the dictionary (./relationships.js)
//   that a person accepted, each with its evidence.
// What is written is what the page read; nothing is invented.

import { normalName, termNames, typeKind } from "../../domain/glossary/index.js";
import { formulaRuns } from "./formulas.js";
import { placeOfTable } from "./sensitive.js";

const ident = (s) => normalName(s).replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "") || "column";
const quoted = (s) => '"' + String(s).replace(/"/g, '""') + '"';

/**
 * @param {{ path: string, name: string, tables?: object[] }[]} docs
 * @param {import("../../domain/glossary/glossary.js").Term[]} terms
 * @param {string} name the model's name (the folder's)
 * @param {import("./relationships.js").RelCandidate[]} [accepted] relationships proposed and accepted
 * @param {{ sensitive?: (column: string, at: { tables: string[], schema?: string }) => { encType: string, rule: string, from: string } | null }} [o]
 *   `sensitive`: how a column is sensitive (the dictionary's 개인정보, the company's sensitive file), whether masking is
 *   on for the session or not
 */
export function ossieModel(docs, terms, name, accepted = [], o = {}) {
  const byName = new Map();
  for (const t of terms || []) for (const n of termNames(t)) if (!byName.has(normalName(n))) byName.set(normalName(n), t);
  const datasets = [], used = new Set(), datasetAt = new Map();
  docs.forEach((d) => {
    (d.tables || []).forEach((t, k) => {
      const hits = t.columns.map((c) => byName.get(normalName(c.name)) || null);
      if (terms && terms.length && !hits.some(Boolean)) return;
      /* a table a query uses is a dataset by its own name, one however many queries use it: its fields gathered */
      if (t.sql) {
        const sqlName = ident(t.title), had = datasets.find((x) => x.name === sqlName);
        if (had) { for (const c of t.columns) if (!had.fields.some((f) => f.label === c.name)) had.fields.push({ name: ident(c.name), expression: { dialects: [{ dialect: "ANSI_SQL", expression: quoted(c.name) }] }, label: c.name }); return; }
      }
      let dsName = t.sql ? ident(t.title) : ident(d.name.replace(/\.[^.]+$/, "") + (d.tables.length > 1 ? "_" + (k + 1) : ""));
      while (used.has(dsName)) dsName += "_";
      used.add(dsName);
      const where = [t.sheet, t.range].filter(Boolean).join("!");
      const fieldNames = new Set();
      datasetAt.set(d.path + "#" + k, dsName);
      datasets.push({
        name: dsName,
        /* an extract of a database table (the company's schema) has that table as its source; the file is its provenance */
        source: t.sql ? t.title : t.db ? t.db.name : d.path + (where ? "#" + where : ""),
        description: t.sql ? `Used by the query ${d.path}` : t.db ? `${t.db.name}, as extracted in ${d.path}${where ? " (" + where + ")" : ""}: ${t.db.found} of its ${t.db.of} columns are the table's` : [t.title, where].filter(Boolean).join(" · ") || d.name,
        /* where the dataset came from: the file, the place in it, when it was changed and by whom */
        custom_extensions: [{ vendor_name: "COMMON", data: JSON.stringify({ provenance: { file: d.path, place: where || (t.slide ? "slide " + t.slide : ""), modified: (d.meta && (d.meta.modified || d.meta.created)) || (d.modified ? new Date(d.modified).toISOString() : null), author: (d.meta && (d.meta.lastModifiedBy || d.meta.creator)) || null } }) }],
        fields: t.columns.map((c, j) => {
          let f = ident(c.name);
          while (fieldNames.has(f)) f += "_";
          fieldNames.add(f);
          const term = hits[j], field = { name: f, expression: { dialects: [{ dialect: "ANSI_SQL", expression: quoted(c.name) }] }, label: c.name };
          if (c.type === "date") field.dimension = { is_time: true };
          /* what is known of the field beyond Ossie's own keys, in one COMMON extension */
          const ext = {};
          const dbType = t.db && t.db.types ? t.db.types[normalName(c.name)] : "";
          if (dbType) ext.database_type = dbType;
          /* sensitive: its type and rule, and that what the page shows and exports of it is masked */
          const rule = o.sensitive ? o.sensitive(c.name, placeOfTable(d, t)) : null;
          if (rule) ext.sensitive = { enc_type: rule.encType || null, rule: rule.rule || null, from: rule.from };
          if (term) {
            const declared = typeKind(term.type);
            field.description = term.korean || term.name;
            field.ai_context = {
              instructions: [`Term ${term.name} (${term.path.join(" > ")})`, term.type ? `declared ${term.type}` : "", term.about].filter(Boolean).join("; "),
              synonyms: termNames(term),
            };
            Object.assign(ext, { term: term.name, declared_type: term.type || null, values_seen: c.type, agrees: !declared || declared === c.type });
          }
          if (rule) {
            const note = `Personal data${rule.encType ? " (" + rule.encType + ")" : ""}: its values are masked wherever fuzzydocs shows or exports them; do not ask for them unmasked.`;
            field.ai_context = field.ai_context ? { ...field.ai_context, instructions: field.ai_context.instructions + "; " + note } : { instructions: note };
          }
          if (Object.keys(ext).length) field.custom_extensions = [{ vendor_name: "COMMON", data: JSON.stringify(ext) }];
          return field;
        }),
      });
    });
  });
  /* the queries' aggregates as metrics, and their joins as relationships (read by metchurial-js) */
  const fromQueries = [], relationships = [], relSeen = new Set();
  const dsOf = (table) => ident(table);
  for (const d of docs) {
    if (!d.sql) continue;
    for (const a of d.sql.aggregates) {
      const col = a.over ? a.over.split(".").pop() : "*", name = ident(a.as || a.fn.toLowerCase() + "_" + col);
      if (fromQueries.some((m) => m.name === name)) continue;
      fromQueries.push({ name, expression: { dialects: [{ dialect: "ANSI_SQL", expression: `${a.fn}(${col === "*" ? "*" : quoted(col)})` }] }, description: `${a.fn} over ${a.over || "*"}, in ${d.path}` });
    }
    for (const j of d.sql.joins) {
      if (!j.on.length) continue;
      const side = (s) => s.split(".").slice(0, -1).join(".");
      const from = side(j.on[0][0]), to = side(j.on[0][1]);
      if (!from || !to || from === to) continue;
      const key = [from, to].sort().join("|");
      if (relSeen.has(key)) continue;
      relSeen.add(key);
      relationships.push({ name: ident(from.split(".").pop() + "_" + to.split(".").pop()), from: dsOf(from), to: dsOf(to), from_columns: j.on.map(([l]) => l.split(".").pop()), to_columns: j.on.map(([, r]) => r.split(".").pop()), ai_context: { instructions: `Joined so in ${d.path}` } });
    }
  }
  /* proposed from the dictionary and accepted: from the column that points, to the key */
  for (const r of accepted) {
    const from = datasetAt.get(r.from.path + "#" + r.from.table), to = datasetAt.get(r.to.path + "#" + r.to.table);
    if (!from || !to) continue;
    const fieldOf = (ds, header) => (datasets.find((x) => x.name === ds).fields.find((f) => f.label === header) || {}).name || ident(header);
    relationships.push({
      name: ident(from + "_" + to),
      from, to,
      from_columns: [fieldOf(from, r.from.header)],
      to_columns: [fieldOf(to, r.to.header)],
      ai_context: { instructions: `Both columns name the term ${r.term}; ${r.shared} of ${r.from.distinct} distinct values of ${r.from.header} are keys of ${r.to.header} (${Math.round(r.coverage * 100)}%). Proposed by fuzzydocs, accepted by a person.` },
    });
  }
  const metrics = (terms || []).filter((t) => t.formula).map((t) => {
    const r = formulaRuns(t, docs, terms), ran = r.runs.filter((x) => !x.problem);
    const where = [...new Set(ran.map((x) => docs[x.doc].path))];
    return {
      name: ident(t.name),
      expression: { dialects: [{ dialect: "ANSI_SQL", expression: t.formula }] },
      description: (t.korean || t.name) + (t.about ? " — " + t.about : ""),
      ai_context: {
        instructions: ran.length ? `The dictionary's formula, checked: fuzzydocs ran it on ${where.join(", ")}, over the columns ${ran[0].columns.join(", ")}. Not checked as SQL.` : r.problem ? "The dictionary's formula as written, in words: not run." : "The dictionary's formula as written; no table of the folder has its columns, so it was not run.",
        synonyms: termNames(t),
      },
      custom_extensions: [{ vendor_name: "COMMON", data: JSON.stringify({ checked: ran.length > 0, ran_on: where }) }],
    };
  });
  return {
    semantic_model: [{
      name: ident(name || "folder"),
      description: `Tables found in ${name || "the folder"}, named by the company's dictionary of terms.`,
      ai_context: { instructions: "Built by fuzzydocs from the files read and the dictionary of terms; a field's synonyms are the term's names." },
      datasets,
      ...(relationships.length ? { relationships } : {}),
      ...(metrics.length || fromQueries.length ? { metrics: [...metrics, ...fromQueries.filter((m) => !metrics.some((x) => x.name === m.name))] } : {}),
    }],
  };
}

/** A value as YAML: maps and lists in block style, strings quoted when they need to be. */
export function toYaml(v, indent = 0) {
  const pad = " ".repeat(indent);
  const scalar = (x) => {
    if (x === null || x === undefined) return "null";
    if (typeof x === "number" || typeof x === "boolean") return String(x);
    const s = String(x);
    return /^[\p{L}\p{N}_][\p{L}\p{N}_ .\-/]*$/u.test(s) && !/^(true|false|null|yes|no|on|off|~)$/i.test(s) && !/^[\d.-]+$/.test(s) && !/\s$/.test(s) ? s : JSON.stringify(s);
  };
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    return v.map((x) => {
      if (x && typeof x === "object" && !Array.isArray(x)) {
        const body = toYaml(x, indent + 2);
        return pad + "- " + body.slice(indent + 2);
      }
      return pad + "- " + (Array.isArray(x) ? "\n" + toYaml(x, indent + 2) : scalar(x));
    }).join("\n");
  }
  if (v && typeof v === "object") {
    return Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => {
      if (x && typeof x === "object" && (!Array.isArray(x) || x.length)) return `${pad}${k}:\n${toYaml(x, indent + 2)}`;
      return `${pad}${k}: ${Array.isArray(x) ? "[]" : scalar(x)}`;
    }).join("\n");
  }
  return pad + scalar(v);
}
