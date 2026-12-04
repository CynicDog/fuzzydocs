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

test("the vendored engine is composed in a closure of its own, and the workers' script does not carry it", () => {
  const { worker, page } = composeScripts();
  assert.ok(page.includes("const PARIS_ENGINE = (() => {"));
  assert.ok(!worker.includes("PARIS_ENGINE"));
  assert.match(page, /const \{ newSession, runScript, scAdoptTemp \} = PARIS_ENGINE;/);
  assert.ok(composePage().includes('<script type="text/plain" id="metchurial-src">'));
});
