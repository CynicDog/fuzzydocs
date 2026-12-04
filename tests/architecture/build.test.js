// SPDX-License-Identifier: Apache-2.0
// The build: the modules come in an order the imports allow, no top-level name is declared twice, and the page made
// is one file with both scripts in it.

import assert from "node:assert/strict";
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

test("the page carries no SQL engine, no vendored code and no SQL front-end", () => {
  const html = composePage();
  for (const gone of ["PARIS_ENGINE", "metchurial-src", "runScript", "vendor/"]) assert.ok(!html.includes(gone), gone);
});
