// SPDX-License-Identifier: Apache-2.0
// The build: the modules come in an order the imports allow, no top-level name is declared twice, and the page made
// is one file with both scripts in it.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { composePage, composeScripts } from "../../tools/build/compose.mjs";

test("the page is composed from the modules, the worker's script first", () => {
  const { worker, page, modules } = composeScripts();
  assert.ok(modules > 3);
  assert.ok(worker.startsWith('"use strict";'));
  assert.ok(!/^\s*(import|export)\b/m.test(worker + page), "no import or export is left");
  const html = composePage();
  assert.ok(html.startsWith("<!doctype html>\n<!-- GENERATED FILE."));
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(html), "every placeholder is filled");
});

test("the page carries no SQL engine; its one third-party piece is metchurial-js, inlined as text with its notices", () => {
  const html = composePage();
  for (const gone of ["PARIS_ENGINE", "metchurial-src", "runScript"]) assert.ok(!html.includes(gone), gone);
  /* the bundle is text the page starts in a worker only for SQL files, never a script the page runs */
  const m = /<script type="text\/plain" id="fdsql">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(m, "inlined as text");
  assert.match(m[1], /^\/\*! metchurial-js/, "its licence notice first");
  assert.match(m[1], /ANTLR 4 JavaScript runtime/, "its third-party notices kept");
  assert.equal((html.match(/metchurial-js Bundle License/g) || []).length, 1, "once");
});

test("the example company folder is in the page GitHub Pages serves only; the release page carries none of it", () => {
  assert.ok(!composePage().includes('id="fdexamples"'));
  const pages = composePage({ examples: path.join(import.meta.dirname, "../../examples") });
  const m = /<script type="application\/json" id="fdexamples">([\s\S]*?)<\/script>/.exec(pages);
  assert.ok(m, "inlined as JSON");
  const ex = JSON.parse(m[1]);
  assert.ok(ex.files.some((f) => f.path === "영업/쿼리/monthly_revenue.sql"));
  assert.ok(ex.files.length >= 20);
  assert.deepEqual(Object.keys(ex.registry), ["sensitive", "permission", "schema"]);
  assert.ok(JSON.parse(ex.dictionary));
});
