// SPDX-License-Identifier: Apache-2.0
// The help for putting a term in, on a small dictionary and folder made here: the group a new term goes in (by its
// words, its Korean name, its meaning and the tables it is a column of), its synonyms (an abbreviation of it, a column,
// a word near in meaning; never a proper name or one of its own words), and the columns no term names, the noise left
// out.

import assert from "node:assert/strict";
import { test } from "node:test";
import { abbreviationOf, columnIndex, fuseGroups, groupModel, groupSignals, isNoiseHeader, suggestGroups, suggestSynonyms, suggestUnknownColumns, withoutUnit } from "../../../../src/page/application/glossary/index.js";
import { Corpus } from "../../../../src/page/application/indexing/index.js";
import { termsOf } from "../../../../src/page/domain/text/index.js";

const term = (path, name, korean = "", synonyms = [], about = "") => ({ path, name, korean, synonyms, about, formula: "", type: "" });
const TERMS = [
  term(["Policy", "Contract"], "Policy Number", "증권번호", ["pol_no"], "A number that identifies an insurance policy."),
  term(["Policy", "Contract"], "Inception Date", "보험개시일", ["incpt_dt"], "The date an insurance policy starts."),
  term(["Policy", "Contract"], "Policy Status Code", "계약상태코드", ["pol_stat_cd"], "A code for the state of an insurance policy."),
  term(["Policy", "Premium"], "Gross Written Premium", "원수보험료", ["gwp"], "The premium written on insurance policies before reinsurance."),
  term(["Policy", "Premium"], "Earned Premium", "경과보험료", [], "The premium for the part of the cover already given."),
  term(["Claims", "Claim"], "Claim Number", "사고번호", ["clm_no"], "A number that identifies a claim."),
  term(["Claims", "Claim"], "Loss Date", "사고일자", ["loss_dt"], "The date the loss of a claim happened."),
  term(["Claims", "Reserve"], "Case Reserve", "개별추산액", [], "The amount a claims handler sets aside for a claim."),
  term(["Claims", "Reserve"], "Paid Amount", "지급보험금", ["paid_amt"], "The amount paid on a claim."),
];

/* a folder of policy documents and claim documents, a Dutch lawyer's letter, and tables with the terms as columns */
const text = (i) => [
  "The policy was written by the underwriter. The insurance policy premium was written and earned over the policy period. Policy inception and policy status follow each renewal of the policy.",
  "The claim was notified by the claimant. The claim handler set a case reserve for the claim and the loss was paid. Each claim has a claim number and a loss date.",
  "Joost Verhagen of Rijnhaven Advocaten wrote about the claim from Rotterdam. Joost Verhagen asked Rijnhaven Advocaten to look at the claim again. The SIU, our special investigations unit, looked at the claim for fraud.",
][i % 3];
const docs = [];
for (let i = 0; i < 30; i++) {
  const t = text(i);
  docs.push({ path: `d${i}.txt`, name: `d${i}.txt`, meta: {}, text: t, blocks: [{ type: "paragraph", text: t }], tables: [] });
}
const policyTable = { columns: ["POL_NO", "INCPT_DT", "BR_CD", "GWP"].map((name) => ({ name, type: "text" })), rows: [["P1", "2025-01-01", "IE", "10"]] };
const claimTable = { columns: ["CLM_NO", "LOSS_DT", "PAID_AMT", "Adjuster Region"].map((name) => ({ name, type: "text" })), rows: [["C1", "2025-02-01", "5", "North"]] };
const noiseTable = { columns: ["January", "February", "column_3", "2nd", "Name"].map((name) => ({ name, type: "text" })), rows: [["1", "2", "3", "4", "x"]] };
for (let i = 0; i < 6; i++) docs[i].tables.push(policyTable, claimTable, noiseTable);
const corpus = new Corpus();
for (const d of docs) corpus.add(d, termsOf(d.text));
corpus.setDictionary(TERMS.map((t, id) => ({ ...t, id })));
await corpus.build({ k: 0 });
const index = columnIndex(corpus.docs);
const schema = { tables: [{ table: "POLICY", columns: [{ name: "POL_NO", remarks: "Policy Number" }, { name: "BR_CD", remarks: "Branch Code" }, { name: "INCPT_DT", remarks: "Inception Date" }, { name: "POL_STAT_CD", remarks: "Policy Status Code" }] }] };
const meta = { columns: schema.tables[0].columns.map((c) => ({ physical: c.name, logical: c.remarks })) };

test("abbreviations: each part a word's first letter and some of its others, in order, or several words' initials", () => {
  assert.equal(abbreviationOf("BR_CD", "Branch Code"), true);
  assert.equal(abbreviationOf("BRCH_CD", "Branch Code"), true);
  assert.equal(abbreviationOf("POL_NO", "Policy Number"), true);
  assert.equal(abbreviationOf("GWP_AMT", "Gross Written Premium Amount"), true);
  assert.equal(abbreviationOf("branch_code", "Branch Code"), false, "the name written out again is no abbreviation");
  assert.equal(abbreviationOf("CLM_NO", "Branch Code"), false);
  assert.equal(abbreviationOf("BR", "Branch Code"), false, "every word is covered");
});

test("a new term's group: by its words, a claim term among the claims; a premium among the premiums", () => {
  const model = groupModel(TERMS, { corpus, schema, docs: corpus.docs });
  const claim = fuseGroups(model, groupSignals(model, { name: "Claim Handler" }));
  assert.equal(claim.subjects[0].key, "Claims\u0000Claim");
  assert.equal(claim.areas[0].key, "Claims");
  const premium = fuseGroups(model, groupSignals(model, { name: "Net Written Premium" }));
  assert.equal(premium.subjects[0].key, "Policy\u0000Premium");
});

test("by its Korean name alone, when its words say nothing", () => {
  const model = groupModel(TERMS, {});
  const s = groupSignals(model, { name: "Xyzzy", korean: "사고접수일자" });
  assert.equal(s.lexical.size, 0);
  assert.equal([...s.korean].sort((a, b) => b[1] - a[1])[0][0], "Claims\u0000Claim");
});

test("by its table: Branch Code is a column of the policy table, whose other columns are the policy's terms", () => {
  const model = groupModel(TERMS, { schema });
  const s = groupSignals(model, { name: "Branch Code" });
  assert.deepEqual([...s.tables.keys()], ["Policy\u0000Contract"]);
  /* and by the folder's tables, BR_CD read as its abbreviation */
  const folder = groupSignals(groupModel(TERMS, { docs: corpus.docs }), { name: "Branch Code" });
  assert.equal([...folder.tables].sort((a, b) => b[1] - a[1])[0][0], "Policy\u0000Contract");
});

test("the chips: the subjects, the first sure when sure enough; else the subject area alone first; else nothing", () => {
  const model = groupModel(TERMS, { corpus, schema, docs: corpus.docs });
  const draft = { name: "Claim Number Suffix", korean: "사고번호" };
  const sure = suggestGroups(model, draft, { subject: 0.3, area: 0.3, floor: 0.1, chips: 3 });
  assert.deepEqual(sure[0].path, ["Claims", "Claim"]);
  assert.equal(sure[0].level, "subject");
  assert.equal(sure[0].sure, true);
  assert.ok(sure[0].confidence > 0.3 && sure[0].confidence < 1);
  assert.ok(sure.slice(1).every((c) => c.confidence < sure[0].confidence && c.confidence >= 0.1));
  /* the subject not sure, its subject area sure: the subject area alone first, then its subjects */
  const area = suggestGroups(model, draft, { subject: 1.1, area: 0.01, floor: 0.1, chips: 3 });
  assert.deepEqual(area[0], { path: ["Claims", ""], level: "area", confidence: area[0].confidence, sure: true });
  assert.ok(area.slice(1).every((c) => c.path[0] === "Claims" && !c.sure));
  /* neither sure: the subjects, none sure, while the first reaches the floor */
  const unsure = suggestGroups(model, draft, { subject: 1.1, area: 1.1, floor: 0.01, chips: 3 });
  assert.ok(unsure.length && unsure.every((c) => !c.sure));
  assert.deepEqual(suggestGroups(model, draft, { subject: 1.1, area: 1.1, floor: 1.1, chips: 3 }), []);
  assert.deepEqual(suggestGroups(model, { name: "  " }), []);
});

test("synonyms: the IT meta's column for the name and its abbreviations first; never a proper name or the name's own words", () => {
  const got = suggestSynonyms({ name: "Branch Code" }, { corpus, index, meta, terms: TERMS }, 10);
  assert.equal(got[0].word, "BR_CD");
  assert.ok(got[0].why.includes("standard") && got[0].why.includes("abbreviation"));
  /* an acronym the folder writes, in capitals: no proper name */
  assert.ok(suggestSynonyms({ name: "Special Investigations Unit" }, { corpus, index, meta, terms: TERMS }, 10).some((x) => x.word === "siu"));
  const claim = suggestSynonyms({ name: "Claim" }, { corpus, index, meta, terms: TERMS }, 10).map((x) => x.word.toLowerCase());
  for (const proper of ["joost", "verhagen", "rijnhaven", "advocaten", "rotterdam"]) assert.ok(!claim.includes(proper), proper + " in " + claim.join(", "));
  assert.ok(!claim.includes("claim"));
  /* a term's names are not put forward for another */
  const named = suggestSynonyms({ name: "Policy Identifier" }, { corpus, index, meta, terms: TERMS }, 10).map((x) => x.word);
  assert.ok(!named.includes("POL_NO") && !named.includes("pol_no"), named.join(", "));
});

test("a column that is a term's name with a currency or unit after it is that term's", () => {
  assert.equal(withoutUnit("gross_written_premium_eur"), "gross_written_premium");
  assert.equal(withoutUnit("Premium (EUR)"), "Premium");
  assert.equal(withoutUnit("Paid €k"), "Paid");
  assert.equal(withoutUnit("commission_amt"), "commission_amt");
});

test("noise headers: months, weekdays, ordinals, numbers and unnamed columns", () => {
  for (const h of ["January", "Feb", "1월", "3분기", "Monday", "월요일", "2nd", "column_5", "Unnamed: 3", "Q1", "2024", "Mar-24", "FY2025"]) assert.equal(isNoiseHeader(h), true, h);
  for (const h of ["Branch Code", "Paid", "Marching Order", "Monthly Premium", "Name"]) assert.equal(isNoiseHeader(h), false, h);
});

test("the columns no term names: the noise left out, the IT meta's columns first", () => {
  const got = suggestUnknownColumns(TERMS, index, { corpus, meta }).map((u) => u.header);
  assert.equal(got[0], "BR_CD");
  for (const h of ["January", "February", "column_3", "2nd"]) assert.ok(!got.includes(h), h);
  assert.ok(!got.includes("POL_NO") && !got.includes("GWP"), "named by terms");
});
