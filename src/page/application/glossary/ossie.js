// SPDX-License-Identifier: Apache-2.0
// The folder's tables and the company's dictionary as an Apache Ossie semantic model (formerly Open Semantic
// Interchange, OSI; core-spec 0.1.1): a vendor-neutral YAML file a semantic layer, a BI tool or an AI agent can read.
// - datasets: each table found whose columns the dictionary names (or every table, with no dictionary), its source the
//   file and where in it; its fields every column, the expression its quoted name (ANSI SQL), its label the column's
//   name as written, a date column a time dimension;
// - a field named by a term carries the term: its names and synonyms as ai_context.synonyms, its place in the
//   dictionary, declared type and definition as ai_context.instructions, and in a COMMON custom extension the declared
//   type, the kind of values seen and whether they agree;
// - metrics: each term with a formula, the formula as the dictionary writes it (marked as such: it is not checked SQL).
// What is written is what the page read; nothing is invented.

import { normalName, termNames, typeKind } from "../../domain/glossary/index.js";

const ident = (s) => normalName(s).replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "") || "column";
const quoted = (s) => '"' + String(s).replace(/"/g, '""') + '"';

/**
 * @param {{ path: string, name: string, tables?: object[] }[]} docs
 * @param {import("../../domain/glossary/glossary.js").Term[]} terms
 * @param {string} name the model's name (the folder's)
 */
export function ossieModel(docs, terms, name) {
  const byName = new Map();
  for (const t of terms || []) for (const n of termNames(t)) if (!byName.has(normalName(n))) byName.set(normalName(n), t);
  const datasets = [], used = new Set();
  docs.forEach((d) => {
    (d.tables || []).forEach((t, k) => {
      const hits = t.columns.map((c) => byName.get(normalName(c.name)) || null);
      if (terms && terms.length && !hits.some(Boolean)) return;
      let dsName = ident(d.name.replace(/\.[^.]+$/, "") + (d.tables.length > 1 ? "_" + (k + 1) : ""));
      while (used.has(dsName)) dsName += "_";
      used.add(dsName);
      const where = [t.sheet, t.range].filter(Boolean).join("!");
      const fieldNames = new Set();
      datasets.push({
        name: dsName,
        source: d.path + (where ? "#" + where : ""),
        description: [t.title, where].filter(Boolean).join(" · ") || d.name,
        fields: t.columns.map((c, j) => {
          let f = ident(c.name);
          while (fieldNames.has(f)) f += "_";
          fieldNames.add(f);
          const term = hits[j], field = { name: f, expression: { dialects: [{ dialect: "ANSI_SQL", expression: quoted(c.name) }] }, label: c.name };
          if (c.type === "date") field.dimension = { is_time: true };
          if (term) {
            const declared = typeKind(term.type);
            field.description = term.korean || term.name;
            field.ai_context = {
              instructions: [`Term ${term.name} (${term.path.join(" > ")})`, term.type ? `declared ${term.type}` : "", term.about].filter(Boolean).join("; "),
              synonyms: termNames(term),
            };
            field.custom_extensions = [{ vendor_name: "COMMON", data: JSON.stringify({ term: term.name, declared_type: term.type || null, values_seen: c.type, agrees: !declared || declared === c.type }) }];
          }
          return field;
        }),
      });
    });
  });
  const metrics = (terms || []).filter((t) => t.formula).map((t) => ({
    name: ident(t.name),
    expression: { dialects: [{ dialect: "ANSI_SQL", expression: t.formula }] },
    description: (t.korean || t.name) + (t.about ? " — " + t.about : ""),
    ai_context: { instructions: "The dictionary's formula as written; not checked as SQL.", synonyms: termNames(t) },
  }));
  return {
    semantic_model: [{
      name: ident(name || "folder"),
      description: `Tables found in ${name || "the folder"}, named by the company's dictionary of terms.`,
      ai_context: { instructions: "Built by fuzzydocs from the files read and the dictionary of terms; a field's synonyms are the term's names." },
      datasets,
      ...(metrics.length ? { metrics } : {}),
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
