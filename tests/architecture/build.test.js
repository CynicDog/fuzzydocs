// SPDX-License-Identifier: Apache-2.0
// The build: the modules come in an order the imports allow, no top-level name is declared twice, and the page made
// is one file with both scripts in it.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { composeEngine, composePage, composeScripts, importsOf, SRC } from "../../tools/build/compose.mjs";

test("the page is composed from the modules, the worker's script first", () => {
  const { worker, page, modules } = composeScripts();
  assert.ok(modules > 3);
  assert.ok(worker.startsWith('"use strict";'));
  assert.ok(!/^\s*(import|export)\b/m.test(worker + page), "no import or export is left");
  const html = composePage();
  assert.ok(html.startsWith("<!doctype html>\n<!-- GENERATED FILE."));
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(html), "every placeholder is filled");
});

test("the vendored engine is composed in a closure of its own; the page carries it only when a module reaches it", () => {
  const sql = path.join(SRC, "infrastructure", "sql", "engine.js");
  const wanted = new Map();
  for (const dep of importsOf(sql)) wanted.set(dep.path, new Set(dep.names));
  const engine = composeEngine(wanted);
  assert.ok(engine.startsWith("const PARIS_ENGINE = (() => {"));
  assert.match(engine, /return Object\.freeze\(\{ [^}]*runScript[^}]*\}\);/);
  const { page, engine: inPage } = composeScripts();
  assert.equal(inPage, 0);
  assert.ok(!page.includes("PARIS_ENGINE"));
  assert.ok(!composePage().includes('id="metchurial-src"'));
});
