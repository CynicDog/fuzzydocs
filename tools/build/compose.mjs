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
/** Where the vendored releases are: their modules are composed apart, in a closure of their own (`ENGINE`). */
export const VENDOR = path.join(ROOT, "vendor");
const isVendor = (f) => f.startsWith(VENDOR + path.sep);
/** The name the vendored engine's closure is bound to in the page. */
export const ENGINE = "PARIS_ENGINE";

/** The relative paths a module imports, resolved, with the names it takes from each. */
export function importsOf(file, text = readFileSync(file, "utf8")) {
  const out = [];
  for (const m of text.matchAll(/^(?:import|export)\s*\{([^}]*)\}\s*from\s*"(\.\.?\/[^"]+)";/gm)) {
    out.push({ path: path.resolve(path.dirname(file), m[2]), names: m[1].split(",").map((x) => x.trim()).filter(Boolean) });
  }
  return out;
}

/**
 * The modules `entry` reaches, each after the modules it imports. In our own modules a cycle is refused with its path:
 * in one script scope a module's top-level code may only use what came before it. In a vendored release a cycle is
 * cut where it closes (its modules call each other only from inside functions, which run later).
 * @param {string} entry an absolute path
 * @param {{ done?: Set<string>, order?: string[], vendor?: Map<string, Set<string>> }} [o] `vendor` collects, by file,
 *   the names our modules import from vendored modules, which are not followed
 * @returns {string[]}
 */
export function orderFrom(entry, o = {}) {
  const order = o.order || [], done = o.done || new Set(), open = [];
  const visit = (file) => {
    if (done.has(file)) return;
    const at = open.indexOf(file);
    if (at >= 0) {
      if (isVendor(file)) return;
      throw new Error("import cycle: " + open.slice(at).concat(file).map((f) => path.relative(SRC, f)).join(" -> "));
    }
    open.push(file);
    for (const dep of importsOf(file)) {
      if (o.vendor && !isVendor(file) && isVendor(dep.path)) {
        if (!o.vendor.has(dep.path)) o.vendor.set(dep.path, new Set());
        for (const n of dep.names) o.vendor.get(dep.path).add(n);
        continue;
      }
      visit(dep.path);
    }
    open.pop();
    done.add(file);
    order.push(file);
  };
  visit(entry);
  return order;
}

/** A module's body with its imports, re-exports, export keywords and licence line taken out; an import from a vendored
 * module becomes a read of the engine's closure. */
export function stripModule(text, file = null) {
  let t = text.replace(SPDX_RE, "");
  if (file) {
    t = t.replace(/^import\s*\{([^}]*)\}\s*from\s*"(\.\.?\/[^"]+)";\n?/gm, (m, names, rel) => (isVendor(path.resolve(path.dirname(file), rel)) ? `const { ${names.split(",").map((x) => x.trim()).filter(Boolean).join(", ")} } = ${ENGINE};\n` : m));
  }
  return t.replace(IMPORT_RE, "").replace(REEXPORT_RE, "").replace(EXPORT_RE, "").replace(/^\n+/, "").replace(/\n+$/, "");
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

/**
 * The vendored engine as one closure: its modules in an order their imports allow, inside a function, which returns
 * the names our modules import from it. Its names never meet ours.
 * @param {Map<string, Set<string>>} wanted the names our modules import, by vendored file
 */
export function composeEngine(wanted) {
  if (!wanted.size) return "";
  const order = [], done = new Set();
  for (const file of wanted.keys()) orderFrom(file, { order, done });
  /* in a script element "</script" ends it and "<!--" can begin a state that swallows its end; the vendored code has
     them in strings and patterns, where "<\/script" and "<\!--" read the same, so they are written so (the vendored
     files themselves are never changed) */
  const named = order.map((f) => [path.relative(ROOT, f), stripModule(readFileSync(f, "utf8")).replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--")]);
  checkUniqueNames(named);
  const names = [...new Set([...wanted.values()].flatMap((s) => [...s]))].sort();
  return `const ${ENGINE} = (() => {\n"use strict";\n\n${named.map(([, t]) => t).join("\n\n")}\n\nreturn Object.freeze({ ${names.join(", ")} });\n})();\n`;
}

/** The two scripts, as text, and the modules in each. */
export function composeScripts() {
  const workerVendor = new Map();
  const worker = orderFrom(path.join(SRC, "bootstrap", "worker.js"), { vendor: workerVendor });
  if (workerVendor.size) throw new Error("the workers' script reaches the vendored engine: " + [...workerVendor.keys()].map((f) => path.relative(ROOT, f)).join(", "));
  const inWorker = new Set(worker);
  const vendor = new Map();
  const page = orderFrom(path.join(SRC, "bootstrap", "main.js"), { vendor }).filter((f) => !inWorker.has(f));
  const named = [...worker, ...page].map((f) => [path.relative(SRC, f), stripModule(readFileSync(f, "utf8"), f)]);
  checkUniqueNames(named);
  for (const [name, text] of named) {
    /* text inside a script element ends at "</script", and "<!--" can start a state that swallows it */
    if (/<\/script|<!--/i.test(text)) throw new Error(name + " contains </script or <!-- and cannot be inlined");
  }
  const engine = composeEngine(vendor);
  const scriptOf = (list, lead = "") => '"use strict";\n\n' + lead + list.map(([, text]) => text).join("\n\n") + "\n";
  return { worker: scriptOf(named.slice(0, worker.length)), page: scriptOf(named.slice(worker.length), engine), modules: named.length, engine: engine.length };
}

/** The SQL front-end the engine reads statements with, and its notices, as inert text the page evaluates when SQL first
 * runs; empty when the engine is not vendored. */
export function sqlFrontend() {
  const dir = path.join(VENDOR, "paris-parquet", "vendor", "metchurial");
  let parser, notices;
  try {
    parser = readFileSync(path.join(dir, "metchurial-postgres.js"), "utf8");
    notices = readFileSync(path.join(dir, "LICENSE-BUNDLE.md"), "utf8") + "\n\n" + readFileSync(path.join(dir, "THIRD_PARTY_NOTICES.txt"), "utf8");
  } catch (_e) {
    return "";
  }
  for (const [name, text] of [["the parser", parser], ["the notices", notices]]) {
    if (/<\/script|<!--/i.test(text)) throw new Error(name + " of vendor/paris-parquet contains </script or <!-- and cannot be inlined");
  }
  return '<script type="text/plain" id="metchurial-src">' + parser + "</script>\n" + '<script type="text/plain" id="metchurial-notices">' + notices + "</script>\n";
}

/** The whole page, as text. */
export function composePage() {
  const { worker, page, engine } = composeScripts();
  const version = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
  const template = readFileSync(path.join(SRC, "index.template.html"), "utf8");
  for (const slot of ["{{WORKER_SCRIPT}}", "{{SCRIPT}}", "{{VERSION}}"]) {
    if (!template.includes(slot)) throw new Error("src/page/index.template.html is missing the " + slot + " placeholder");
  }
  const notice = "<!-- GENERATED FILE. Edit src/page/ and run npm run build; do not edit this file by hand. -->\n";
  /* the SQL front-end rides only with the engine, which rides only when a module of the page reaches it */
  const frontend = engine ? sqlFrontend() : "";
  const filled = template.replaceAll("{{VERSION}}", version).replace('<script id="fdworker">', () => frontend + '<script id="fdworker">').replace("{{WORKER_SCRIPT}}", () => worker).replace("{{SCRIPT}}", () => page);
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
