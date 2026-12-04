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
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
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

/** The relative paths a module imports, resolved to paths under src/page. */
export function importsOf(file, text = readFileSync(file, "utf8")) {
  const out = [];
  for (const re of [IMPORT_RE, /^export\s*\{[^}]*\}\s*from\s*"(\.\.?\/[^"]+)";/gm]) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) out.push(path.resolve(path.dirname(file), m[1]));
  }
  return out;
}

/**
 * The modules `entry` reaches, each after the modules it imports. A cycle is refused with its path: in one script
 * scope a module's top-level code may only use what came before it.
 * @param {string} entry an absolute path
 * @returns {string[]}
 */
export function orderFrom(entry) {
  const order = [], done = new Set(), open = [];
  const visit = (file) => {
    if (done.has(file)) return;
    const at = open.indexOf(file);
    if (at >= 0) throw new Error("import cycle: " + open.slice(at).concat(file).map((f) => path.relative(SRC, f)).join(" -> "));
    open.push(file);
    for (const dep of importsOf(file)) visit(dep);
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
function checkUniqueNames(named) {
  const seen = new Map(), dup = [];
  for (const [name, text] of named) {
    for (const m of text.matchAll(TOP_NAME)) {
      if (seen.has(m[1]) && seen.get(m[1]) !== name) dup.push(m[1] + " (" + seen.get(m[1]) + ", " + name + ")");
      else seen.set(m[1], name);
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

/** The whole page, as text. */
export function composePage() {
  const { worker, page } = composeScripts();
  const version = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
  const template = readFileSync(path.join(SRC, "index.template.html"), "utf8");
  for (const slot of ["{{WORKER_SCRIPT}}", "{{SCRIPT}}", "{{VERSION}}"]) {
    if (!template.includes(slot)) throw new Error("src/page/index.template.html is missing the " + slot + " placeholder");
  }
  const notice = "<!-- GENERATED FILE. Edit src/page/ and run npm run build; do not edit this file by hand. -->\n";
  const filled = template.replaceAll("{{VERSION}}", version).replace("{{WORKER_SCRIPT}}", () => worker).replace("{{SCRIPT}}", () => page);
  return filled.replace(/^(<!doctype html>\n)/i, `$1${notice}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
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
