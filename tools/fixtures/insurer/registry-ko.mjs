#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// The Korean edition's registry (fixtures/insurer/ko/world/registry): the same databases, tables and columns, with the
// same physical names, types and keys, and each column's business term and each table's description in Korean
// (tools/fixtures/insurer/terms-ko.mjs). Made from the English registry the simulation writes; it refuses to write while
// a term has no Korean name. The sensitive columns carry no text (their masks are the page's codes), so the edition
// uses the English sensitive.json and sensitive.csv as they are.
//
//   node tools/fixtures/insurer/registry-ko.mjs

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ABOUT_KO, TERMS_KO } from "./terms-ko.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, "..", "..", "..", "fixtures", "insurer");
const csv = (rows) => rows.map((r) => r.map((c) => { const s = c === null || c === undefined ? "" : String(c); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n") + "\n";
const csvRows = (text) => text.trim().split("\n").map((line) => { const out = []; let cur = "", q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; });

/** The Korean registry's files, as text: schema.json and schema-syscat.csv. Throws on a term with no Korean name. */
export function koreanRegistry() {
  const reg = (f) => readFileSync(path.join(ROOT, "world", "registry", f), "utf8");
  const missing = new Set();
  const term = (t) => { if (!(t in TERMS_KO)) missing.add(t); return TERMS_KO[t]; };
  const about = (t) => { if (!(t in ABOUT_KO)) missing.add(t); return ABOUT_KO[t]; };
  const schema = JSON.parse(reg("schema.json")).map((t) => ({ ...t, description: about(t.description), columns: t.columns.map((c) => ({ ...c, remarks: term(c.remarks) })) }));
  const rows = csvRows(reg("schema-syscat.csv"));
  const at = rows[0].indexOf("REMARKS");
  const syscat = rows.map((r, i) => (i === 0 ? r : r.map((c, k) => (k === at ? term(c) : c))));
  if (missing.size) throw new Error(`no Korean name for: ${[...missing].join(" | ")}`);
  return { "schema.json": JSON.stringify(schema, null, 1) + "\n", "schema-syscat.csv": csv(syscat) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const out = path.join(ROOT, "ko", "world", "registry");
  mkdirSync(out, { recursive: true });
  for (const [name, text] of Object.entries(koreanRegistry())) writeFileSync(path.join(out, name), text);
  console.log(`wrote ${path.relative(process.cwd(), out)}: schema.json, schema-syscat.csv`);
}
