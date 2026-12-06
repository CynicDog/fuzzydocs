#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Holds the Korean edition of Kestrelmoor's documents (fixtures/insurer/ko, its rules in ko/WRITING.ko.md) to the same
// facts as the English ones (tools/fixtures/insurer/check.mjs):
// - its front matter: the English document it is the edition of (`original`), a path under one of the Korean top
//   folders whose name is the file's own, the original's render and date, facts that exist in world/facts.json;
// - every figure in its body, read as Korean writes it: 4,240만 유로, 2억 9,300만 유로, 615,000유로, 61만 5천 유로,
//   42.4백만 유로, 101.3%, 3.2%p, 139,000건, and a table's bare numbers in the unit its header or a 단위 line gives;
//   each must equal a fact under the paths it declares, at the precision written, or begin one of its `numbers`;
// - a SQL document: its SQL the original's, statement for statement (only the comments are Korean), and the same
//   checks against the databases as the English;
// - the edition: one Korean document for each English one.
// Dates (2025년 2월 17일), times, identifiers, codes and the numbers of laws, articles (제33조), clauses, paragraphs
// (문단 53) and standards (K-IFRS 1117) are not figures.
//
//   node tools/fixtures/insurer/check-ko.mjs [file.md ...]      default: every Korean document, and the edition

import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { figures as figuresEn, parse, STRIP } from "./check.mjs";
import { checkSql, relationPairs, schemaTables } from "./sqlcheck.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, "..", "..", "..", "fixtures", "insurer");
const KO = path.join(ROOT, "ko");

/** The company's top folders, English to Korean: the edition's shared drive keeps their order and numbers. */
export const FOLDERS_KO = {
  "01 Board and governance": "01 이사회와 거버넌스",
  "02 Finance": "02 재무",
  "03 Actuarial": "03 계리",
  "04 Underwriting": "04 언더라이팅",
  "05 Claims": "05 보상",
  "06 Reinsurance": "06 재보험",
  "07 Risk and compliance": "07 리스크관리와 준법",
  "08 People": "08 인사",
  "09 IT and data": "09 IT와 데이터",
  "10 Distribution and products": "10 판매채널과 상품",
  "11 Netherlands branch": "11 네덜란드 지점",
};
const RENDERS = ["docx", "pptx", "pdf", "xlsx", "txt", "md", "sql"];
const DIALECTS = ["db2", "postgres", "tsql", "spark"];
const nfc = (s) => String(s).normalize("NFC");

let registry = null, relations = null;
const tablesOf = () => { if (!registry) registry = schemaTables(readFileSync(path.join(ROOT, "world", "registry", "schema.json"), "utf8")); return registry; };
const relationsOf = () => { if (!relations) relations = relationPairs(readFileSync(path.join(ROOT, "world", "registry", "relations.json"), "utf8")); return relations; };

function resolve(facts, p) {
  let v = facts;
  for (const key of p.split(".")) { if (v === null || typeof v !== "object" || !(key in v)) return undefined; v = v[key]; }
  return v;
}
function leaves(v, out = []) {
  if (typeof v === "number") out.push(v);
  else if (typeof v === "string" && /^\d+$/.test(v)) out.push(Number(v));
  else if (v && typeof v === "object") for (const x of Object.values(v)) leaves(x, out);
  return out;
}

/* what Korean takes out of the text before figures are read: dates and times, the numbers of laws, articles,
   paragraphs and standards, ordinals and counters that are not quantities */
const STRIP_KO = [
  /* the second day of a range: 8월 17일~19일, 5월 20일과 21일 */
  /(?<=일(\([월화수목금토일]\))?\s?(~|∼|–|-|부터|과|와|및|,)\s?)\d{1,2}\s*일(\s*\([월화수목금토일]\))?/g,
  /\d{2,4}\s*년\s*\d{1,2}\s*월(\s*\d{1,2}\s*일)?(\s*\([월화수목금토일]\))?/g,
  /\d{1,2}\s*월\s*\d{1,2}\s*일(\s*\([월화수목금토일]\))?/g,
  /\d{4}\.\s?\d{1,2}\.\s?\d{1,2}\.?/g,
  /(오전|오후)\s*\d{1,2}(:\d{2}|시(\s*\d{1,2}분)?)/g, /\d{1,2}\s*시\s*\d{1,2}\s*분/g, /\d{1,2}\s*시\b/g,
  /\d{2,4}\s*(년|회계연도|사업연도)(\s*(1|2|3|4)\s*분기|\s*[상하]반기)?/g, /\d{1,2}\s*월/g,
  /제\s?\d+[\da-z.\-–]*\s?(조|항|호|장|절|관|차|기|회|편|권|부|단계|선|레이어|분기|기준서)(의\s?\d+)?((\s?(및|과|와|,|~|부터|내지)\s?)?제?\s?\d+[\da-z]*\s?(조|항|호))*/g,
  /\b(K-IFRS|IFRS|IAS|ISO(\/IEC)?)\s*(제\s?)?\d+(호)?/g,
  /(문단|주석|부록|별표|별첨|서식|첨부|항목|단계|버전|개정판?)\s*\d+[\d.,\-–a-z()]*((\s*(및|과|와|,|~|내지)\s*)\d+[\d.()a-z]*)*/g,
  /\d+\s*(차|번째|순위|등급|레이어|층|호실|쪽|페이지|면|판|기)\b/g, /\d+\s*(차|번째|순위|등급|층|쪽|페이지|판|기)(?=[\s,.)·]|$)/g,
];

/* a Korean number: groups of digits under 억 and 만 (each perhaps with 천), then the rest; or a number in 백만 or 천 (no
   amount of the company reaches 조, and "3.3 조치" is a heading) */
const NUM = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?`;
const GROUP = String.raw`(?:${NUM})\s?천?`;
const KNUM = String.raw`(?:(?:${GROUP})\s?억\s?)?(?:(?:${GROUP})\s?만\s?)?(?:${GROUP})?`;
const FIGURE_KO = new RegExp(String.raw`(€\s?|EUR\s?)?(?<![\w.,])(${KNUM})(?<=\d|천|만|억)(\s?(?:백만|천)?\s?(?:유로|EUR)|\s?(?:%p|%포인트|퍼센트포인트|포인트|%|퍼센트|bp|bps)(?![a-zA-Z]))?`, "g");

/** A Korean number's value and the step its writing gives: 4,240만 is 42,400,000 to the nearest 100,000. */
function koreanNumber(written) {
  let value = 0, step = 1;
  const rest = written.replace(/\s/g, "");
  const parts = [...rest.matchAll(/(\d[\d,]*(?:\.\d+)?)(천)?(억|만)?/g)];
  if (!parts.length) return null;
  parts.forEach((m, i) => {
    const digits = m[1].replace(/,/g, ""), frac = (digits.split(".")[1] || "").length, thousand = m[2] ? 1000 : 1;
    const mult = { 억: 1e8, 만: 1e4 }[m[3]] || 1;
    value += Number(digits) * thousand * mult;
    if (i === parts.length - 1) {
      let s = frac ? 10 ** -frac : 1;
      /* trailing zeros of a group under 만 are not significant, to a tenth of a million: 4,240만 is €42.4m */
      if (!frac && mult === 1e4 && thousand === 1) { const tz = /0*$/.exec(digits)[0].length; s = Math.min(10 ** tz, 10); }
      step = s * thousand * mult;
    }
  });
  return { value, step };
}

/** A table's bare numbers in the unit its column header or the 단위 line before it gives, written out. */
function unitsWritten(body) {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const unitOf = (s) => {
    const t = s.replace(/\s/g, "");
    if (/%p|%포인트/.test(t)) return "%p";
    if (/백만유로/.test(t)) return "백만 유로";
    if (/천유로/.test(t)) return "천 유로";
    if (/유로|EUR/.test(t)) return "유로";
    if (/%/.test(t)) return "%";
    if (/^(건|명|개|일|영업일|회|년|개월|주|시간|배|건수|인원)$/.test(t)) return "count";
    return null;
  };
  let tableUnit = null;
  for (let i = 0; i < lines.length; i++) {
    const u = /단위\s*[:：]\s*([^)\n]+)/.exec(lines[i]);
    if (u && !/^\s*\|/.test(lines[i])) { tableUnit = unitOf(u[1].split(/[,·]/)[0]); continue; }
    if (!/^\s*\|/.test(lines[i])) { if (lines[i].trim() && !/^\s*\|/.test(lines[i + 1] || "")) tableUnit = null; continue; }
    const header = lines[i].trim().replace(/^\||\|$/g, "").split("|");
    const inHeader = /단위\s*[:：]\s*([^)|]+)/.exec(lines[i]);
    const unit0 = inHeader ? unitOf(inHeader[1]) : tableUnit;
    const cols = header.map((h) => {
      const p = [...h.matchAll(/\(([^)]*)\)/g)].pop();
      if (p && unitOf(p[1])) return unitOf(p[1]);
      if (/율|비율|비중|점유율/.test(h)) return "%";
      if (/건수|인원|명수|횟수|일수|개수|증권 수|계약 수|사고 수/.test(h)) return "count";
      return unit0;
    });
    for (i++; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
      if (/^\s*\|?\s*:?-{2,}/.test(lines[i])) continue;
      const cells = lines[i].trim().replace(/^\||\|$/g, "").split("|");
      lines[i] = "|" + cells.map((c, k) => {
        const bare = /^(\s*(?:\*\*)?)([△▲\-−+]?\(?)(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(\)?(?:\*\*)?\s*)$/.exec(c), u = cols[k];
        if (!bare || !u || u === "count") return c;
        return `${bare[1]}${bare[2]}${bare[3]}${u === "%" || u === "%p" ? u : u === "유로" ? "유로" : u}${bare[4]}`;
      }).join("|") + "|";
    }
    i--;
    tableUnit = null;
  }
  return lines.join("\n");
}

/** The figures of a Korean text: each with its value, the tolerance its precision gives, and how it was written. */
export function figuresKo(text) {
  let t = unitsWritten(text.replace(/^---[\s\S]*?---/, ""));
  for (const re of [...STRIP_KO, ...STRIP]) t = t.replace(re, " ");
  const out = [];
  t = t.replace(FIGURE_KO, (whole, cur, num, unit, at, all) => {
    const v = koreanNumber(num);
    if (!v) return whole;
    /* €42.4m and 15 points, as English writes them, are the English reader's */
    if (!unit && !/[천만억]/.test(num) && /^\s?(m|bn|k|million|billion|per cent|pts|points|pp|bps)\b/.test(all.slice(at + whole.length))) return whole;
    const u = (unit || "").replace(/\s/g, ""), korean = /[천만억]/.test(num);
    if (/%p|포인트|bp/.test(u)) { out.push({ text: whole.trim(), kind: "difference" }); return " "; }
    const pct = u === "%" || u === "퍼센트", scale = /백만/.test(u) ? 1e6 : /^천/.test(u) ? 1e3 : 1;
    if (!cur && !u && !korean && v.value < 13) return " ";
    const raw = v.value, value = pct ? raw / 100 : raw * scale, tol = ((pct ? v.step / 100 : v.step * scale) / 2) * 1.0001;
    /* a table in 천 유로 or 백만 유로 may quote a fact the world keeps in thousands or millions (Larch's EAC, 19,600) */
    const per = scale !== 1 ? scale : /천\s*$/.test(num) && /유로/.test(u) ? 1e3 : 1;
    out.push({ text: whole.trim(), value, tol, pct, raw: per !== 1 ? { value: value / per, tol: (v.step * scale / per / 2) * 1.0001 } : null });
    return " ";
  });
  /* what is left is read as the English checker reads it: €42.4m, EUR 1,250,000, 15 points */
  for (const f of figuresEn(t)) out.push(f);
  return out;
}

const squash = (s) => nfc(s).toLowerCase().replace(/\s+/g, "");

/** The problems of one Korean document. */
export function checkDocKo(file, facts) {
  const text = nfc(readFileSync(file, "utf8")), { meta, body } = parse(text), problems = [];
  if (!meta) return ["no front matter"];
  if (meta.title && !/[가-힣]/.test(meta.title)) problems.push(`title: not Korean: ${meta.title}`);
  for (const k of ["title", "path", "render", "author", "date", "audience", "original"]) if (!meta[k]) problems.push(`front matter: no ${k}`);
  const folders = Object.values(FOLDERS_KO);
  if (meta.path && !folders.includes(meta.path.split("/")[0])) problems.push(`path: not under a Korean company folder: ${meta.path}`);
  if (meta.render && !RENDERS.includes(meta.render)) problems.push(`render: ${meta.render}`);
  if (meta.path && meta.render && path.extname(meta.path).slice(1) !== meta.render) problems.push(`path's extension is not its render (${meta.render})`);
  if (meta.date && !/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) problems.push(`date: not ISO 8601: ${meta.date}`);
  /* the file sits where its path says, under ko/docs, with .md for its extension */
  const rel = nfc(path.relative(path.join(KO, "docs"), file)).split(path.sep).join("/");
  if (meta.path && !rel.startsWith("..") && rel.replace(/\.md$/, "") !== nfc(meta.path).replace(/\.[a-z]+$/, "")) problems.push(`the file is not at its path: ${rel} against ${meta.path}`);
  if (meta.path && !/[가-힣]/.test(meta.path.split("/").pop())) problems.push(`path: not a Korean file name: ${meta.path}`);
  /* the original: the English document this one is the edition of, the same render and date */
  let original = null;
  if (meta.original) {
    const f = path.join(ROOT, "docs", meta.original);
    try { original = parse(readFileSync(f, "utf8")); } catch { problems.push(`original: no such English document: ${meta.original}`); }
    if (original) {
      if (original.meta.render !== meta.render) problems.push(`render: ${meta.render}, the original's is ${original.meta.render}`);
      if (original.meta.date !== meta.date) problems.push(`date: ${meta.date}, the original's is ${original.meta.date}`);
    }
  }
  const values = [];
  for (const p of meta.facts || []) { const v = resolve(facts, p); if (v === undefined) problems.push(`facts: no such fact: ${p}`); else values.push(...leaves(v)); }
  if (meta.render === "sql") {
    if (!DIALECTS.includes(meta.dialect)) return [...problems, `dialect: one of ${DIALECTS.join(", ")}`];
    if (original && original.meta.dialect !== meta.dialect) problems.push(`dialect: ${meta.dialect}, the original's is ${original.meta.dialect}`);
    if (original && sqlOnly(original.body) !== sqlOnly(body)) problems.push(`the SQL is not the original's: ${firstDifference(sqlOnly(original.body), sqlOnly(body))}`);
    if (/[가-힣]/.test(sqlOnly(body))) problems.push("Korean outside the comments of the SQL");
    const r = checkSql(body, meta.dialect, tablesOf(), relationsOf());
    if (meta.statement === "select" && (r.summary.writes.length || /^\s*(INSERT|MERGE|UPDATE|DELETE|CREATE|DROP|ALTER|TRUNCATE)\b/im.test(body.replace(/--[^\n]*/g, "")))) problems.push("statement: select, but the file writes");
    if (meta.statement === "select" && !(r.summary.joins || []).length) problems.push("statement: select, but the file joins nothing");
    if (!/[가-힣]/.test(body)) problems.push("no Korean in the comments");
    return [...problems, ...r.problems];
  }
  if (!/[가-힣]/.test(body)) problems.push("no Korean in the body");
  const declared = (meta.numbers || []).map((s) => squash(s.split(/:\s/)[0]));
  for (const f of figuresKo(body)) {
    const written = squash(f.text);
    if (declared.some((d) => d === written || d.startsWith(written))) continue;
    if (f.kind === "difference") { problems.push(`a difference not declared in numbers: ${f.text}`); continue; }
    const near = (x, tol, pct) => values.some((v) => Math.abs(v - x) <= tol || (pct && Math.abs(v * 100 - x * 100) <= tol * 100) || Math.abs(Math.abs(v) - x) <= tol);
    if (!near(f.value, f.tol, f.pct) && !(f.raw && near(f.raw.value, f.raw.tol, false))) problems.push(`a figure that is no declared fact: ${f.text}`);
  }
  return problems;
}

/** SQL without its comments, its whitespace collapsed: what must be the original's. */
export function sqlOnly(text) {
  let out = "", i = 0, q = null;
  const s = text.replace(/\r\n/g, "\n");
  while (i < s.length) {
    const c = s[i];
    if (q) { out += c; if (c === q) { if (s[i + 1] === q) { out += q; i++; } else q = null; } i++; continue; }
    if (c === "'" || c === '"') { q = c; out += c; i++; continue; }
    if (c === "-" && s[i + 1] === "-") { while (i < s.length && s[i] !== "\n") i++; continue; }
    if (c === "/" && s[i + 1] === "*") { const end = s.indexOf("*/", i + 2); i = end < 0 ? s.length : end + 2; out += " "; continue; }
    out += c; i++;
  }
  return out.replace(/\s+/g, " ").trim();
}
const firstDifference = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return `at "${a.slice(Math.max(0, i - 30), i + 30)}" against "${b.slice(Math.max(0, i - 30), i + 30)}"`; };

const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = path.join(dir, n); return statSync(p).isDirectory() ? walk(p) : n.endsWith(".md") ? [p] : []; });

/** The edition's problems: an English document with no Korean one, or with more than one. */
export function editionProblems() {
  const english = walk(path.join(ROOT, "docs")).map((f) => nfc(path.relative(path.join(ROOT, "docs"), f)).split(path.sep).join("/"));
  const korean = walk(path.join(KO, "docs")).map((f) => nfc(parse(readFileSync(f, "utf8")).meta?.original || ""));
  const problems = [];
  for (const e of english) { const n = korean.filter((k) => k === e).length; if (n !== 1) problems.push(`${e}: ${n} Korean documents`); }
  for (const k of korean) if (!english.includes(k)) problems.push(`a Korean document of no English one: ${k || "(no original)"}`);
  return problems;
}

export const koreanDocs = () => walk(path.join(KO, "docs"));

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const facts = JSON.parse(readFileSync(path.join(ROOT, "world", "facts.json"), "utf8"));
  const some = process.argv.length > 2;
  const files = some ? process.argv.slice(2).map((f) => path.resolve(f)) : koreanDocs();
  let bad = 0;
  for (const f of files) {
    const problems = checkDocKo(f, facts);
    if (problems.length) { bad++; console.log(`✗ ${path.relative(KO, f)}\n  - ${problems.join("\n  - ")}`); }
  }
  console.log(`${files.length - bad} of ${files.length} Korean documents hold to the facts`);
  const edition = some ? [] : editionProblems();
  if (edition.length) console.log(`✗ the edition\n  - ${edition.join("\n  - ")}`);
  process.exit(bad || edition.length ? 1 : 0);
}
