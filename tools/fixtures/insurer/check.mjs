#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Holds every Kestrelmoor document to the world's facts (fixtures/insurer/WRITING.md):
// - its front matter: a path under one of the company's top folders, a render that matches the path's extension, an
//   ISO 8601 date, facts that exist in world/facts.json;
// - every figure in its body: an amount, a percentage, or a count of 13 or more must equal a fact under the paths it
//   declares, at the precision it is written, or begin one of its declared `numbers`.
// Years, dates, identifiers, codes and the numbers of laws, articles, clauses and standards are not figures.
//
//   node tools/fixtures/insurer/check.mjs [file.md ...]      default: every document

import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkSql, relationPairs, schemaTables } from "./sqlcheck.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, "..", "..", "..", "fixtures", "insurer");
const FOLDERS = ["01 Board and governance", "02 Finance", "03 Actuarial", "04 Underwriting", "05 Claims", "06 Reinsurance", "07 Risk and compliance", "08 People", "09 IT and data", "10 Distribution and products", "11 Netherlands branch"];
const RENDERS = ["docx", "pptx", "pdf", "xlsx", "txt", "md", "sql"];
const DIALECTS = ["db2", "postgres", "tsql", "spark"];
let registry = null;
const tablesOf = () => { if (!registry) registry = schemaTables(readFileSync(path.join(ROOT, "world", "registry", "schema.json"), "utf8")); return registry; };
let relations = null;
const relationsOf = () => { if (!relations) relations = relationPairs(readFileSync(path.join(ROOT, "world", "registry", "relations.json"), "utf8")); return relations; };

/** The front matter (a small YAML: scalars, and lists of scalars) and the body. */
export function parse(text) {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text.replace(/\r\n/g, "\n"));
  if (!m) return { meta: null, body: text };
  const meta = {};
  let list = null;
  for (const line of m[1].split("\n")) {
    if (!line.trim()) continue;
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item && list) { meta[list].push(unquote(item[1])); continue; }
    const kv = /^([A-Za-z_]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    if (kv[2] === "") { list = kv[1]; meta[list] = []; } else { list = null; meta[kv[1]] = unquote(kv[2]); }
  }
  return { meta, body: m[2] };
}
const unquote = (s) => (/^".*"$/.test(s.trim()) ? JSON.parse(s.trim()) : s.trim());

/** A fact by its dotted path, or undefined. */
function resolve(facts, p) {
  let v = facts;
  for (const key of p.split(".")) { if (v === null || typeof v !== "object" || !(key in v)) return undefined; v = v[key]; }
  return v;
}
/** Every number under a fact. */
function leaves(v, out = []) {
  if (typeof v === "number") out.push(v);
  else if (typeof v === "string" && /^\d+$/.test(v)) out.push(Number(v));
  else if (v && typeof v === "object") for (const x of Object.values(v)) leaves(x, out);
  return out;
}

/* what is taken out of the text before figures are read: dates, identifiers, codes, references to laws and standards */
export const STRIP = [
  /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+\d{1,2}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}\s+\d{2}:\d{2}(:\d{2})?\s*([+-]\d{4}|GMT|UTC)?/g,
  /\b\d{1,2}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+\d{4}\b/g,
  /^(\s*(?:#{1,6}\s*)?)\d+(?:\.\d+)*[.)]\s+/gm,
  /\b\d{4}-\d{2}-\d{2}(T[\d:]+)?\b/g, /\b\d{4}-\d{2}\b/g,
  /\b\d{1,2}(st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)(\s+\d{4})?\b/gi,
  /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(,\s*\d{4})?\b/gi,
  /\b(January|February|March|April|May|June|July|August|September|October|November|December|Q[1-4]|H[12]|FY|AY|UWY)\s*'?\d{2,4}\b/gi,
  /\b[A-Z][A-Z0-9]*(?:[-./][A-Z0-9]+)+\b/g, /\b[A-Z]{1,4}\d{2,}\b/g, /\b[CRS]\.?\d{2}\.\d{2}(\.\d{2})?\b/g,
  /\((EU|EC|EEC)\)\s*(No\s*)?\d+\/\d+/g, /\b\d{2,4}\/\d{1,4}(\/(EU|EC|EEC))?\b/g,
  /\b(ISO(\/IEC)?|IFRS|IAS|IDD|GDPR|DORA|Article|Articles|Art\.|paragraph|paragraphs|para\.|section|sections|clause|clauses|rule|Regulation|Regulations|Directive|Act|Recommendation|Rec\.|layer|Layer|Annex|appendix|Appendix|item|Item|step|Step|version|v)\s*\d+[\d.,\-–a-z()]*(\s*(and|to|or|,)\s*\d+[\d.()a-z]*)*/g,
  /\b\d{1,2}:\d{2}\b/g, /\+\d[\d ]{7,}\d/g, /\b[A-Z]\d{2}\s?[A-Z0-9]{4}\b/g, /\b\d{4}\s?[A-Z]{2}\b/g,
  /\b(19|20)\d{2}(\/\d{2})?\b(?!\s*((m|bn|k|million|billion)\b|%))/g,
];
const FIGURE = /(€|EUR\s?)?(?<![\w.,])(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(\s?(bn|billion|m|million|k|%|per cent|pts|points|pp|bps)\b|%)?/g;

/** The figures of a text: each with its value, the tolerance its precision gives, and how it was written. */
export function figures(text) {
  let t = text.replace(/^---[\s\S]*?---/, "");
  for (const re of STRIP) t = t.replace(re, " ");
  const out = [];
  for (const m of t.matchAll(FIGURE)) {
    const whole = m[2].replace(/,/g, ""), frac = m[3] || "", unit = (m[5] || (m[4] || "").trim()).toLowerCase(), cur = !!m[1];
    const n = Number(whole + frac), step = frac ? 10 ** -(frac.length - 1) : 1;
    const scale = { bn: 1e9, billion: 1e9, m: 1e6, million: 1e6, k: 1e3 }[unit] || 1;
    if (!cur && !unit && n < 13) continue;
    if (["pts", "points", "pp", "bps"].includes(unit)) { out.push({ text: m[0].trim(), kind: "difference" }); continue; }
    const pct = unit === "%" || unit === "per cent";
    out.push({ text: m[0].trim(), value: pct ? n / 100 : n * scale, tol: ((pct ? step / 100 : step * scale) / 2) * 1.0001, pct });
  }
  return out;
}

/** The problems of one document. */
export function checkDoc(file, facts) {
  const text = readFileSync(file, "utf8"), { meta, body } = parse(text), problems = [];
  if (!meta) return ["no front matter"];
  for (const k of ["title", "path", "render", "author", "date", "audience"]) if (!meta[k]) problems.push(`front matter: no ${k}`);
  if (meta.path && !FOLDERS.includes(meta.path.split("/")[0])) problems.push(`path: not under a company folder: ${meta.path}`);
  if (meta.render && !RENDERS.includes(meta.render)) problems.push(`render: ${meta.render}`);
  if (meta.path && meta.render && path.extname(meta.path).slice(1) !== meta.render) problems.push(`path's extension is not its render (${meta.render})`);
  if (meta.date && !/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) problems.push(`date: not ISO 8601: ${meta.date}`);
  const values = [];
  for (const p of meta.facts || []) { const v = resolve(facts, p); if (v === undefined) problems.push(`facts: no such fact: ${p}`); else values.push(...leaves(v)); }
  /* SQL: parsed by metchurial-js as its declared dialect, against the company's databases; its figures are code */
  if (meta.render === "sql") {
    if (!DIALECTS.includes(meta.dialect)) return [...problems, `dialect: one of ${DIALECTS.join(", ")}`];
    const r = checkSql(body, meta.dialect, tablesOf(), relationsOf());
    /* a query file (statement: select) reads only: no INSERT, MERGE, UPDATE, DELETE or CREATE */
    if (meta.statement === "select" && (r.summary.writes.length || /^\s*(INSERT|MERGE|UPDATE|DELETE|CREATE|DROP|ALTER|TRUNCATE)\b/im.test(body.replace(/--[^\n]*/g, "")))) problems.push("statement: select, but the file writes");
    if (meta.statement === "select" && !(r.summary.joins || []).length) problems.push("statement: select, but the file joins nothing");
    return [...problems, ...r.problems];
  }
  const declared = (meta.numbers || []).map((s) => s.split(":")[0].trim().toLowerCase());
  for (const f of figures(body)) {
    const written = f.text.toLowerCase();
    if (declared.some((d) => d === written || d.startsWith(written + " ") || d.startsWith(written))) continue;
    if (f.kind === "difference") { problems.push(`a difference not declared in numbers: ${f.text}`); continue; }
    const ok = values.some((v) => Math.abs(v - f.value) <= f.tol || (f.pct && Math.abs(v * 100 - f.value * 100) <= f.tol * 100) || Math.abs(Math.abs(v) - f.value) <= f.tol);
    if (!ok) problems.push(`a figure that is no declared fact: ${f.text}`);
  }
  return problems;
}

const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = path.join(dir, n); return statSync(p).isDirectory() ? walk(p) : n.endsWith(".md") ? [p] : []; });

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const facts = JSON.parse(readFileSync(path.join(ROOT, "world", "facts.json"), "utf8"));
  const files = process.argv.length > 2 ? process.argv.slice(2).map((f) => path.resolve(f)) : walk(path.join(ROOT, "docs"));
  let bad = 0;
  for (const f of files) {
    const problems = checkDoc(f, facts);
    if (problems.length) { bad++; console.log(`✗ ${path.relative(ROOT, f)}\n  - ${problems.join("\n  - ")}`); }
  }
  console.log(`${files.length - bad} of ${files.length} documents hold to the facts`);
  process.exit(bad ? 1 : 0);
}
