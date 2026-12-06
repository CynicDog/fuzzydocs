// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { sqlEdges } from "../../../../src/page/domain/sql/index.js";

const q = (name, reads, writes = []) => ({ name, family: "sql", sql: { reads: reads.map((full) => ({ full })), writes, columns: [] } });

test("a link's direction is the way the data goes: sheet to reader, writer to sheet, writer to reader; two readers none", () => {
  const docs = [
    { name: "orders.csv", family: "sheet", tables: [{ title: "orders", columns: [{ name: "id" }] }] },
    q("read orders.sql", ["sales.orders"]),
    q("load orders.sql", [], ["sales.orders"]),
    q("also reads.sql", ["sales.orders"]),
  ];
  const by = new Map(sqlEdges(docs).map((e) => [`${e.a}-${e.b}`, e.from]));
  assert.equal(by.get("0-1"), 0, "the sheet's data goes to the query that reads it");
  assert.equal(by.get("0-2"), 2, "the query that writes the table, to its sheet");
  assert.equal(by.get("1-2"), 2, "the writer to the reader");
  assert.equal(by.get("1-3"), -1, "two readers share the table: no direction");
});
