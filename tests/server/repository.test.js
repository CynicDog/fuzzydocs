// SPDX-License-Identifier: Apache-2.0
// The repository against a real PostgreSQL (DATABASE_URL; skipped without one), each run in a schema of its own,
// dropped after:
// - the client: SCRAM, types, an error with its SQLSTATE and the connection still usable, a transaction rolled back;
// - the migrations, run by two at once (the advisory lock): once;
// - the Enterprise dictionary written and read back as it was, its revision checked, its views typed;
// - a dictionary of one's own with free values, a group's attributes and a list of objects, read back as it was;
// - the registry files kept as rows and given back as the page reads them.

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, test } from "node:test";
import { newDictionary, putGroup, putRecord } from "../../src/page/domain/glossary/index.js";
import { readSchema } from "../../src/page/domain/schema/index.js";
import { enterpriseDictionary } from "../../src/page/interface/terms/enterprise.js";
import { KESTRELMOOR_SCHEMA, KESTRELMOOR_SENSITIVE } from "../../src/page/interface/terms/index.js";
import { createPool, databaseConfig } from "../../src/server/infrastructure/postgres/index.js";
import { postgresRepository } from "../../src/server/infrastructure/repository/index.js";

const URL_ = process.env.DATABASE_URL;
const skip = URL_ ? false : "no DATABASE_URL: the repository's tests need a PostgreSQL";
const schema = "fdtest_" + randomBytes(4).toString("hex");
let pool, repo;
const views = [];

before(async () => {
  if (skip) return;
  pool = createPool(databaseConfig(process.env), { size: 4 });
  repo = postgresRepository(pool, { schema });
});
after(async () => {
  if (skip) return;
  for (const v of views) await pool.query(`drop schema if exists "${v}" cascade`);
  await pool.query(`drop schema if exists "${schema}" cascade`);
  await pool.end();
});

test("the client: SCRAM, types, an error with its SQLSTATE, the connection still usable, a rollback", { skip }, async () => {
  const r = await pool.query("select $1::int + 1 as n, $2::text as t, 1.5::numeric as x, true as b, date '2025-01-02' as d, null::text as z", [41, "한글"]);
  assert.deepEqual(r.rows[0], { n: 42, t: "한글", x: "1.5", b: true, d: "2025-01-02", z: null });
  await assert.rejects(pool.query("select 1/0"), (e) => e.code === "22012");
  assert.equal((await pool.query("select 2 as two")).rows[0].two, 2);
  await assert.rejects(pool.transaction(async (tx) => { await tx.query("create temp table rolled (x int)"); throw new Error("stop"); }), /stop/);
  const many = await Promise.all(Array.from({ length: 12 }, (_x, i) => pool.query("select $1::int as i, pg_sleep(0.01)", [i])));
  assert.deepEqual(many.map((x) => x.rows[0].i), [...Array(12).keys()]);
});

test("the migrations, started twice at once, run once", { skip }, async () => {
  const [a, b] = await Promise.all([repo.migrate(), postgresRepository(pool, { schema }).migrate()]);
  assert.deepEqual([...a, ...b], [1]);
  assert.ok(await repo.ready());
  const tables = (await pool.query("select table_name from information_schema.columns where table_schema = $1 and data_type = 'jsonb'", [schema])).rows;
  assert.deepEqual(tables, [], "no jsonb anywhere");
});

test("the Enterprise dictionary written and read back as it was, its revision checked, its views typed", { skip }, async () => {
  const d = enterpriseDictionary("Enterprise Business Dictionary", 1);
  const put = await repo.putDictionary(d, null);
  views.push(put.view);
  assert.equal(put.revision, 1);
  assert.equal(put.warning, null);
  const got = await repo.getDictionary(d.id);
  assert.deepStrictEqual(got.dictionary, d);
  await assert.rejects(repo.putDictionary(d, null), (e) => e.status === 409 && e.revision === 1);
  await assert.rejects(repo.putDictionary(d, 7), (e) => e.status === 409);
  const again = await repo.putDictionary({ ...d, name: "Enterprise Business Dictionary" }, 1);
  assert.equal(again.revision, 2);
  const cols = (await pool.query("select column_name, data_type from information_schema.columns where table_schema = $1 and table_name = 'terms' order by ordinal_position", [put.view])).rows;
  assert.deepEqual(cols.slice(0, 5).map((c) => c.column_name), ["term_id", "record_no", "Subject area", "Subject", "Term"]);
  assert.ok(cols.some((c) => c.column_name === "Public data standard.abbreviation" && c.data_type === "text"));
  const n = (await pool.query(`select count(*)::int as n from "${put.view}".terms`)).rows[0].n;
  assert.equal(n, d.records.length);
  const syn = (await pool.query(`select count(*)::int as n from "${put.view}"."term_Synonyms"`)).rows[0].n;
  assert.equal(syn, d.records.reduce((s, r) => s + r.values.synonyms.length, 0));
  assert.equal((await repo.listDictionaries()).length, 1);
});

test("a dictionary of one's own read back as it was: free values, a group's attributes, a list of objects, dismissed forms", { skip }, async () => {
  let d = newDictionary("보험 용어", {
    levels: [{ key: "l1", name: "대분류", type: "object", fields: [{ key: "since", name: "시작", type: "date", role: "" }] }, { key: "l2", name: "중분류", type: "array", fields: [] }],
    termAt: 1, termLabel: "용어",
    fields: [{ key: "limit", name: "한도", type: "number", role: "" }, { key: "free", name: "자유", type: "object", role: "" }, { key: "from", name: "시행일", type: "date", role: "" }],
  }, 3);
  d = putRecord(d, { path: ["계약", "보험료"], name: "수입보험료", values: { limit: 0.1 + 0.2, free: { a: [1, "두", null, { b: false }], "x/y": "" }, from: "2025-01-01" } }, 4);
  d = putRecord(d, { path: ["계약", ""], name: "계약일", values: { from: "상반기", limit: null } }, 5);
  d = putGroup(d, "l1", ["계약"], { since: "2024-07-01" }, 6);
  d.fields.push({ key: "codes", name: "코드", type: "array", role: "", children: [{ key: "code", name: "코드", type: "string", role: "" }] });
  d.records[0].values.codes = [{ code: "A1" }, {}];
  d = { ...d, readme: "# 보험", dismissed: { 0: ["WP_AMT"] } };
  const put = await repo.putDictionary(d, null);
  views.push(put.view);
  assert.equal(put.view, "dict_" + d.id.toLowerCase());
  assert.deepStrictEqual((await repo.getDictionary(d.id)).dictionary, d);
  const row = (await pool.query(`select "한도", "시행일" from "${put.view}".terms order by record_no`)).rows;
  assert.deepEqual(row, [{ 한도: "0.30000000000000004", 시행일: "2025-01-01" }, { 한도: null, 시행일: null }]);
  assert.ok(await repo.deleteDictionary(d.id));
  assert.equal(await repo.getDictionary(d.id), null);
  assert.equal((await pool.query("select count(*)::int as n from information_schema.schemata where schema_name = $1", [put.view])).rows[0].n, 0, "its views went with it");
});

test("the registry files kept as rows and given back as the page reads them", { skip }, async () => {
  const s = await repo.putRegistry("schema", "kestrelmoor-schema.json", KESTRELMOOR_SCHEMA);
  assert.equal(s.name, "kestrelmoor-schema.json");
  assert.deepEqual(readSchema(s.text).tables, readSchema(KESTRELMOOR_SCHEMA).tables);
  const t = await repo.putRegistry("sensitive", "s.csv", "column,enc_type\nRRNO,주민번호\n,빈칸\n");
  assert.equal(t.skipped, 1);
  await repo.putRegistry("sensitive", "kestrelmoor-sensitive.json", KESTRELMOOR_SENSITIVE);
  assert.equal((await repo.getRegistry("sensitive")).skipped, 0);
  await repo.deleteRegistry("schema");
  assert.equal(await repo.getRegistry("schema"), null);
  assert.equal((await pool.query(`select count(*)::int as n from "${schema}".schema_table`)).rows[0].n, 0);
});
