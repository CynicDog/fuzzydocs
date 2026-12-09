// SPDX-License-Identifier: Apache-2.0
// The server over HTTP against a real PostgreSQL (DATABASE_URL; skipped without one), started as `npm start` starts
// it, on a free port and a schema of its own: the probes; the page; a dictionary put, read, given a new shape whose
// type change casts every value, then one that would lose a value (409, the value named, nothing changed); a stale
// revision refused; writes refused without the token; a stop that finishes what is under way.

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, test } from "node:test";
import { newDictionary, putRecord } from "../../src/page/domain/glossary/index.js";
import { startServer } from "../../src/server/bootstrap/start.js";
import { createPool, databaseConfig } from "../../src/server/infrastructure/postgres/index.js";

const skip = process.env.DATABASE_URL ? false : "no DATABASE_URL: the server's tests need a PostgreSQL";
const schema = "fdhttp_" + randomBytes(4).toString("hex"), TOKEN = randomBytes(12).toString("hex");
let srv, logs = [];
const call = async (method, path, body, token = TOKEN) => {
  const res = await fetch(srv.url + path, { method, headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text && res.headers.get("content-type")?.includes("json") ? JSON.parse(text) : text, headers: res.headers };
};

before(async () => {
  if (skip) return;
  srv = await startServer({ ...process.env, FUZZYDOCS_PORT: "0", FUZZYDOCS_DB_SCHEMA: schema, FUZZYDOCS_TOKEN: TOKEN }, { log: (o) => logs.push(o), signals: false });
  await srv.migrating;
});
after(async () => {
  if (skip) return;
  if (srv) await srv.stop().catch(() => {});
  const pool = createPool(databaseConfig(process.env));
  const v = (await pool.query("select schema_name from information_schema.schemata where schema_name like 'dict_d%'")).rows;
  for (const { schema_name } of v) if (logs.some((l) => JSON.stringify(l).includes(schema_name))) await pool.query(`drop schema if exists "${schema_name}" cascade`);
  await pool.query(`drop schema if exists "${schema}" cascade`);
  await pool.end();
});

test("the probes and the page", { skip }, async () => {
  assert.deepEqual((await call("GET", "/healthz")).body, { ok: true });
  assert.equal((await call("GET", "/readyz")).status, 200);
  const page = await call("GET", "/");
  assert.equal(page.status, 200);
  assert.match(page.body, /^<!doctype html>/);
  assert.deepEqual((await call("GET", "/api/v1/info")).body, { store: "postgresql", token: true, version: 1 });
  assert.equal((await call("GET", "/nothing")).status, 404);
  assert.equal((await call("POST", "/api/v1/dictionaries")).status, 405);
});

test("a dictionary through the API: put, read, a new shape cast, one refused with the value it would lose", { skip }, async () => {
  const shape = { levels: [{ key: "l1", name: "대분류", type: "object", fields: [] }], termAt: 0, termLabel: "용어", fields: [{ key: "limit", name: "한도", type: "string", role: "" }] };
  let d = newDictionary("API test", shape, 1);
  d = putRecord(d, { path: ["보험"], name: "a", values: { limit: "100" } }, 1);
  assert.equal((await call("PUT", "/api/v1/dictionaries/" + d.id, { dictionary: d, revision: null }, "")).status, 401, "no token, no write");
  const put = await call("PUT", "/api/v1/dictionaries/" + d.id, { dictionary: d, revision: null });
  assert.equal(put.status, 200);
  logs.push({ view: put.body.view });
  assert.deepStrictEqual((await call("GET", "/api/v1/dictionaries/" + d.id)).body.dictionary, d);
  const toNumber = { ...shape, fields: [{ key: "limit", name: "한도", type: "number", role: "" }] };
  const cast = await call("PUT", `/api/v1/dictionaries/${d.id}/shape`, { shape: toNumber, revision: put.body.revision });
  assert.equal(cast.status, 200, JSON.stringify(cast.body));
  const now = (await call("GET", "/api/v1/dictionaries/" + d.id)).body;
  assert.equal(now.dictionary.records[0].values.limit, 100);
  assert.equal(now.dictionary.kinds[0].fields[0].type, "number");
  /* a word in the field: going back to number from text keeps it, but to a boolean it cannot */
  const toBool = { ...shape, fields: [{ key: "limit", name: "한도", type: "boolean", role: "" }] };
  const refused = await call("PUT", `/api/v1/dictionaries/${d.id}/shape`, { shape: toBool, revision: now.revision });
  assert.equal(refused.status, 409);
  assert.deepEqual(refused.body.rejected.map((r) => [r.term, r.value]), [["a", 100]]);
  assert.equal((await call("GET", "/api/v1/dictionaries/" + d.id)).body.revision, now.revision, "nothing changed");
  const stale = await call("PUT", "/api/v1/dictionaries/" + d.id, { dictionary: d, revision: put.body.revision });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.revision, now.revision);
  assert.equal((await call("DELETE", "/api/v1/dictionaries/" + d.id)).status, 204);
  assert.equal((await call("GET", "/api/v1/dictionaries/" + d.id)).status, 404);
  assert.equal((await call("PUT", "/api/v1/dictionaries/bad%20key", { dictionary: d })).status, 422);
});

test("the registry files through the API, and what is logged", { skip }, async () => {
  assert.equal((await call("GET", "/api/v1/registry/schema")).status, 404);
  const put = await call("PUT", "/api/v1/registry/sensitive", { name: "s.csv", text: "column,enc_type\nRRNO,주민번호\n" });
  assert.equal(put.status, 200);
  assert.equal(put.body.name, "s.csv");
  assert.equal((await call("GET", "/api/v1/registry/meta")).status, 404);
  assert.ok(logs.some((l) => l.path === "/api/v1/registry/sensitive" && l.status === 200 && typeof l.ms === "number"));
  assert.ok(!JSON.stringify(logs).includes(TOKEN), "the token is never logged");
  assert.ok(!JSON.stringify(logs).includes("주민번호"), "no body is logged");
});

test("a stop finishes what is under way, then answers no more", { skip }, async () => {
  /* a write whose body is still coming when the stop is asked for */
  const { request } = await import("node:http");
  const body = JSON.stringify({ name: "late.csv", text: "column,enc_type\nEMAIL,이메일\n" });
  const pending = new Promise((resolve, reject) => {
    const req = request(srv.url + "/api/v1/registry/sensitive", { method: "PUT", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body), authorization: "Bearer " + TOKEN } }, (res) => { res.resume(); res.on("end", () => resolve(res.statusCode)); });
    req.on("error", reject);
    req.write(body.slice(0, 10));
    setTimeout(() => req.end(body.slice(10)), 300);
  });
  await new Promise((r) => setTimeout(r, 100));
  const stopping = srv.stop();
  assert.equal(await pending, 200);
  await stopping;
  await assert.rejects(fetch(srv.url + "/healthz"));
  srv = null;
});
