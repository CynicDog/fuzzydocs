// SPDX-License-Identifier: Apache-2.0
// The schema laid over the folder (#125): the test drive's claimants.csv an extract of a database table, with its types,
// in Ossie and in sensitive matching; a query's columns resolved and its * unwrapped; laid again from the reading.
import assert from "node:assert/strict";
import { test } from "node:test";
import { placeOfTable, sensitiveOf } from "../../../../src/page/application/glossary/index.js";
import { applySchema } from "../../../../src/page/application/schema/index.js";
import { readSensitive, sensitiveIndex } from "../../../../src/page/domain/privacy/index.js";
import { readSchema, schemaIndex } from "../../../../src/page/domain/schema/index.js";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";
import { sampleFiles } from "../../../support/fixtures.js";

const docs = (await Promise.all(sampleFiles().map((f) => extractFile(f)))).filter(Boolean);
const schema = schemaIndex(readSchema('{"CLM.TBCLAIMANT": {"server": "gold", "columns": [{"사고번호": {"type": "VARCHAR", "length": 10}}, {"이름": {"type": "VARCHAR", "length": 100}}, {"지역": {"type": "VARCHAR", "length": 20}}, "사고일자"]}, "SALES.ORDERS": {"columns": ["order_id", "cust_id", "amount"]}}').tables);

test("a sheet tied to the table it is an extract of; strict sensitive matching by the table", () => {
  const r = applySchema(docs, schema);
  assert.ok(r.extracts >= 1);
  const d = docs.find((x) => x.path === "보상/claimants.csv"), t = d.tables[0];
  assert.deepEqual([t.db.name, t.db.found, t.db.of], ["gold.CLM.TBCLAIMANT", 3, 4]);
  assert.deepEqual(placeOfTable(d, t).tables.includes("TBCLAIMANT"), true);
  /* an entry for TBCLAIMANT's 이름, strictly: masked in the extract */
  const index = sensitiveIndex(readSensitive('[{"schema": "CLM", "table": "TBCLAIMANT", "column": "이름", "enc_type": "이름"}]').entries);
  assert.ok(sensitiveOf(docs, { index, strict: true }).matches.some((m) => m.header === "이름" && docs[m.doc] === d));
  /* no schema: untied */
  applySchema(docs, null);
  assert.equal(t.db, undefined);
});

test("a query's lineage: a column with no table resolved to the one read that has it; a * unwrapped; laid again from the reading", () => {
  const q = { tables: [], sql: { reads: [{ full: "sales.orders" }, { full: "clm.tbclaimant" }], writes: [], lineage: [{ statement: 0, target: "", columns: [{ name: "amount", from: ["?.amount"] }, { name: "o.*", from: ["sales.orders.*"] }] }] } };
  applySchema([q], schema);
  assert.deepEqual(q.sql.lineage[0].columns.map((c) => [c.name, c.from]), [["amount", ["sales.orders.amount"]], ["order_id", ["sales.orders.order_id"]], ["cust_id", ["sales.orders.cust_id"]], ["amount", ["sales.orders.amount"]]]);
  applySchema([q], null);
  assert.deepEqual(q.sql.lineage[0].columns[0].from, ["?.amount"]);
});
