#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
/**
 * Builds index.html, the one file fuzzydocs ships, from the modules under src/page/.
 *
 * It strips and concatenates the modules, as paris-parquet's tools/build/compose.mjs does, and is not a bundler.
 * Modules use real import/export, so Biome, editors and node:test can check each one alone. At build time the import
 * and export statements are deleted, and the module bodies are joined into one script scope. The difference from
 * paris-parquet is the order: no hand-kept list here. The order is read from the imports themselves: each module comes
 * after every module it imports.
 *
 * The page carries two scripts:
 * - The first is everything `bootstrap/worker.js` reaches. The worker pool starts each worker from this script's text,
 *   so a worker carries the readers and the text rules, and not the page's views.
 * - The second is the rest of what `bootstrap/main.js` reaches. Top-level names of a classic script are seen by the
 *   scripts after it, so the second uses the first's names as its own.
 *
 *   node tools/build/compose.mjs            writes index.html
 *   node tools/build/compose.mjs --check    fails when index.html is not what the sources make
 */
import { mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.join(here, "..", "..");
export const SRC = path.join(ROOT, "src", "page");
const OUT = path.join(ROOT, "index.html");

/* a named import of a relative path: the only import form src/page uses (tests/architecture holds it to that) */
const IMPORT_RE = /^import\s*\{[^}]*\}\s*from\s*"(\.\.?\/[^"]+)";\n?/gm;
const EXPORT_RE = /^export\s+(?=(?:async\s+function|function|class|const|let)\b)/gm;
/* an index.js only re-exports; once everything shares one scope it has nothing left to say */
const REEXPORT_RE = /^export\s*\{[^}]*\}\s*(?:from\s*"[^"]+")?;\n?/gm;
const SPDX_RE = /^\/\/ SPDX-License-Identifier: [^\n]*\n/;

/** The relative paths a module imports, resolved, with the names it takes from each. */
export function importsOf(file, text = readFileSync(file, "utf8")) {
  const out = [];
  for (const m of text.matchAll(/^(?:import|export)\s*\{([^}]*)\}\s*from\s*"(\.\.?\/[^"]+)";/gm)) {
    out.push({ path: path.resolve(path.dirname(file), m[2]), names: m[1].split(",").map((x) => x.trim()).filter(Boolean) });
  }
  return out;
}

/**
 * The modules `entry` reaches, each after the modules it imports. A cycle is refused with its path: in one script scope
 * a module's top-level code may only use what came before it.
 * @param {string} entry an absolute path
 * @param {{ done?: Set<string>, order?: string[] }} [o]
 * @returns {string[]}
 */
export function orderFrom(entry, o = {}) {
  const order = o.order || [], done = o.done || new Set(), open = [];
  const visit = (file) => {
    if (done.has(file)) return;
    const at = open.indexOf(file);
    if (at >= 0) throw new Error("import cycle: " + open.slice(at).concat(file).map((f) => path.relative(SRC, f)).join(" -> "));
    open.push(file);
    for (const dep of importsOf(file)) visit(dep.path);
    open.pop();
    done.add(file);
    order.push(file);
  };
  visit(entry);
  return order;
}

/** A module's body with its imports, re-exports, export keywords and licence line taken out. */
export function stripModule(text) {
  return text.replace(SPDX_RE, "").replace(IMPORT_RE, "").replace(REEXPORT_RE, "").replace(EXPORT_RE, "").replace(/^\n+/, "").replace(/\n+$/, "");
}

/* one scope: a top-level name declared in two modules is a SyntaxError for const and let, and a silent override for a
   function, so the build refuses it and names both modules */
const TOP_NAME = /^(?:async\s+function\*?|function\*?|const|let|var|class)\s+([\w$]+)/gm;
/** Every name a top-level `const a = 1, b = 2;` declares: the first, and each after a comma outside brackets. */
function declaredOn(line, first) {
  const out = [first];
  let depth = 0;
  for (let i = line.indexOf("=") + 1; i < line.length; i++) {
    const c = line[i];
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === '"' || c === "'" || c === "`") { const q = c; for (i++; i < line.length && line[i] !== q; i++) if (line[i] === "\\") i++; }
    else if (c === ";" && depth === 0) break;
    else if (c === "," && depth === 0) { const m = /^\s*([\w$]+)\s*=/.exec(line.slice(i + 1)); if (m) out.push(m[1]); }
  }
  return out;
}
function checkUniqueNames(named) {
  const seen = new Map(), dup = [];
  for (const [name, text] of named) {
    for (const m of text.matchAll(TOP_NAME)) {
      const line = text.slice(m.index, text.indexOf("\n", m.index) < 0 ? text.length : text.indexOf("\n", m.index));
      const names = /^(const|let|var)\s/.test(m[0]) ? declaredOn(line, m[1]) : [m[1]];
      for (const n of names) {
        if (seen.has(n) && seen.get(n) !== name) dup.push(n + " (" + seen.get(n) + ", " + name + ")");
        else seen.set(n, name);
      }
    }
  }
  if (dup.length) throw new Error("top-level names declared in more than one module: " + dup.join(", "));
}

/** The two scripts, as text, and the modules in each. */
export function composeScripts() {
  const worker = orderFrom(path.join(SRC, "bootstrap", "worker.js"));
  const inWorker = new Set(worker);
  const page = orderFrom(path.join(SRC, "bootstrap", "main.js")).filter((f) => !inWorker.has(f));
  const named = [...worker, ...page].map((f) => [path.relative(SRC, f), stripModule(readFileSync(f, "utf8"))]);
  checkUniqueNames(named);
  for (const [name, text] of named) {
    /* text inside a script element ends at "</script", and "<!--" can start a state that swallows it */
    if (/<\/script|<!--/i.test(text)) throw new Error(name + " contains </script or <!-- and cannot be inlined");
  }
  const scriptOf = (list) => '"use strict";\n\n' + list.map(([, text]) => text).join("\n\n") + "\n";
  return { worker: scriptOf(named.slice(0, worker.length)), page: scriptOf(named.slice(worker.length)), modules: named.length };
}

/* metchurial-js, the one third-party piece (the owner's own SQL front-ends with the ANTLR runtime, allowed by the owner
   for SQL files): its bundle inlined as text, unchanged, with its notices; the page runs it only for SQL files */
const SQL_BUNDLE = path.join(ROOT, "vendor", "metchurial-js", "metchurial.js");
export function sqlBundle() {
  const text = readFileSync(SQL_BUNDLE, "utf8");
  if (/<\/script|<!--/i.test(text)) throw new Error("vendor/metchurial-js/metchurial.js contains </script or <!-- and cannot be inlined");
  return text;
}

/*
 * The example company folder (examples/), for the page on GitHub Pages only: its files, the dictionary and the registry
 * files inlined as JSON text the page opens on request, so the site can be tried with nothing to download. The page
 * built for release carries none of it.
 */
export function examplesJson(dir) {
  const files = [];
  const walk = (d, rel) => {
    for (const name of readdirSync(d).sort()) {
      const full = path.join(d, name), r = rel ? rel + "/" + name : name;
      if (statSync(full).isDirectory()) walk(full, r);
      else files.push({ path: r, data: readFileSync(full).toString("base64") });
    }
  };
  walk(path.join(dir, "company"), "");
  const text = (f) => readFileSync(path.join(dir, f), "utf8");
  const json = JSON.stringify({ folder: "예제 회사", files, dictionary: text("dictionary.json"), registry: { sensitive: text("registry/sensitive.json"), permission: text("registry/permission.csv"), schema: text("registry/schema.json") } });
  /* nothing in it may end the script element it sits in */
  return json.replace(/</g, "\\u003c");
}

/** The whole page, as text; with `examples`, the example folder inlined (the GitHub Pages build). */
export function composePage(o = {}) {
  const { worker, page } = composeScripts();
  const version = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
  const template = readFileSync(path.join(SRC, "index.template.html"), "utf8");
  for (const slot of ["{{WORKER_SCRIPT}}", "{{SCRIPT}}", "{{VERSION}}", "{{SQL_BUNDLE}}"]) {
    if (!template.includes(slot)) throw new Error("src/page/index.template.html is missing the " + slot + " placeholder");
  }
  const notice = "<!-- GENERATED FILE. Edit src/page/ and run npm run build; do not edit this file by hand. -->\n";
  const filled = template.replaceAll("{{VERSION}}", version).replace("{{SQL_BUNDLE}}", () => sqlBundle()).replace("{{WORKER_SCRIPT}}", () => worker).replace("{{SCRIPT}}", () => page);
  const whole = filled.replace(/^(<!doctype html>\n)/i, `$1${notice}`);
  if (!o.examples) return whole;
  const tag = `<script type="application/json" id="fdexamples">${examplesJson(o.examples)}</script>\n`;
  return whole.replace('<script id="fdworker">', () => tag + '<script id="fdworker">');
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  /* node tools/build/compose.mjs --examples examples --out site/index.html: the page for GitHub Pages */
  const at = (flag) => { const i = process.argv.indexOf(flag); return i >= 0 ? process.argv[i + 1] : ""; };
  if (at("--examples")) {
    const out = at("--out") || path.join(ROOT, "site", "index.html");
    mkdirSync(path.dirname(out), { recursive: true });
    const made = composePage({ examples: path.resolve(at("--examples")) });
    writeFileSync(out, made);
    console.log(`built ${out} with the examples: ${Buffer.byteLength(made)} bytes`);
    process.exit(0);
  }
  const made = composePage();
  if (process.argv.includes("--check")) {
    let now = "";
    try { now = readFileSync(OUT, "utf8"); } catch (_e) { /* missing is stale */ }
    if (now !== made) {
      console.error("index.html is not what src/page makes: run npm run build and commit it");
      process.exit(1);
    }
    console.log("index.html is current");
  } else {
    writeFileSync(OUT, made);
    console.log(`built index.html: ${composeScripts().modules} modules, ${Buffer.byteLength(made)} bytes`);
  }
}
