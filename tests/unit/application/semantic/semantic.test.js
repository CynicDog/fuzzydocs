// SPDX-License-Identifier: Apache-2.0
// The semantic bridge and conformance (#135, #136) on the corporate corpus's registry (tools/fixtures/corporate.mjs):
// terms linked to their standard columns by name, words and context, never by spelling alone; metrics left unlinked;
// the schema's columns measured against the meta; where a linked term and its column disagree.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { bridgeIssues, conformance, cutWords, proposeBridge } from "../../../../src/page/application/semantic/index.js";
import { parseGlossary, typeKind } from "../../../../src/page/domain/glossary/index.js";
import { deriveMeta, learnWords } from "../../../../src/page/domain/meta/index.js";
import { readSensitive } from "../../../../src/page/domain/privacy/index.js";
import { readSchema } from "../../../../src/page/domain/schema/index.js";

const out = mkdtempSync(path.join(tmpdir(), "fuzzydocs-sem-"));
execFileSync(process.execPath, [path.join(import.meta.dirname, "../../../../tools/fixtures/corporate.mjs"), out]);
const reg = (f) => readFileSync(path.join(out, "registry", f), "utf8");
/* the IT meta made from the schema and the sensitive file; its words learned, the given ones winning */
const metaColumns = deriveMeta(readSchema(reg("schema-syscat.csv")).tables, readSensitive(reg("sensitive.json")).entries);
const meta = { columns: metaColumns, words: learnWords(metaColumns) };
const terms = parseGlossary(reg("business-dictionary.json")).terms;

test("cut into standard words, longest first; a part no word is kept whole", () => {
  assert.deepEqual(cutWords("고객번호", meta.words).map((w) => w.abbr), ["CUST", "NO"]);
  /* 휴대전화 is no word learned (MBL_TEL_NO has two parts unknown): kept whole */
  assert.deepEqual(cutWords("휴대전화 번호", meta.words).map((w) => [w.word, w.abbr]), [["휴대전화", ""], ["번호", "NO"]]);
  assert.deepEqual(cutWords("고객특이사항", meta.words).map((w) => [w.word, w.abbr]), [["고객", "CUST"], ["특이사항", ""]]);
});

test("the bridge: by name and words, coded columns by their words; metrics left unlinked; spelling alone links nothing", () => {
  const by = new Map(proposeBridge(terms, meta).map((b) => [b.term.name, b]));
  const top = (n) => (by.get(n).links[0] || {}).column?.physical;
  assert.equal(top("고객번호"), "CUST_NO");
  assert.ok(by.get("고객번호").sure);
  assert.equal(top("휴대전화번호"), "MBL_TEL_NO");
  assert.equal(top("고객등급"), "CUST_GRD_CD", "a term for a coded column");
  assert.equal(top("급여"), "SAL_AMT");
  assert.equal(top("판매가"), "UNIT_PRC", "by its synonym 단가");
  assert.equal(by.get("매출액").links.length, 0, "a metric is no column");
  assert.ok(!by.get("주민등록번호").links.some((l) => l.column.physical === "ORD_NO"), "주민번호 is not 주문번호");
  assert.ok(by.get("고객번호").links[0].signals.some((s) => s.name === "words" && /고객=CUST \+ 번호=NO/.test(s.why)));
});

test("context: the values of a sheet's column the term names, found in an extract's standard column", () => {
  const sheet = { tables: [{ columns: [{ name: "오더번호" }], rows: [["O1"], ["O2"], ["O3"]] }] }, extract = { tables: [{ columns: [{ name: "ORD_NO" }], rows: [["O1"], ["O2"], ["O3"], ["O4"]] }] };
  const t = { id: 0, name: "주문", korean: "", synonyms: ["오더번호"], path: [], type: "" };
  const [b] = proposeBridge([t], { columns: meta.columns.filter((c) => c.physical === "ORD_NO").map((c) => ({ ...c, logical: "주문식별자" })), words: [] }, { docs: [sheet, extract] });
  assert.equal(b.links[0].column.physical, "ORD_NO");
  assert.deepEqual(b.links[0].signals.map((s) => [s.name, s.why]), [["context", "100%"]]);
});

test("the schema against the meta: standard, deviates, non-standard near a standard; where each standard is used", () => {
  const c = conformance({ tables: readSchema(reg("schema-syscat.csv")).tables }, meta);
  assert.deepEqual([c.deviates, c.nonstandard], [1, 2], "MBL_TELNO and CUST_EMAIL; YM is a standard of its own");
  const addr = c.columns.find((x) => x.table === "D_CUST" && x.column === "ADDR");
  assert.deepEqual([addr.status, addr.diffs], ["deviates", [{ what: "length", standard: 200, actual: 100 }]]);
  assert.equal(c.columns.find((x) => x.column === "MBL_TELNO").near.physical, "MBL_TEL_NO");
  assert.deepEqual(c.uses.get("CUST_NO").map((u) => u.server).sort(), ["PRDDW", "PRDDW", "PRDOLTP", "PRDOLTP"]);
});

test("a term and its standard disagreeing on the type", () => {
  assert.deepEqual(bridgeIssues({ type: "INTEGER" }, meta.columns.find((c) => c.physical === "CUST_NO"), typeKind).map((x) => x.what), ["type"]);
  assert.deepEqual(bridgeIssues({ type: "VARCHAR(10)" }, meta.columns.find((c) => c.physical === "CUST_NO"), typeKind), []);
});

test("the IT meta as the source of truth: every standard with at most one term, a term its key and its label; a choice by the standard, none included", async () => {
  const { assignStandards, roleOf } = await import("../../../../src/page/application/semantic/index.js");
  const br = proposeBridge(terms, meta);
  const rows = assignStandards(br, meta.columns);
  assert.equal(rows.length, meta.columns.length, "every standard, the terms left-joined");
  const of = (p) => rows.find((r) => r.column.physical === p);
  assert.equal(of("MBL_TEL_NO").term.name, "휴대전화번호");
  assert.equal(of("MBL_TEL_NO").how, "sure");
  assert.deepEqual([roleOf({ physical: "DEPT_CD" }), roleOf({ physical: "DEPT_NM" }), roleOf({ physical: "SAL_AMT" })], ["key", "label", "value"]);
  /* a choice by the standard: none, or another term */
  const key = (t) => String(t.record ?? t.name);
  assert.equal(assignStandards(br, meta.columns, { MBL_TEL_NO: "" }).find((r) => r.column.physical === "MBL_TEL_NO").term, null);
  const other = terms.find((t) => t.name === "고객번호");
  const chosen = assignStandards(br, meta.columns, { MBL_TEL_NO: key(other) }, key, (k) => terms.find((t) => key(t) === k)).find((r) => r.column.physical === "MBL_TEL_NO");
  assert.deepEqual([chosen.term.name, chosen.how], ["고객번호", "chosen"]);
});

test("a term that names a standard exactly is sure over one whose name only begins it: 부서명, not 부서", async () => {
  const { assignStandards } = await import("../../../../src/page/application/semantic/index.js");
  const m = { columns: [{ physical: "DEPT_NM", logical: "부서명" }], words: [{ word: "부서", abbr: "DEPT" }, { word: "명", abbr: "NM" }] };
  const ts = [{ id: 0, name: "부서", korean: "", synonyms: [], path: [], type: "" }, { id: 1, name: "부서명", korean: "", synonyms: [], path: [], type: "" }];
  const br = proposeBridge(ts, m);
  const [row] = assignStandards(br, m.columns);
  assert.ok(row.candidates[1].score >= 0.85, "the neighbour is close behind");
  assert.deepEqual([row.how, row.term.name], ["sure", "부서명"]);
  assert.ok(br[1].sure);
  /* two exact names: neither is sure */
  const twice = assignStandards(proposeBridge([ts[1], { ...ts[0], id: 2, synonyms: ["부서명"] }], m), m.columns)[0];
  assert.equal(twice.how, "ask");
});

test("a term answers to its standard's names, which the matching ignores", async () => {
  const { termNames } = await import("../../../../src/page/domain/glossary/index.js");
  const t = { ...terms.find((x) => x.name === "고객번호"), standard: ["CUST_NO", "고객번호"] };
  assert.ok(termNames(t).includes("CUST_NO"));
  const a = proposeBridge([t], meta)[0], b = proposeBridge([{ ...t, standard: [] }], meta)[0];
  assert.deepEqual(a.links.map((l) => [l.column.physical, l.score]), b.links.map((l) => [l.column.physical, l.score]));
});

test("a column's DDL description (REMARKS, its Korean name) puts a non-standard column near the standard whose logical name it is", async () => {
  const { readSchema, schemaIndex } = await import("../../../../src/page/domain/schema/index.js");
  const s = schemaIndex(readSchema("SERVER,TABSCHEMA,TABNAME,COLNAME,TYPENAME,LENGTH,SCALE,REMARKS\nDW,DW,D_CUST,CUST_PHONE,VARCHAR,20,,휴대전화번호\nDW,DW,D_CUST,MBL_TEL_NO,VARCHAR,20,,휴대전화번호\n").tables);
  assert.equal(s.tables[0].columns[0].remarks, "휴대전화번호");
  const c = conformance(s, meta).columns;
  assert.deepEqual([c[0].status, c[0].near && c[0].near.physical, c[0].nearBy], ["nonstandard", "MBL_TEL_NO", "remarks"]);
  assert.equal(c[1].status, "standard");
});

test("the IT meta made from the schema and the sensitive file: standards by the most of their columns, near names set aside, personal data, the words learned", () => {
  const of = (p) => metaColumns.find((c) => c.physical === p);
  assert.deepEqual([of("MBL_TEL_NO").logical, of("MBL_TEL_NO").sensitive, of("MBL_TEL_NO").rule], ["휴대전화번호", true, "BACK4"]);
  assert.equal(of("MBL_TELNO"), undefined, "spelt as MBL_TEL_NO but for _: near it, no standard");
  assert.equal(of("CUST_EMAIL"), undefined, "described as EMAIL_ADDR is: near it");
  assert.deepEqual([of("ADDR").type, of("ADDR").length, of("ADDR").seen.types.length], ["VARCHAR", 200, 2], "200 in one table, 100 in another: the first");
  assert.equal(of("CUST_GRD_CD").domain, "코드");
  const words = learnWords(metaColumns);
  const w = (abbr) => (words.find((x) => x.abbr === abbr) || {}).word;
  assert.deepEqual([w("NO"), w("CUST"), w("GRD"), w("ADDR"), w("EMAIL")], ["번호", "고객", "등급", "주소", "이메일"]);
  assert.ok(words.every((x) => x.from === "learned"));
  assert.equal(learnWords(metaColumns, [{ word: "고객사", abbr: "CUST" }]).find((x) => x.abbr === "CUST").word, "고객사", "a given word wins");
});
