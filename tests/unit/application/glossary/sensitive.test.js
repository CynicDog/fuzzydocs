// SPDX-License-Identifier: Apache-2.0
// What the dictionary marks sensitive, in the sample folder (#53): 고객명 (개인정보: true) names customers.csv's 이름
// column; its values are masked in the passages export, and no masked value reaches it. Each Ossie dataset says where it
// came from.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ossieModel, sensitiveOf, suspectEntries } from "../../../../src/page/application/glossary/index.js";
import { Corpus, passagesJsonl } from "../../../../src/page/application/indexing/index.js";
import { dictionaryFromTerms, dictionaryTerms, parseGlossary } from "../../../../src/page/domain/glossary/index.js";
import { formMasker, maskByRule, masker, matchColumn, readPermissions, readSensitive, sensitiveIndex } from "../../../../src/page/domain/privacy/index.js";
import { termsOf } from "../../../../src/page/domain/text/index.js";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";
import { sampleFiles } from "../../../support/fixtures.js";

const docs = (await Promise.all(sampleFiles().map((f) => extractFile(f)))).filter(Boolean);
const g = parseGlossary(readFileSync(path.join(import.meta.dirname, "../../../../fixtures/glossary.sample.json"), "utf8"));
const corpus = new Corpus();
for (const d of docs) corpus.add(d, termsOf(d.text));
await corpus.build({});

test("the dictionary's 개인정보 is read, kept through a dictionary, and names the sensitive columns and their values", () => {
  assert.equal(g.terms.find((t) => t.name === "고객명").sensitive, true);
  assert.equal(g.terms.filter((t) => t.sensitive).length, 1);
  assert.equal(dictionaryTerms(dictionaryFromTerms("d", g.terms)).find((t) => t.name === "고객명").sensitive, true);
  const s = sensitiveOf(corpus.docs, g.terms);
  assert.ok(s.names.has("이름"));
  /* 이름 in customers.csv, and name in candidates.tsv: 고객명's synonym Name names both */
  assert.equal(s.columns, 2);
  assert.ok(s.values.has("Candidate A"));
  assert.ok(s.values.has("김민수") && s.values.has("박영희"), [...s.values].join());
});

test("no masked value reaches the passages export; without masking they are there", () => {
  const s = sensitiveOf(corpus.docs, g.terms), m = masker(s.values);
  const plain = passagesJsonl(corpus, g.terms), masked = passagesJsonl(corpus, g.terms, m.text);
  for (const v of s.values.keys()) {
    assert.ok(plain.includes(v), "unmasked, " + v + " is exported");
    assert.ok(!masked.includes(v), "masked, " + v + " is not");
  }
  assert.match(masked, /김••/);
});

test("each Ossie dataset says where it came from: file, place, when changed and by whom", () => {
  const m = ossieModel(corpus.docs, g.terms, "sample").semantic_model[0];
  const sheet = m.datasets.find((d) => d.source.startsWith("재무/예산_집계.xlsx"));
  const p = JSON.parse(sheet.custom_extensions[0].data).provenance;
  assert.equal(p.file, "재무/예산_집계.xlsx");
  assert.match(p.place, /!A/);
  assert.match(p.modified, /^2026-03-09/);
  assert.equal(p.author, "재무팀");
});

test("the company's sensitive file over the folder: columns matched with their type and rule, a permission unmasking one; none of their values in the export", () => {
  const index = sensitiveIndex(readSensitive('[{"column": "이름", "enc_type": "이름"}, {"table": "customers", "column": "고객번호", "enc_type": "계좌번호", "rule": "BACK2"}, {"table": "other", "column": "지역", "enc_type": "주소"}]').entries);
  const loose = sensitiveOf(corpus.docs, [], { index });
  assert.deepEqual(loose.matches.filter((m) => m.from === "file").map((m) => [corpus.docs[m.doc].name, m.header, m.encType, m.how]).sort(), [["customers.csv", "고객번호", "계좌번호", "name"], ["customers.csv", "이름", "이름", "name"], ["customers.csv", "지역", "주소", "name"], ["분기 매출 시트.xlsx", "지역", "주소", "name"]]);
  /* strictly, 지역 is sensitive only in a table named other */
  assert.ok(!sensitiveOf(corpus.docs, [], { index, strict: true }).matches.some((m) => m.header === "지역"));
  /* masked by type and rule, in the export */
  const m = masker(loose.values, maskByRule), out = passagesJsonl(corpus, [], m.text);
  assert.ok(!out.includes("김민수") && out.includes("김••"));
  assert.ok(!/\b1001\b/.test(out) && out.includes("10••"), "고객번호 BACK2");
  /* a permission for this employee unmasks 이름 in customers */
  const permissions = readPermissions('[{"employee_id": "E1", "table": "customers", "column": "이름"}]');
  const mine = sensitiveOf(corpus.docs, [], { index, permissions, employeeId: "E1" });
  assert.ok(mine.matches.find((x) => x.header === "이름").granted);
  assert.ok(!mine.values.has("김민수") && mine.values.has("1001"));
});

test("suspects: a column no entry names whose values have a sensitive form, proposed as an entry by its table", () => {
  const t = (columns, rows) => ({ title: "", sheet: "", columns: columns.map((name) => ({ name, type: "text" })), rows });
  const folder = [
    { name: "members.xlsx", tables: [t(["name", "contact", "joined"], [["Kim", "kim@a.com", "2026-01-02"], ["Lee", "lee@b.kr", "2026-02-03"], ["Park", "park@c.org", "2026-03-04"]])] },
    { name: "staff.csv", tables: [{ ...t(["id", "rrn_x"], [["1", "800101-2345678"], ["2", "990505-1234567"], ["3", "010101-3456789"]]), db: { table: "TBSTAFF", schema: "HR" } }] },
  ];
  const index = sensitiveIndex(readSensitive('[{"column": "name", "enc_type": "이름"}]').entries);
  const s = sensitiveOf(folder, [], { index });
  assert.deepEqual(s.suspects.map((x) => [x.header, x.kind]), [["contact", "이메일"], ["rrn_x", "주민번호"]]);
  assert.ok(!s.suspects.some((x) => x.header === "name"), "named by an entry: not a suspect");
  assert.deepEqual(suspectEntries(s.suspects), [{ table: "members", column: "contact", enc_type: "이메일" }, { schema: "HR", table: "TBSTAFF", column: "rrn_x", enc_type: "주민번호" }]);
});

test("what queries expose: outputs whose lineage comes from a sensitive column; entries the schema does not know", async () => {
  const { queryExposures, staleEntries } = await import("../../../../src/page/application/glossary/index.js");
  const { keyOfName } = await import("../../../../src/page/domain/privacy/index.js");
  const { readSchema, schemaIndex } = await import("../../../../src/page/domain/schema/index.js");
  const index = sensitiveIndex(readSensitive('[{"schema": "MYSCHEMA", "table": "TBACCT", "column": "RRNO", "enc_type": "주민번호", "rule": "BACK7"}, {"table": "TBACCT", "column": "NOPE", "enc_type": "이름"}]').entries);
  const rule = (col, at) => { const m = matchColumn(index, col, at); return m ? { encType: m.entry.encType, rule: m.entry.rule } : null; };
  const q = { path: "q.sql", sql: { lineage: [{ statement: 0, target: "mart.people", columns: [{ name: "jumin", from: ["MYSCHEMA.TBACCT.RRNO"] }, { name: "n", from: ["MYSCHEMA.TBACCT.ACCT_NO"] }, { name: "x", from: ["?.rrno"] }] }] } };
  assert.deepEqual(queryExposures([{ path: "a.txt" }, q], rule).map((x) => [x.doc, x.target, x.output, x.encType, x.rule]), [[1, "mart.people", "jumin", "주민번호", "BACK7"], [1, "mart.people", "x", "주민번호", "BACK7"]]);
  const schema = schemaIndex(readSchema('{"MYSCHEMA.TBACCT": {"columns": ["RRNO", "ACCT_NO"]}}').tables);
  assert.deepEqual(staleEntries([...index.byName.values()].flat(), schema, keyOfName).map((e) => e.column), ["NOPE"]);
  assert.deepEqual(staleEntries([...index.byName.values()].flat(), null, keyOfName), []);
});

test("Ossie marks a sensitive field with its type, rule and source, in one extension with what else is known; the passages export holds no masked value, by column or by form", () => {
  const index = sensitiveIndex(readSensitive('[{"column": "이름", "enc_type": "이름"}, {"column": "rrn", "enc_type": "주민등록번호", "rule": "BACK7"}]').entries);
  const rule = (col, at) => { const m = matchColumn(index, col, at); return m ? { encType: m.entry.encType, rule: m.entry.rule, from: "sensitive file" } : null; };
  const m = ossieModel(corpus.docs, g.terms, "s", [], { sensitive: rule }).semantic_model[0];
  const f = m.datasets.find((d) => d.source === "고객/customers.csv").fields.find((x) => x.label === "이름");
  const ext = JSON.parse(f.custom_extensions[0].data);
  assert.deepEqual(ext.sensitive, { enc_type: "이름", rule: null, from: "sensitive file" });
  assert.equal(ext.term, "고객명", "with the term it is, in the same extension");
  assert.match(f.ai_context.instructions, /Personal data \(이름\): its values are masked/);
  /* a 주민번호 written in a document's text is masked by its form, as the sensitive file lists 주민등록번호 */
  const extra = new Corpus();
  for (const d of corpus.docs) extra.add(d, termsOf(d.text));
  extra.add({ path: "memo.txt", name: "memo.txt", family: "text", meta: {}, blocks: [{ type: "paragraph", text: "담당 김민수, 주민번호 900101-1234567" }], text: "담당 김민수, 주민번호 900101-1234567", tables: [], unreadable: null }, []);
  const s = sensitiveOf(extra.docs, [], { index }), mv = masker(s.values, maskByRule), fm = formMasker(["주민등록번호", "이름"]);
  const out = passagesJsonl(extra, [], (t) => fm.text(mv.text(t)));
  assert.ok(!out.includes("900101-1234567") && out.includes("900101-•••••••"));
  assert.ok(!out.includes("김민수"));
});
