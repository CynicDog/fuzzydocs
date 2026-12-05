// SPDX-License-Identifier: Apache-2.0
// The company's sensitive and permission files read as metchurial reads them (#120): JSON or CSV, a dotted column
// filling the empty parts; a column matched by its name, a near name, every column of a table, or strictly; the entry
// agreeing best with the table; permissions by employee, table and column; masked by rule or by type.
import assert from "node:assert/strict";
import { test } from "node:test";
import { granted, maskByRule, matchColumn, readPermissions, readSensitive, sensitiveIndex } from "../../../../src/page/domain/privacy/index.js";

const JSON_FILE = `[
  {"server": "bronze", "schema": "MYSCHEMA", "table": "TBACCT", "column": "ACCT_NO", "enc_type": "계좌번호"},
  {"server": "bronze", "schema": "MYSCHEMA", "table": "TBACCT", "column": "RRNO", "enc_type": "주민번호", "rule": "BACK7"},
  {"server": "bronze", "schema": "OTHER", "table": "TBCUST", "column": "RRNO", "enc_type": "외국인번호"},
  {"column": "MYSCHEMA.TBACCT.EMAIL", "enc_type": "이메일"},
  {"column": "ADDR", "enc_type": "주소"},
  {"table": "TBSECRET", "column": "*", "enc_type": "기밀"},
  {"enc_type": "no column"}
]`;

test("read as JSON or CSV; a dotted column fills the empty parts; an entry with no column skipped; a file of the other kind refused", () => {
  const s = readSensitive(JSON_FILE);
  assert.equal(s.entries.length, 6);
  assert.equal(s.skipped, 1);
  assert.deepEqual(s.entries[3], { server: "", catalog: "", schema: "MYSCHEMA", table: "TBACCT", column: "EMAIL", encType: "이메일", rule: "" });
  const csv = readSensitive("﻿server,catalog,schema,table,column,enc_type,rule\nbronze,,MYSCHEMA,TBACCT,RRNO,주민번호,BACK7\n,,,,\"ADDR\",주소,\n");
  assert.deepEqual(csv.entries.map((e) => [e.table, e.column, e.encType, e.rule]), [["TBACCT", "RRNO", "주민번호", "BACK7"], ["", "ADDR", "주소", ""]]);
  assert.throws(() => readSensitive('[{"employee_id": "1", "table": "T"}]'), /permission file/);
  assert.throws(() => readPermissions('[{"column": "A", "enc_type": "이름"}]'), /sensitive file/);
});

test("matched by name (case, _ and - aside), a near name, every column of a table; the entry agreeing best with the table; strictly, only there", () => {
  const ix = sensitiveIndex(readSensitive(JSON_FILE).entries);
  const m = (c, at, o) => { const r = matchColumn(ix, c, at, o); return r ? [r.how, r.entry.encType] : null; };
  assert.deepEqual(m("rr-no", { tables: ["TBNOTE"] }), ["name", "주민번호"], "a column sensitive wherever it is read");
  assert.deepEqual(m("rrno", { tables: ["tbcust"], schema: "other" }), ["name", "외국인번호"], "the entry of its own table");
  assert.deepEqual(m("rrmo"), ["near", "주민번호"], "a letter off");
  assert.deepEqual(m("addr_x"), ["near", "주소"], "a letter more");
  assert.equal(m("adxy"), null, "two letters off");
  /* a Hangul syllable apart is another word: 주문번호 is not 주민번호 */
  const ko = sensitiveIndex(readSensitive('[{"column": "주민번호", "enc_type": "주민번호"}]').entries);
  assert.equal(matchColumn(ko, "주문번호"), null);
  assert.equal(matchColumn(ko, "주민_번호").how, "name");
  assert.equal(m("no"), null);
  assert.deepEqual(m("anything", { tables: ["TBSECRET"] }), ["table", "기밀"]);
  assert.equal(m("rrno", { tables: ["TBNOTE"] }, { strict: true }), null, "strictly, not in another table");
  assert.deepEqual(m("rrno", { tables: ["TBACCT"] }, { strict: true }), ["name", "주민번호"]);
  assert.deepEqual(m("addr", { tables: ["ANY"] }, { strict: true }), ["name", "주소"], "an entry naming no table matches anywhere");
});

test("permissions: the employee, the table exactly (case and backticks aside), the column or every one; nothing for a table missing", () => {
  const p = readPermissions('[{"employee_id": "20120206", "server": "BRONZE", "schema": "MYSCHEMA", "table": "TBACCT", "column": "EMAIL"}, {"employee_id": "77009999", "schema": "MYSCHEMA", "table": "`tbacct`", "column": ""}, {"employee_id": "1", "table": "*"}]');
  assert.equal(granted(p, "20120206", "EMAIL", { tables: ["TBACCT"], schema: "MYSCHEMA" }), true);
  assert.equal(granted(p, "20120206", "RRNO", { tables: ["TBACCT"] }), false);
  assert.equal(granted(p, "77009999", "RRNO", { tables: ["TBACCT"] }), true);
  assert.equal(granted(p, "77009999", "RRNO", { tables: ["TBACCT"], schema: "OTHER" }), false);
  assert.equal(granted(p, "1", "RRNO", { tables: ["TBACCT"] }), false, "* grants nothing");
  assert.equal(granted(p, "", "EMAIL", { tables: ["TBACCT"] }), false);
});

test("masked by rule, else by type; length and separators kept", () => {
  assert.equal(maskByRule("900101-1234567", "주민번호", "BACK7"), "900101-•••••••");
  assert.equal(maskByRule("900101-1234567", "주민번호"), "900101-•••••••");
  assert.equal(maskByRule("110-123-456789", "계좌번호"), "110-123-••••••");
  assert.equal(maskByRule("M12345678", "여권번호"), "M1234••••");
  assert.equal(maskByRule("010-1234-5678", "전화번호"), "010-1234-••••");
  assert.equal(maskByRule("kim.minsu@corp.com", "이메일"), "k••.•••••@corp.com");
  assert.equal(maskByRule("서울시 강남구 테헤란로 123", "주소"), "서울시 강남구 •••• •••");
  assert.equal(maskByRule("김민수", "이름"), "김••");
  assert.equal(maskByRule("ABCDEF", "기밀", "FRONT2"), "••CDEF");
  assert.equal(maskByRule("ABC-DEF", "", "ALL"), "•••-•••");
  assert.equal(maskByRule("ABCDEF", "모르는 유형"), "A•••••");
});
