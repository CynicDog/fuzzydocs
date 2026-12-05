// SPDX-License-Identifier: Apache-2.0
// The company's schema read in every form metchurial reads (#125); a folder's table matched to the database table it
// is an extract of; a query's column given its table among those the query reads.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readSchema, schemaIndex, tableName } from "../../../../src/page/domain/schema/index.js";

const KEYED = `{
  "BRONZE.MYSCHEMA.TBACCT": {"server": "bronze", "columns": [{"ACCT_NO": {"type": "VARCHAR", "length": 20}}, {"CUST_ID": {"type": "INTEGER"}}, {"RRNO": {"type": "CHAR", "length": 13}}, {"BALANCE": {"type": "DECIMAL", "length": 18, "scale": 2}}]},
  "MYSCHEMA.TBCUST": {"server": "bronze", "columns": ["CUST_ID", {"name": "CUST_NM"}, "ADDR"]}
}`;

test("every form: keyed tables, a list of them, table objects with defaults, the managed CSV, SYSCAT's rows", () => {
  const k = readSchema(KEYED);
  assert.deepEqual(k.tables.map((t) => [tableName(t), t.columns.length]), [["BRONZE.MYSCHEMA.TBACCT", 4], ["bronze.MYSCHEMA.TBCUST", 3]]);
  assert.deepEqual(k.tables[0].columns[3], { name: "BALANCE", type: "DECIMAL", length: 18, scale: 2 });
  assert.equal(readSchema(`[${KEYED}]`).tables.length, 2);
  const d = readSchema('{"tables": [{"server": "s", "schema": "A", "table": "T", "columns": ["X", "Y"]}], "defaults": {"schema": "A"}}');
  assert.deepEqual([d.tables[0].table, d.defaults.schema], ["T", "A"]);
  const csv = readSchema("SERVER,SCHEMA,TABLE,COLNAME,TYPENAME,LENGTH,SCALE\nbronze,MYSCHEMA,TBACCT,ACCT_NO,VARCHAR,20,\nbronze,MYSCHEMA,TBACCT,RRNO,CHAR,13,\n");
  assert.deepEqual(csv.tables[0].columns.map((c) => [c.name, c.type, c.length]), [["ACCT_NO", "VARCHAR", 20], ["RRNO", "CHAR", 13]]);
  const sys = readSchema('[{"TABSCHEMA": "MYSCHEMA", "TABNAME": "TBACCT", "COLNAME": "EMAIL", "TYPENAME": "VARCHAR"}]');
  assert.deepEqual([sys.tables[0].schema, sys.tables[0].table, sys.tables[0].columns[0].name], ["MYSCHEMA", "TBACCT", "EMAIL"]);
});

test("an extract: the table holding most of its columns, two at least and three in five; a query's column, the one table read having it", () => {
  const ix = schemaIndex(readSchema(KEYED).tables);
  assert.equal(ix.extractOf(["acct_no", "Cust-Id", "rrno", "memo"]).table.table, "TBACCT");
  assert.equal(ix.extractOf(["cust_id", "memo", "note", "x"]), null, "one column of four");
  assert.equal(ix.ownerOf("cust_nm", ["MYSCHEMA.TBACCT", "MYSCHEMA.TBCUST"]), "MYSCHEMA.TBCUST");
  assert.equal(ix.ownerOf("cust_id", ["MYSCHEMA.TBACCT", "MYSCHEMA.TBCUST"]), "", "two tables have it: not known");
  assert.deepEqual(ix.columnsOf("tbcust").map((c) => c.name), ["CUST_ID", "CUST_NM", "ADDR"]);
});
