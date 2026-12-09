// SPDX-License-Identifier: Apache-2.0
// The repository's rules without a database: a new shape cast strictly (what cannot be cast listed, not dropped), the
// registry files as rows and back to text the page reads to the same tables and entries (the Kestrelmoor example),
// and a dictionary's views named and typed by its shape.

import assert from "node:assert/strict";
import { test } from "node:test";
import { newDictionary, putRecord } from "../../../src/page/domain/glossary/index.js";
import { readSensitive } from "../../../src/page/domain/privacy/index.js";
import { readSchema } from "../../../src/page/domain/schema/index.js";
import { KESTRELMOOR_SCHEMA, KESTRELMOOR_SENSITIVE } from "../../../src/page/interface/terms/index.js";
import { castValue, reshapeStrict } from "../../../src/server/domain/dictionary/index.js";
import { registryFileRows, registryFileText } from "../../../src/server/domain/registry/index.js";
import { viewSchemaName, viewStatements } from "../../../src/server/infrastructure/repository/index.js";

test("a value is cast to a new type only when nothing is lost", () => {
  assert.equal(castValue(" 1,5 ".replace(",", "."), "string", "number"), 1.5);
  assert.equal(castValue("12a", "string", "number").toString(), "Symbol(no)");
  assert.equal(castValue("예", "string", "boolean"), true);
  assert.equal(castValue("2025.1.2", "string", "date"), "2025-01-02");
  assert.equal(typeof castValue("2025.2.30", "string", "date"), "symbol");
  assert.deepEqual(castValue("one", "string", "array"), ["one"]);
  assert.equal(castValue(["only"], "array", "string"), "only");
  assert.equal(typeof castValue(["a", "b"], "array", "string"), "symbol");
  assert.equal(castValue(3, "number", "string"), "3");
  assert.equal(typeof castValue({ a: 1 }, "object", "string"), "symbol");
});

test("a new shape with a type change: cast where it can be, or refused with every value it would lose", () => {
  const shape = { levels: [{ key: "l1", name: "대분류", type: "object", fields: [] }], termAt: 0, termLabel: "용어", fields: [{ key: "limit", name: "한도", type: "string", role: "" }] };
  let d = newDictionary("d", shape, 1);
  d = putRecord(d, { path: ["보험"], name: "a", values: { limit: "100" } }, 1);
  d = putRecord(d, { path: ["보험"], name: "b", values: { limit: "2.5e3" } }, 1);
  const toNumber = { ...shape, fields: [{ key: "limit", name: "한도", type: "number", role: "" }] };
  const ok = reshapeStrict(d, toNumber, 2);
  assert.deepEqual(ok.rejected, []);
  assert.deepEqual(ok.dict.records.map((r) => r.values.limit), [100, 2500]);
  d = putRecord(d, { path: ["보험"], name: "c", values: { limit: "about 3" } }, 1);
  const no = reshapeStrict(d, toNumber, 2);
  assert.deepEqual(no.rejected.map((r) => [r.term, r.field, r.value]), [["c", "limit", "about 3"]]);
  assert.equal(no.dict, d, "nothing changed");
});

test("the registry files as rows, and back as text the page reads to the same tables and entries", () => {
  const schema = registryFileRows("schema", KESTRELMOOR_SCHEMA);
  assert.ok(schema.tables.length > 50);
  assert.ok(schema.tables.some((t) => t.description), "a table's description kept");
  assert.deepEqual(readSchema(registryFileText("schema", schema)).tables, readSchema(KESTRELMOOR_SCHEMA).tables);
  const csv = "SERVER,SCHEMA,TABLE,COLNAME,TYPENAME,LENGTH,SCALE\nKM,PAS,POLICY,POL_NO,CHAR,12,\nKM,PAS,POLICY,PREM,DECIMAL,15,2\n";
  assert.deepEqual(readSchema(registryFileText("schema", registryFileRows("schema", csv))).tables, readSchema(csv).tables);
  const sensitive = registryFileRows("sensitive", KESTRELMOOR_SENSITIVE);
  assert.deepEqual(readSensitive(registryFileText("sensitive", sensitive)).entries, readSensitive(KESTRELMOOR_SENSITIVE).entries);
  const withSkip = registryFileRows("sensitive", "column,enc_type\nRRNO,주민번호\n,빈칸\n");
  assert.equal(withSkip.skipped, 1);
  const ui = [{ server: "", catalog: "", schema: "PAS", table: "CUSTOMER", column: "EMAIL_ADDR", encType: "이메일", rule: "", from: "ui" }];
  assert.deepEqual(JSON.parse(registryFileText("ui-sensitive", registryFileRows("ui-sensitive", JSON.stringify(ui)))), ui);
  assert.throws(() => registryFileRows("meta", "[]"), (e) => e.status === 404);
});

test("a dictionary's views: in its own schema, a view per kind of entry, a column per level and single-valued field, typed by the field, a view per list", () => {
  assert.equal(viewSchemaName("Enterprise Business Dictionary", "dx"), "dict_enterprise_business_dictionary");
  assert.equal(viewSchemaName("보험 용어", "dmx1"), "dict_dmx1");
  const fields = [
    { id: 1, owner_kind: "term", kind_no: 0, parent_id: null, key: "about", name: "Definition", type: "string", item_type: null, position: 0 },
    { id: 2, owner_kind: "term", kind_no: 0, parent_id: null, key: "syn", name: "Synonyms", type: "array", item_type: "string", position: 1 },
    { id: 3, owner_kind: "term", kind_no: 0, parent_id: null, key: "std", name: "Standard", type: "object", item_type: null, position: 2 },
    { id: 4, owner_kind: "term", kind_no: 0, parent_id: 3, key: "len", name: "length", type: "number", item_type: null, position: 0 },
    { id: 5, owner_kind: "term", kind_no: 1, parent_id: null, key: "about", name: "Meaning", type: "string", item_type: null, position: 0 },
    { id: 6, owner_kind: "term", kind_no: 1, parent_id: null, key: "sys", name: "Systems", type: "array", item_type: "string", position: 1 },
  ];
  const kinds = [{ kind_no: 0, name: "Term", level_no: 1 }, { kind_no: 1, name: "Code value", level_no: 0 }];
  const st = viewStatements('"fuzzydocs"', "dict_x", "00000000-0000-4000-8000-000000000000", { kinds, levels: [{ level_no: 0, name: "Area" }, { level_no: 1, name: "Subject" }], fields });
  assert.match(st[0], /^drop schema if exists "dict_x" cascade$/);
  const terms = st.find((s) => s.startsWith('create view "dict_x"."terms"'));
  for (const col of ['"Area"', '"Subject"', '"Term"', '"Definition"', '"Standard.length"']) assert.ok(terms.includes(" as " + col), col);
  assert.match(terms, /"fuzzydocs"\.value_number v where .* v\.field_id = 4/);
  assert.match(terms, /t\.kind_no = 0 order by/);
  assert.ok(!terms.includes('"Meaning"'), "another kind's fields not in it");
  assert.ok(st.some((s) => s.includes('"dict_x"."term_Synonyms"')));
  /* the second kind: on the area, named as it is, its list too */
  const codes = st.find((s) => s.startsWith('create view "dict_x"."code_value"'));
  for (const col of ['"Area"', '"Code value"', '"Meaning"']) assert.ok(codes.includes(" as " + col), col);
  assert.ok(!codes.includes('"Subject"'), "its place runs to the area only");
  assert.match(codes, /t\.kind_no = 1 order by/);
  assert.ok(st.some((s) => s.includes('"dict_x"."code_value_Systems"')));
  /* the kind keyed term has `terms` though another comes first */
  const swapped = viewStatements('"fuzzydocs"', "dict_x", "00000000-0000-4000-8000-000000000000", { kinds: [{ kind_no: 0, key: "code", name: "Code value", level_no: 0 }, { kind_no: 1, key: "term", name: "Term", level_no: 1 }], levels: [{ level_no: 0, name: "Area" }, { level_no: 1, name: "Subject" }], fields: [] });
  assert.match(swapped.find((s) => s.startsWith('create view "dict_x"."terms"')), /t\.kind_no = 1 order by/);
  assert.ok(swapped.some((s) => s.startsWith('create view "dict_x"."code_value"')));
  assert.throws(() => viewStatements('"f"', "v", "'; drop table x; --", { kinds: [], levels: [], fields: [] }), /uuid/);
});
