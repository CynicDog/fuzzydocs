// SPDX-License-Identifier: Apache-2.0
// The server's PostgreSQL client without a server: SCRAM-SHA-256 against RFC 7677's example, md5 as PostgreSQL
// computes it, the protocol's messages framed and read back across split chunks, values to and from text, and the
// settings read from DATABASE_URL and the PG* variables.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { bindMessage, databaseConfig, md5Password, messageReader, paramText, parseValue, queryMessage, scramFinish, scramStart, scramVerify, startupMessage } from "../../../src/server/infrastructure/postgres/index.js";

test("SCRAM-SHA-256 as RFC 7677 works its example through", () => {
  const start = scramStart("user", "rOprNGfwEbeRWgbNEkqO");
  assert.equal(start.message, "n,,n=user,r=rOprNGfwEbeRWgbNEkqO");
  const fin = scramFinish(start, "r=rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0,s=W22ZaJ0SNY7soEsUEjb6gQ==,i=4096", "pencil");
  assert.equal(fin.message, "c=biws,r=rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0,p=dHzbZapWIk4jUhN+Ute9ytag9zjfMHgsqmmiz7AndVQ=");
  assert.ok(scramVerify("v=6rriTRBi23WpRR/wtup+mMhUZUn/dB5nLTJRsjl95G4=", fin.serverSignature));
  assert.ok(!scramVerify("v=AAAA", fin.serverSignature));
  assert.throws(() => scramFinish(start, "r=someoneelse,s=AAAA,i=4096", "pencil"), /nonce/);
});

test("md5 as PostgreSQL hashes a password", () => {
  /* PostgreSQL keeps postgres/postgres as md53175bce1d3201d16594cebf9d7eb3f9d; the answer is md5 of that and the salt */
  const salt = Buffer.from([1, 2, 3, 4]);
  assert.equal(md5Password("postgres", "postgres", salt), "md5" + createHash("md5").update(Buffer.concat([Buffer.from("3175bce1d3201d16594cebf9d7eb3f9d"), salt])).digest("hex"));
  assert.notEqual(md5Password("alice", "secret", Buffer.from([1, 2, 3, 4])), md5Password("alice", "secret", Buffer.from([1, 2, 3, 5])));
});

test("messages are framed by their length, and read back whole however the chunks fall", () => {
  const start = startupMessage({ user: "u", database: "d" });
  assert.equal(start.readInt32BE(0), start.length);
  assert.equal(start.readInt32BE(4), 196608);
  const q = queryMessage("select 1");
  assert.equal(String.fromCharCode(q[0]), "Q");
  assert.equal(q.readInt32BE(1), q.length - 1);
  const b = bindMessage(["1", null, "한"]);
  assert.equal(String.fromCharCode(b[0]), "B");
  /* a row description, two data rows and ReadyForQuery, as the server sends them, in chunks of 3 bytes */
  const msg = (type, body) => { const out = Buffer.alloc(5 + body.length); out[0] = type.charCodeAt(0); out.writeInt32BE(4 + body.length, 1); body.copy(out, 5); return out; };
  const i16 = (n) => { const x = Buffer.alloc(2); x.writeInt16BE(n); return x; }, i32 = (n) => { const x = Buffer.alloc(4); x.writeInt32BE(n); return x; };
  const field = Buffer.concat([Buffer.from("n\0"), i32(0), i16(0), i32(23), i16(4), i32(-1), i16(0)]);
  const row = (v) => (v === null ? Buffer.concat([i16(1), i32(-1)]) : Buffer.concat([i16(1), i32(Buffer.byteLength(v)), Buffer.from(v)]));
  const all = Buffer.concat([msg("T", Buffer.concat([i16(1), field])), msg("D", row("42")), msg("D", row(null)), msg("Z", Buffer.from("I"))]);
  const r = messageReader(), got = [];
  for (let i = 0; i < all.length; i += 3) { r.push(all.subarray(i, i + 3)); for (let m = r.next(); m; m = r.next()) got.push(m); }
  assert.deepEqual(got.map((m) => m.type), ["T", "D", "D", "Z"]);
  assert.deepEqual(got[0].fields, [{ name: "n", oid: 23 }]);
  assert.deepEqual(got[1].values, ["42"]);
  assert.deepEqual(got[2].values, [null]);
  assert.equal(got[3].status, "I");
});

test("values to and from text: arrays as literals, numbers exact, dates as written", () => {
  assert.equal(paramText(["a", 'b"c', "d\\e", null]), '{"a","b\\"c","d\\\\e",NULL}');
  assert.equal(paramText([true, false]), '{"t","f"}');
  assert.equal(paramText(null), null);
  assert.equal(parseValue("42", 23), 42);
  assert.equal(parseValue("9007199254740993", 20), "9007199254740993");
  assert.equal(parseValue("0.30000000000000004", 1700), "0.30000000000000004");
  assert.equal(parseValue("t", 16), true);
  assert.equal(parseValue("2025-01-01", 1082), "2025-01-01");
  assert.equal(parseValue("2025-01-01 00:00:00+00", 1184).toISOString(), "2025-01-01T00:00:00.000Z");
});

test("where the database is: DATABASE_URL first, the PG* variables for the rest; none means none", () => {
  assert.equal(databaseConfig({}), null);
  const a = databaseConfig({ DATABASE_URL: "postgres://fd:p%40ss@db.example:6543/fuzzy?sslmode=require" });
  assert.deepEqual({ ...a, ca: undefined }, { host: "db.example", port: 6543, user: "fd", password: "p@ss", database: "fuzzy", ssl: "require", ca: undefined });
  const b = databaseConfig({ PGHOST: "pg", PGUSER: "me", PGPASSWORD: "x", PGDATABASE: "d", PGSSLMODE: "disable" });
  assert.deepEqual([b.host, b.port, b.user, b.database, b.ssl], ["pg", 5432, "me", "d", "disable"]);
  assert.throws(() => databaseConfig({ DATABASE_URL: "mysql://x/y" }), /postgres/);
  assert.throws(() => databaseConfig({ DATABASE_URL: "postgres://x/y?sslmode=sometimes" }), /sslmode/);
});
