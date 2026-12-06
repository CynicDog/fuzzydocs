// SPDX-License-Identifier: Apache-2.0
// A name written in a document, as a term's documents are counted: across the folder and in one document, agreeing.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Corpus } from "../../../../src/page/application/indexing/index.js";
import { termsOf } from "../../../../src/page/domain/text/index.js";

const doc = (name, text, family = "text") => ({ name, path: name, family, text, meta: {}, blocks: [{ kind: "p", text }], tables: [] });

test("exactIn agrees with exactMatches: a phrase, one word without reading the text, and a query's ORDER BY is not a name", async () => {
  const c = new Corpus();
  const docs = [
    doc("a.md", "The order date was set when the order was placed."),
    doc("b.md", "Orders by region, and a border date."),
    doc("c.sql", "SELECT id FROM t ORDER BY id", "sql"),
    doc("d.sql", "SELECT order_date FROM orders", "sql"),
  ];
  for (const d of docs) c.add(d, termsOf(d.text));
  await c.build();
  const at = (name) => c.exactMatches(name).map((r) => c.docs[r.doc].name).sort();
  assert.deepEqual(at("Order Date"), ["a.md"], "an identifier written joined (order_date) is one word to the index");
  assert.deepEqual(at("Order"), ["a.md"], "the index is enough outside queries; a query's ORDER BY is not the name");
  for (const name of ["Order Date", "Order", "Border"]) {
    const across = new Set(at(name));
    for (let i = 0; i < c.docs.length; i++) assert.equal(c.exactIn(name, i), across.has(c.docs[i].name), `${name} in ${c.docs[i].name}`);
  }
});
