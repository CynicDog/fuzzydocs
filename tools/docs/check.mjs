// SPDX-License-Identifier: Apache-2.0
// Holds the Markdown documentation to the repository, so that it does not go stale unseen:
// - every relative link names a file or folder that exists, and every anchor a heading of its target (GitHub's ids);
// - every path written in a code span that starts at the repository's root (src/, tests/, tools/, docs/, deploy/,
//   fixtures/, vendor/, .github/) or at the file's own folder (./, ../) exists;
// - a number written beside a constant's name (`FILES_MAX`, 20,000; 300 MB (`FILE_MAX`)) is the constant's value in
//   src/page, where one literal value is assigned to that name;
// - the key counts the docs quote are the code's and the data's: the built-in dictionary's terms, subject areas,
//   subjects, parts and formulas (src/page/interface/terms/enterprise.js), and the built-in registry's tables, columns,
//   standard columns, learned words and standard columns with a sure term, English and Korean, worked out with the
//   page's own functions.
// - the README's Documentation section links every doc, so a new doc is listed (and the wiki's Home has it).
// The CHANGELOG is history and is not checked.
//
//   node tools/docs/check.mjs        exit status 1, and each problem by file and line, when anything is wrong

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { anchorsOf, codeSpansOf, isExternal, linesOf, linksOf, splitTarget } from "./markdown.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const DOCS = readdirSync(join(ROOT, "docs")).filter((f) => f.endsWith(".md")).sort().map((f) => `docs/${f}`);
const FILES = [...DOCS, "README.md", "PROVENANCE.md", "fixtures/insurer/README.md", "fixtures/insurer/WORLD.md", "fixtures/insurer/WRITING.md", "fixtures/insurer/STANDARDS.md", "fixtures/insurer/ko/WRITING.ko.md"];
const ROOTED = /^(src|tests|tools|docs|deploy|fixtures|vendor|\.github)\//;

const problems = [];
const say = (file, line, what) => problems.push(`${file}:${line}: ${what}`);
const text = new Map(FILES.map((f) => [f, readFileSync(join(ROOT, f), "utf8")]));
const anchors = new Map();
const anchorsAt = (abs) => {
  if (!anchors.has(abs)) anchors.set(abs, anchorsOf(readFileSync(abs, "utf8")));
  return anchors.get(abs);
};

/* links and anchors */
for (const [file, md] of text) {
  for (const { line, url } of linksOf(md)) {
    if (isExternal(url)) continue;
    const { path, anchor } = splitTarget(url);
    const target = path ? resolve(ROOT, dirname(file), decodeURI(path)) : join(ROOT, file);
    if (!existsSync(target)) { say(file, line, `link to a missing file: ${url}`); continue; }
    if (!anchor) continue;
    if (!target.endsWith(".md") || statSync(target).isDirectory()) { say(file, line, `an anchor on a file that is not Markdown: ${url}`); continue; }
    if (!anchorsAt(target).has(decodeURIComponent(anchor))) say(file, line, `no heading for the anchor: ${url}`);
  }
}

/* the README's Documentation section links every doc (a generated report through the doc it belongs to) */
{
  const readme = text.get("README.md"), linked = new Set(linksOf(readme).map((l) => splitTarget(l.url).path));
  for (const f of DOCS) if (!f.endsWith("-report.md") && !linked.has(f)) say("README.md", "-", `the Documentation section does not link ${f}`);
}

/* paths in code spans */
for (const [file, md] of text) {
  for (const l of linesOf(md)) {
    if (l.code) continue;
    for (const span of codeSpansOf(l.text)) {
      for (const raw of span.split(/\s+/)) {
        const token = raw.replace(/[,;:)]+$/, "");
        if (!token || /[*<>{}…?|]/.test(token)) continue;
        let abs = null;
        if (ROOTED.test(token)) abs = join(ROOT, token);
        else if (/^\.\.?\//.test(token)) abs = resolve(ROOT, dirname(file), token);
        if (abs && !existsSync(abs)) say(file, l.line, `no such path: ${token}`);
      }
    }
  }
}

/* a constant's value, where src/page assigns one literal to its name */
const sources = [];
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".js")) sources.push(readFileSync(p, "utf8"));
  }
};
walk(join(ROOT, "src/page"));
const constants = new Map();
const constantValue = (name) => {
  if (constants.has(name)) return constants.get(name);
  const found = new Set();
  for (const s of sources) {
    for (const m of s.matchAll(new RegExp(`(?:const|,)\\s*${name}\\s*=\\s*([0-9][0-9_.\\s*+/-]*?)\\s*[,;]`, "g"))) {
      const expr = m[1].replace(/_/g, "");
      if (/^[0-9.\s*+/-]+$/.test(expr)) found.add(Function(`"use strict"; return (${expr});`)());
    }
  }
  const v = found.size === 1 ? [...found][0] : null;
  constants.set(name, v);
  return v;
};
const numberOf = (s, unit) => Number(s.replace(/,/g, "")) * (/^MB$/i.test(unit || "") ? 1024 * 1024 : 1);
for (const file of DOCS) {
  const md = text.get(file);
  const flat = linesOf(md).map((l) => (l.code ? "" : l.text)).join("\n");
  const lineAt = (i) => flat.slice(0, i).split("\n").length;
  for (const m of flat.matchAll(/`([A-Z][A-Z0-9_]{2,})`/g)) {
    const v = constantValue(m[1]);
    if (v === null) continue;
    const after = flat.slice(m.index + m[0].length).match(/^,?[ \n]+(\d[\d,]*(?:\.\d+)?)(?:[ \n]+(MB))?/);
    const before = flat.slice(0, m.index).match(/(\d[\d,]*(?:\.\d+)?)[ \n]+(?:(MB)[ \n]+)?(?:[A-Za-z']+[ \n]+){0,2}\($/);
    const quoted = after ? numberOf(after[1], after[2]) : before ? numberOf(before[1], before[2]) : null;
    if (quoted !== null && Math.abs(quoted - v) > 1e-9) say(file, lineAt(m.index), `${m[1]} is ${v} in src/page, the doc says ${quoted}`);
  }
}

/* the key counts: the built-in dictionary and the built-in registry, worked out as the page does */
const page = (p) => import(join(ROOT, "src/page", p));
const { ENTERPRISE_COUNT, ENTERPRISE_PARTS, ENTERPRISE_TERMS, enterpriseDictionary } = await page("interface/terms/enterprise.js");
const { dictionaryTerms } = await page("domain/glossary/dictionary.js");
const { readSchema } = await page("domain/schema/schema.js");
const { deriveMeta, learnWords, metaIndex } = await page("domain/meta/index.js");
const { readSensitive } = await page("domain/privacy/index.js");
const { assignStandards, proposeBridge } = await page("application/semantic/index.js");

const termsOfArea = ([, subjects]) => subjects.flatMap(([, terms]) => terms);
const all = ENTERPRISE_TERMS.flatMap(termsOfArea);
const dictionary = {
  terms: ENTERPRISE_COUNT,
  areas: ENTERPRISE_TERMS.length,
  subjects: ENTERPRISE_TERMS.reduce((n, [, s]) => n + s.length, 0),
  formulas: all.filter((t) => t[4]).length,
  parts: new Map(ENTERPRISE_PARTS.map(([name, areas]) => [name, areas.reduce((n, a) => n + termsOfArea(a).length, 0)])),
};
const terms = dictionaryTerms(enterpriseDictionary("check"));
const sensitive = readSensitive(readFileSync(join(ROOT, "fixtures/insurer/world/registry/sensitive.json"), "utf8")).entries;
const registryOf = (path) => {
  const tables = readSchema(readFileSync(join(ROOT, path), "utf8")).tables;
  const columns = deriveMeta(tables, sensitive), words = learnWords(columns), meta = metaIndex(columns, words);
  const rows = assignStandards(proposeBridge(terms, { columns: meta.columns, words: meta.words }), meta.columns);
  return { tables: tables.length, columns: tables.reduce((n, t) => n + t.columns.length, 0), standards: columns.length, words: words.length, sure: rows.filter((r) => r.how === "sure").length };
};
const en = registryOf("fixtures/insurer/world/registry/schema.json"), ko = registryOf("fixtures/insurer/ko/world/registry/schema.json");

/* each fact: where it is looked for, the pattern, and the values a match may have; each must be found once at least */
const FACTS = [
  { name: "the dictionary's terms, subject areas and subjects", re: /(\d[\d,]*) terms in (\d+) subject areas and (\d+) subjects/g, ok: [[dictionary.terms, dictionary.areas, dictionary.subjects]] },
  { name: "the dictionary's formulas", files: ["docs/05-business-terms.md", "docs/06-dictionary-principles.md"], re: /\b(\d+) formulas\b/g, ok: [[dictionary.formulas]] },
  ...[...dictionary.parts].map(([part, n]) => ({ name: `the ${part} part's terms`, files: ["docs/05-business-terms.md"], re: new RegExp(`\\*\\*${part}\\*\\* \\((\\d+) terms\\)`, "g"), ok: [[n]] })),
  { name: "the registry's tables, columns and standard columns", re: /(\d+) tables, (\d+) columns,? (?:and )?(\d+) standard columns/g, ok: [[en.tables, en.columns, en.standards]] },
  { name: "the standard columns with a sure term", re: /(\d+) of (?:its|the) (\d+) standard columns get a sure term/g, ok: [[en.sure, en.standards], [ko.sure, ko.standards]], every: true },
  { name: "the learned words", files: ["docs/08-data-governance.md"], re: /(\d+) from the English Kestrelmoor registry, (\d+) from the Korean one/g, ok: [[en.words, ko.words]] },
];
for (const f of FACTS) {
  const seen = new Set();
  for (const file of f.files || [...DOCS, "README.md"]) {
    if (!text.has(file) || file.endsWith("-report.md")) continue;
    const flat = linesOf(text.get(file)).map((l) => (l.code ? "" : l.text)).join(" ").replace(/\s+/g, " ");
    for (const m of flat.matchAll(f.re)) {
      const got = m.slice(1).map((x) => Number(x.replace(/,/g, "")));
      const hit = f.ok.findIndex((want) => want.every((v, i) => v === got[i]));
      if (hit < 0) say(file, "-", `${f.name}: "${m[0]}", the code says ${f.ok.map((w) => w.join(", ")).join(" or ")}`);
      else seen.add(hit);
    }
  }
  const missing = f.ok.filter((_w, i) => !seen.has(i) && (f.every || i === 0));
  if (missing.length) say("docs", "-", `${f.name}: ${missing.map((w) => w.join(", ")).join(" and ")} quoted nowhere (the pattern ${f.re} found nothing right)`);
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`check:docs: ${problems.length} problem(s) in ${FILES.length} files.`);
  process.exit(1);
}
console.log(`check:docs: ${FILES.length} files: links, anchors, paths and numbers agree with the repository (dictionary ${dictionary.terms} terms; registry ${en.sure}/${en.standards} and ${ko.sure}/${ko.standards} sure).`);
