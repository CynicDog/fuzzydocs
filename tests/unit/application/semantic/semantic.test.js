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
import { readMeta, readWords } from "../../../../src/page/domain/meta/index.js";
import { readSchema } from "../../../../src/page/domain/schema/index.js";

const out = mkdtempSync(path.join(tmpdir(), "fuzzydocs-sem-"));
execFileSync(process.execPath, [path.join(import.meta.dirname, "../../../../tools/fixtures/corporate.mjs"), out]);
const reg = (f) => readFileSync(path.join(out, "registry", f), "utf8");
const meta = { columns: readMeta(reg("it-meta.csv")).columns, words: readWords(reg("standard-words.csv")) };
const terms = parseGlossary(reg("business-dictionary.json")).terms;

test("cut into standard words, longest first; a part no word is kept whole", () => {
  assert.deepEqual(cutWords("고객번호", meta.words).map((w) => w.abbr), ["CUST", "NO"]);
  assert.deepEqual(cutWords("휴대전화 번호", meta.words).map((w) => w.abbr), ["MBL_TEL", "NO"]);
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
  assert.deepEqual([c.deviates, c.nonstandard], [1, 2]);
  const addr = c.columns.find((x) => x.table === "D_CUST" && x.column === "ADDR");
  assert.deepEqual([addr.status, addr.diffs], ["deviates", [{ what: "length", standard: 200, actual: 100 }]]);
  assert.equal(c.columns.find((x) => x.column === "MBL_TELNO").near.physical, "MBL_TEL_NO");
  assert.deepEqual(c.uses.get("CUST_NO").map((u) => u.server).sort(), ["PRDDW", "PRDDW", "PRDOLTP", "PRDOLTP"]);
});

test("a linked term and its standard column disagreeing: personal data on one side, types", () => {
  const rrn = meta.columns.find((c) => c.physical === "RRN");
  assert.deepEqual(bridgeIssues({ type: "CHAR(13)", sensitive: false }, rrn, typeKind), [{ what: "sensitive-term", column: "RRN", encType: "주민번호" }]);
  assert.deepEqual(bridgeIssues({ type: "INTEGER", sensitive: true }, meta.columns.find((c) => c.physical === "CUST_NO"), typeKind).map((x) => x.what), ["sensitive-meta", "type"]);
});

test("personal data through the bridge: every name of a term whose standard is personal data, with the standard's rule; a choice of none carries nothing", async () => {
  const { bridgeEntries, bridgeLink } = await import("../../../../src/page/application/semantic/index.js");
  const { metaIndex } = await import("../../../../src/page/domain/meta/index.js");
  const { matchColumn, sensitiveIndex } = await import("../../../../src/page/domain/privacy/index.js");
  const ix = metaIndex(meta.columns, meta.words), br = proposeBridge(terms, meta);
  const phone = br.find((b) => b.term.name === "휴대전화번호");
  assert.equal(bridgeLink(phone, {}, ix.physical).physical, "MBL_TEL_NO");
  assert.equal(bridgeLink(phone, { [String(phone.term.record ?? phone.term.name)]: "" }, ix.physical), null, "none chosen");
  const entries = bridgeEntries(br, {}, ix.physical);
  const m = matchColumn(sensitiveIndex(entries), "휴대폰 번호");
  assert.deepEqual([m.entry.encType, m.entry.rule, m.entry.from], ["전화번호", "BACK4", "bridge"]);
  assert.ok(!entries.some((e) => e.column === "고객번호"), "not personal data: nothing carried");
  /* the meta's standard columns are known names: CUST_NO is no near name of CUST_NM */
  const sens = sensitiveIndex(ix.sensitiveEntries(), { known: meta.columns.map((c) => c.physical) });
  assert.equal(matchColumn(sens, "CUST_NO"), null);
  assert.equal(matchColumn(sensitiveIndex(ix.sensitiveEntries()), "CUST_NO").how, "near", "without the meta's names, it would be");
});

test("a term marked 개인정보 makes its standard sensitive by its physical and logical names; a term answers to its standard's names, which the matching ignores", async () => {
  const { bridgeEntries } = await import("../../../../src/page/application/semantic/index.js");
  const { termNames } = await import("../../../../src/page/domain/glossary/index.js");
  const { metaIndex } = await import("../../../../src/page/domain/meta/index.js");
  const ix = metaIndex(meta.columns, meta.words);
  const marked = terms.map((t) => (t.name === "고객번호" ? { ...t, sensitive: true } : t));
  const entries = bridgeEntries(proposeBridge(marked, meta), {}, ix.physical);
  assert.deepEqual(entries.filter((e) => e.from === "term").map((e) => e.column).sort(), ["CUST_NO", "고객번호"].sort());
  const t = { ...terms.find((x) => x.name === "고객번호"), standard: ["CUST_NO", "고객번호"] };
  assert.ok(termNames(t).includes("CUST_NO"));
  /* the standard given to a term does not make its own link: the same links with it as without */
  const a = proposeBridge([t], meta)[0], b = proposeBridge([{ ...t, standard: [] }], meta)[0];
  assert.deepEqual(a.links.map((l) => [l.column.physical, l.score]), b.links.map((l) => [l.column.physical, l.score]));
});
