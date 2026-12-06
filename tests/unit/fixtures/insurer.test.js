// SPDX-License-Identifier: Apache-2.0
// The insurer corpus (fixtures/insurer): its identifiers valid under their standards, its facts the simulation's own
// (a run writes the committed bytes), every written document held to the facts, and the Solvency II templates
// consistent with one another as a supervisor's validations would require.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { checkDoc } from "../../../tools/fixtures/insurer/check.mjs";
import { iban, ibanValid, lei, leiValid } from "../../../tools/fixtures/insurer/ids.mjs";
import { qrtSheets } from "../../../tools/fixtures/insurer/qrt.mjs";

const ROOT = path.join(import.meta.dirname, "../../../fixtures/insurer");
const facts = JSON.parse(readFileSync(path.join(ROOT, "world/facts.json"), "utf8"));

test("IBANs and LEIs: published examples validate; the company's are made valid and stay so", () => {
  for (const code of ["GB82WEST12345698765432", "NL91ABNA0417164300", "IE29AIBK93115212345678"]) assert.ok(ibanValid(code), code);
  assert.ok(leiValid("506700GE1G29325QX363"), "GLEIF's own LEI");
  assert.ok(ibanValid(iban("IE", "KMOR99021440271855")));
  assert.ok(leiValid(lei("KM0000IE7Q3D5XN2W8")));
  assert.ok(leiValid(facts.company.lei));
  for (const a of facts.company.accounts) assert.ok(ibanValid(a.iban.replace(/ /g, "")), a.iban);
});

test("the facts are the simulation's: a run writes the committed facts.json", () => {
  const out = mkdtempSync(path.join(tmpdir(), "insurer-"));
  execFileSync(process.execPath, [path.join(import.meta.dirname, "../../../tools/fixtures/insurer/simulate.mjs"), out]);
  assert.equal(readFileSync(path.join(out, "facts.json"), "utf8"), readFileSync(path.join(ROOT, "world/facts.json"), "utf8"));
});

test("every written document holds to the facts", () => {
  const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = path.join(dir, n); return statSync(p).isDirectory() ? walk(p) : n.endsWith(".md") ? [p] : []; });
  for (const f of walk(path.join(ROOT, "docs"))) assert.deepEqual(checkDoc(f, facts), [], path.relative(ROOT, f));
});

test("the Solvency II templates agree with one another", () => {
  const sh = Object.fromEntries(qrtSheets(facts, 2025));
  const get = (s, code, col = -1) => { const r = sh[s].find((x) => x[0] === code); return col < 0 ? r[r.length - 1] : r[col]; };
  assert.ok(Math.abs(get("S.02.01.02", "R0500") - get("S.02.01.02", "R0900") - get("S.02.01.02", "R1000")) <= 1, "assets less liabilities is the excess");
  assert.equal(get("S.02.01.02", "R0510"), get("S.17.01.02", "R0320"), "technical provisions");
  assert.equal(get("S.02.01.02", "R0550"), get("S.17.01.02", "R0280"), "risk margin");
  assert.equal(get("S.02.01.02", "R0270"), get("S.17.01.02", "R0330"), "reinsurance recoverables");
  assert.equal(get("S.23.01.01", "R0290", 2), get("S.02.01.02", "R1000"), "own funds are the excess of assets over liabilities");
  assert.equal(get("S.23.01.01", "R0580", 2), get("S.25.01.21", "R0220"), "SCR");
  assert.equal(get("S.23.01.01", "R0600", 2), get("S.28.01.01", "R0400"), "MCR");
  const mcr = get("S.28.01.01", "R0400"), scr = get("S.28.01.01", "R0310");
  assert.ok(mcr >= Math.floor(scr * 0.25) && mcr <= Math.ceil(scr * 0.45), "the MCR in its corridor");
});

test("the databases: the registry reads back through the page's parsers; the built-in example is the registry's", async () => {
  const { readSchema } = await import("../../../src/page/domain/schema/index.js");
  const { readSensitive } = await import("../../../src/page/domain/privacy/index.js");
  const { KESTRELMOOR_SCHEMA, KESTRELMOOR_SENSITIVE } = await import("../../../src/page/interface/terms/kestrelmoor.js");
  const reg = (f) => readFileSync(path.join(ROOT, "world/registry", f), "utf8");
  const csv = readSchema(reg("schema-syscat.csv")), json = readSchema(reg("schema.json"));
  assert.equal(csv.tables.length, json.tables.length);
  assert.ok(json.tables.length >= 60, `${json.tables.length} tables`);
  assert.deepEqual(new Set(json.tables.map((t) => t.server)), new Set(["KMPAS01", "LARCH01", "KMCLM01", "KMFIN01", "KMHR01", "KMDW01", "KMMART01"]));
  assert.equal(readSensitive(reg("sensitive.json")).entries.length, readSensitive(reg("sensitive.csv")).entries.length);
  assert.deepEqual(JSON.parse(KESTRELMOOR_SCHEMA), JSON.parse(reg("schema.json")), "the built-in schema is the registry's");
  assert.deepEqual(JSON.parse(KESTRELMOOR_SENSITIVE), JSON.parse(reg("sensitive.json")), "the built-in sensitive file is the registry's");
});

test("each server's DDL parses in its own dialect (Db2's column definitions are a known gap of metchurial-js's grammar)", async () => {
  const { SERVERS, serverDdl, DIALECT_OF } = await import("../../../tools/fixtures/insurer/databases.mjs");
  const { checkSql, schemaTables } = await import("../../../tools/fixtures/insurer/sqlcheck.mjs");
  const tables = schemaTables(readFileSync(path.join(ROOT, "world/registry/schema.json"), "utf8"));
  for (const [name, s] of Object.entries(SERVERS)) {
    if (name === "KMMART01" || s.dialect === "Db2") continue;
    assert.deepEqual(checkSql(serverDdl(name), DIALECT_OF[s.dialect], tables).problems, [], name);
  }
});
