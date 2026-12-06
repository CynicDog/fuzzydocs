// SPDX-License-Identifier: Apache-2.0
// The built-in insurance dictionary keeps the enterprise dictionary's rules (src/page/interface/terms/insurance.js), and
// one more: it extends the enterprise dictionary, so none of its names, Korean names or synonyms is also the
// enterprise dictionary's, and its formulas may name the terms of both. Each insurance concept the fictional insurer's
// registry names in a column's remarks is a term, named as the remark.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { formulaColumns, parseFormula } from "../../../../src/page/domain/formula/index.js";
import { dictionaryTerms, normalName } from "../../../../src/page/domain/glossary/index.js";
import { ENTERPRISE_SHAPE, enterpriseDictionary } from "../../../../src/page/interface/terms/enterprise.js";
import { INSURANCE_COUNT, INSURANCE_SHAPE, INSURANCE_TERMS, insuranceDictionary, insuranceReadme } from "../../../../src/page/interface/terms/insurance.js";

const terms = dictionaryTerms(insuranceDictionary("Insurance", 1));
const enterprise = dictionaryTerms(enterpriseDictionary("Enterprise", 1));
const namesOf = (t) => [t.name, t.korean, ...t.synonyms].map(normalName);

test("every term is made, under a subject area and a subject, in the enterprise dictionary's shape", () => {
  assert.equal(terms.length, INSURANCE_COUNT);
  assert.ok(terms.length >= 150 && terms.length <= 220, `${terms.length} terms`);
  assert.equal(INSURANCE_TERMS.length, 9, "nine subject areas");
  for (const t of terms) assert.equal(t.path.length, 2, t.name);
  assert.deepEqual(INSURANCE_SHAPE, ENTERPRISE_SHAPE);
});

test("a name, a Korean name or a synonym belongs to one term", () => {
  const owner = new Map();
  for (const t of terms) {
    assert.ok(t.korean, `${t.name} has no Korean name`);
    for (const n of new Set(namesOf(t))) {
      assert.ok(!owner.has(n), `"${n}" is both ${owner.get(n)}'s and ${t.name}'s`);
      owner.set(n, t.name);
    }
  }
});

test("it extends the enterprise dictionary: no name, Korean name or synonym is also the enterprise dictionary's", () => {
  const owner = new Map(enterprise.flatMap((t) => namesOf(t).map((n) => [n, t.name])));
  for (const t of terms) for (const n of namesOf(t)) assert.ok(!owner.has(n), `${t.name}: "${n}" is the enterprise dictionary's ${owner.get(n)}`);
});

test("each definition is one sentence that says what the term is, without the term", () => {
  for (const t of terms) {
    assert.match(t.about, /^[A-Z0-9].*\.$/, t.name);
    assert.equal(t.about.split(/\.\s/).length, 1, `${t.name}: one sentence`);
    assert.ok(!t.about.toLowerCase().includes(t.name.toLowerCase()), `${t.name} defined by itself`);
    assert.ok(t.about.split(/\s+/).length <= 45, `${t.name}: too long`);
  }
});

/* ISO 704:2000: examples, typical members and remarks go in a note (6.3.3, 6.5); an open-ended list is not a
   definition (6.4.2); nothing in parentheses hides a definition of another concept (6.3.3) */
test("a definition keeps to ISO 704: no examples, open lists or hidden definitions; those are notes", () => {
  for (const t of terms) {
    assert.doesNotMatch(t.about, /\b(such as|e\.g\.|etc\b|for example|for instance|including)\b/i, `${t.name}: "${t.about}"`);
    assert.doesNotMatch(t.about, /[()]/, `${t.name}: "${t.about}"`);
    assert.doesNotMatch(t.about, /, not (the|their|its|a|an) /, `${t.name}: a contrast belongs in the note`);
  }
  const quota = terms.find((t) => t.name === "Quota Share");
  assert.equal(quota.about, "Reinsurance under which the reinsurer takes the same fixed share of the premium and claims of every risk in a class.");
  assert.match(quota.extra.Note, /ceding commission/);
});

test("no term has a data type: a column's type is the IT meta's; a reference names the standards", () => {
  for (const t of terms) assert.equal(t.type, "", t.name);
  assert.match(terms.find((t) => t.name === "Annual Cohort").extra.Reference, /^IFRS 17 paragraph 22$/);
  assert.match(terms.find((t) => t.name === "Solvency Capital Requirement").extra.Reference, /Directive 2009\/138\/EC/);
});

test("each formula parses and names only terms of this dictionary or the enterprise dictionary", () => {
  const names = new Set([...terms, ...enterprise].flatMap((t) => [t.name, ...t.synonyms]).map(normalName));
  const metrics = terms.filter((t) => t.formula);
  assert.ok(metrics.length >= 20, `${metrics.length} formulas`);
  for (const t of metrics) {
    for (const n of formulaColumns(parseFormula(t.formula))) assert.ok(names.has(normalName(n)), `${t.name}: ${n}`);
  }
  assert.equal(terms.find((t) => t.name === "Loss Ratio").formula, "[Ultimate Loss] ÷ [Earned Premium] × 100");
  assert.equal(terms.find((t) => t.name === "Combined Ratio").formula, "[Loss Ratio] + [Expense Ratio]");
});

/*
 * The remarks the dictionary leaves out: housekeeping columns and record keys (sequences, surrogate identifiers,
 * timestamps, free text, data lineage), and business terms that are not insurance concepts, which are the enterprise
 * dictionary's to hold.
 */
const HOUSEKEEPING = [
  "Appointment Identifier", "Case Name", "Claimant Sequence", "Coverage Identifier", "Created Timestamp", "Driver Sequence",
  "Injury Description", "Injury Sequence", "Linked Entity Key", "Linked Entity Type", "Migration Timestamp", "Note Sequence",
  "Party Contact Identifier", "Payment Run Identifier", "Policy Identifier", "Policy Version Identifier",
  "Premium Transaction Identifier", "Reconciliation Status", "Recovery Identifier", "Reserve Movement Sequence", "Risk Sequence",
  "Source System",
];
const GENERAL = [
  "Absence Reason", "Absence Type", "Account Class", "Agreement Start Date", "Appointment Date", "Asset Class", "Bank Identifier Code",
  "Business Function", "Contact Channel", "Contact Type", "County", "Days to Resolve", "Duration", "End Date", "End-to-End Identifier",
  "Fee Amount", "Financial Statement Line", "Journal Identifier", "Mandate Reference", "Marketing Consent Indicator", "Party Identifier",
  "Party Type Code", "Pay Element", "Payee Name", "Received Date", "Report Date", "Security Identifier", "Start Date",
  "Transaction Date", "Transaction Type",
  /* a salutation (Mr, Ms), the enterprise dictionary's to define: no longer a synonym of Job Title */
  "Title",
  /* the value of an investment holding: no longer a synonym of Market Size */
  "Market Value",
  /* the lakehouse's customer and complaint attributes: general business terms */
  "Birth Year", "Customer Since Date", "Complaint Count", "Customer Tenure",
];

test("each insurance concept a column's remarks name in the insurer's registry is a term, named as the remark", () => {
  const url = new URL("../../../../fixtures/insurer/world/registry/schema.json", import.meta.url);
  const servers = new Set(["KMPAS01", "LARCH01", "KMCLM01", "KMFIN01", "KMHR01", "KMDW01"]);
  const remarks = new Set(JSON.parse(readFileSync(url, "utf8")).filter((t) => servers.has(t.server)).flatMap((t) => t.columns.map((c) => c.remarks).filter(Boolean)));
  const known = new Set(enterprise.flatMap((t) => [t.name, ...t.synonyms]).map(normalName));
  const left = new Set([...HOUSEKEEPING, ...GENERAL]);
  const named = new Set(terms.map((t) => t.name));
  const covered = [...remarks].filter((r) => !known.has(normalName(r)) && !left.has(r));
  assert.ok(covered.length >= 100, `${covered.length} remarks`);
  for (const r of covered) assert.ok(named.has(r), `"${r}" is neither a term nor left out`);
  for (const r of left) assert.ok(remarks.has(r), `"${r}" is left out but no column has it`);
  for (const r of ["Claim Number", "Case Reserve", "Incurred But Not Reported Reserve", "Rate on Line", "Template Row Code"]) assert.ok(named.has(r), r);
});

test("the README counts the dictionary's own terms and says it extends the enterprise dictionary", () => {
  const readme = insuranceReadme();
  assert.match(readme, new RegExp(`\\*\\*${INSURANCE_COUNT} terms\\*\\*`));
  assert.match(readme, /extends the enterprise dictionary/);
  for (const [area] of INSURANCE_TERMS) assert.ok(readme.includes(`| ${area} |`), area);
  assert.equal(insuranceDictionary("Insurance", 1).readme, readme);
});
