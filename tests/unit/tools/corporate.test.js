// SPDX-License-Identifier: Apache-2.0
// The corporate corpus generator (#138): its folder and registry written; the schema, the IT meta's sensitive columns,
// the permissions and the dictionary read as the page reads them; each SQL file's tables are in the schema.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { parseGlossary } from "../../../src/page/domain/glossary/index.js";
import { readPermissions, readSensitive } from "../../../src/page/domain/privacy/index.js";
import { readSchema, schemaIndex } from "../../../src/page/domain/schema/index.js";

test("the corporate corpus: documents, SQL on the schema's tables, and a registry the page reads", () => {
  const out = mkdtempSync(path.join(tmpdir(), "fuzzydocs-corp-"));
  execFileSync(process.execPath, [path.join(import.meta.dirname, "../../../tools/fixtures/corporate.mjs"), out]);
  const walk = (d) => readdirSync(d).flatMap((n) => { const f = path.join(d, n); return statSync(f).isDirectory() ? walk(f) : [f]; });
  const files = walk(path.join(out, "가온유통")), reg = (f) => readFileSync(path.join(out, "registry", f), "utf8");
  assert.ok(files.some((f) => f.endsWith(".docx")) && files.some((f) => f.endsWith(".xlsx")) && files.some((f) => f.endsWith(".pptx")));
  const schema = schemaIndex(readSchema(reg("schema-syscat.csv")).tables);
  assert.equal(new Set(schema.tables.map((t) => t.server)).size, 3);
  for (const f of files.filter((x) => x.endsWith(".sql"))) {
    const names = [...readFileSync(f, "utf8").matchAll(/\b(SALES|DW|HR)\.(\w+)/g)].map((m) => m[0]);
    assert.ok(names.length && names.every((n) => schema.find(n).length), f + ": " + names.join());
  }
  assert.ok(readSensitive(reg("sensitive.json")).entries.some((e) => e.column === "RRN" && e.rule === "BACK7"));
  assert.equal(readPermissions(reg("permission.csv")).length, 3);
  assert.ok(parseGlossary(reg("business-dictionary.json")).terms.length >= 25);
  assert.match(reg("it-meta.csv"), /^표준컬럼명,논리명,데이터타입/);
});
