// SPDX-License-Identifier: Apache-2.0
// The page's layers and modules, held to their rules: who may import whom, through which file, in which form.

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { SRC } from "../../tools/build/compose.mjs";

/** The layers each layer may import from (itself always included); `application/ports` is named on its own. */
const MAY = {
  domain: ["domain"],
  application: ["application", "domain"],
  infrastructure: ["infrastructure", "application/ports", "domain"],
  interface: ["interface", "application", "domain"],
  bootstrap: ["bootstrap", "interface", "infrastructure", "application", "domain"],
};

function* jsFiles(dir) {
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) yield* jsFiles(full);
    else if (name.endsWith(".js")) yield full;
  }
}
const files = [...jsFiles(SRC)];
const rel = (f) => path.relative(SRC, f).split(path.sep).join("/");
/** A file's layer and module: `domain/text/segment.js` is in layer domain, module domain/text. */
const placeOf = (r) => {
  const [layer, mod] = r.split("/");
  return { layer, module: layer === "bootstrap" ? "bootstrap" : layer + "/" + mod };
};

test("every source file starts with its licence line", () => {
  const without = files.filter((f) => !readFileSync(f, "utf8").startsWith("// SPDX-License-Identifier: Apache-2.0\n")).map(rel);
  assert.deepEqual(without, []);
});

test("an import is a named import of a relative path", () => {
  const bad = [];
  for (const f of files) {
    for (const line of readFileSync(f, "utf8").split("\n")) {
      if (/^import\b/.test(line) && !/^import\s*\{/.test(line)) bad.push(rel(f) + ": " + line);
      const m = line.match(/from\s*"([^"]+)"/);
      if (/^(import|export)\b/.test(line) && m && !m[1].startsWith(".")) bad.push(rel(f) + ": " + line);
    }
  }
  assert.deepEqual(bad, []);
});

test("each layer imports only the layers below it, and another module only through its index.js", () => {
  const bad = [];
  for (const f of files) {
    const from = placeOf(rel(f));
    const text = readFileSync(f, "utf8");
    for (const m of text.matchAll(/^(?:import|export)\s*\{[^}]*\}\s*from\s*"(\.\.?\/[^"]+)"/gm)) {
      const resolved = path.resolve(path.dirname(f), m[1]);
      const target = rel(resolved);
      /* nothing outside src/page: the page is its own code */
      if (target.startsWith("../")) { bad.push(rel(f) + " imports " + target + " (outside src/page)"); continue; }
      const to = placeOf(target);
      const allowed = MAY[from.layer] || [];
      const ok = allowed.includes(to.layer) || allowed.some((a) => a.includes("/") && to.module === a);
      if (!ok) bad.push(rel(f) + " imports " + target + " (" + from.layer + " may import " + allowed.join(", ") + ")");
      if (to.module !== from.module && to.layer !== "bootstrap" && !target.endsWith("/index.js")) bad.push(rel(f) + " imports " + target + ", not its module's index.js");
    }
  }
  assert.deepEqual(bad, []);
});

test("the domain touches no browser or Node global", () => {
  const bad = [];
  for (const f of files.filter((x) => rel(x).startsWith("domain/"))) {
    const code = readFileSync(f, "utf8").replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "");
    for (const g of [/\bdocument\.\w/, /\bwindow\.\w/, /\blocalStorage\b/, /\bnavigator\.\w/, /\bfetch\(/, /\bpostMessage\b/, /\bprocess\.\w/, /\bconsole\.\w/]) {
      if (g.test(code)) bad.push(rel(f) + " uses " + g.source);
    }
  }
  assert.deepEqual(bad, []);
});

test("the network has one gate: only infrastructure/ai/http.js calls fetch; nothing else opens a connection", () => {
  const CALLS = /\bfetch\s*\(|XMLHttpRequest|new\s+WebSocket|new\s+EventSource|sendBeacon/;
  const callers = files.filter((f) => CALLS.test(readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ""))).map(rel);
  assert.deepEqual(callers, ["infrastructure/ai/http.js"]);
});
