// SPDX-License-Identifier: Apache-2.0
// The built-in dictionary, the Enterprise Business Dictionary, keeps its rules (src/page/interface/terms/enterprise.js
// and its areas under enterprise/): one taxonomy of subject areas and subjects, each subject of three terms or more;
// each name, Korean name and synonym belongs to one term, and no synonym names another term's concept; each definition
// is one descriptive sentence that does not use its own term (ISO/IEC 11179-4, ISO 704); each formula parses and names
// only the dictionary's terms; none has a data type (the IT meta's); and every column description of the fictional
// insurer's registry is a term's name or synonym, or a housekeeping or general column the dictionary leaves out.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { formulaColumns, parseFormula } from "../../../../src/page/domain/formula/index.js";
import { dictionaryTerms, normalName } from "../../../../src/page/domain/glossary/index.js";
import { ENTERPRISE_COUNT, ENTERPRISE_PARTS, ENTERPRISE_SHAPE, ENTERPRISE_TERMS, enterpriseDictionary, enterpriseReadme } from "../../../../src/page/interface/terms/enterprise.js";

const terms = dictionaryTerms(enterpriseDictionary("Enterprise", 1));
const namesOf = (t) => [t.name, t.korean, ...t.synonyms].map(normalName);
const term = (name) => terms.find((t) => t.name === name);
const owner = new Map(terms.flatMap((t) => namesOf(t).map((n) => [n, t.name])));

test("every term is made, under a subject area and a subject, in three parts", () => {
  assert.equal(terms.length, ENTERPRISE_COUNT);
  assert.ok(terms.length >= 650, `${terms.length} terms`);
  for (const t of terms) assert.equal(t.path.length, 2, t.name);
  assert.deepEqual(ENTERPRISE_PARTS.map(([p]) => p), ["Business", "Finance and risk", "Insurance"]);
  assert.deepEqual(ENTERPRISE_TERMS.map(([area]) => area), [
    "Party", "Product and service", "Sales and marketing", "Agreements and orders", "Logistics and inventory", "Work and projects", "Billing and payment", "Human resources", "Strategy and performance", "Reference",
    "Finance and accounting", "Treasury and investments", "Risk and capital",
    "Policy and cover", "Underwriting", "Claims", "Distribution and conduct", "Reinsurance", "Catastrophe", "Actuarial",
  ]);
  assert.deepEqual(enterpriseDictionary("E", 1).levels, ENTERPRISE_SHAPE.levels);
});

test("one taxonomy: each subject once, of three terms or more; each term in one subject", () => {
  const subjects = ENTERPRISE_TERMS.flatMap(([, ss]) => ss.map(([s]) => s));
  assert.equal(new Set(subjects).size, subjects.length, "a subject's name is used once");
  for (const [area, ss] of ENTERPRISE_TERMS) for (const [s, ts] of ss) assert.ok(ts.length >= 3, `${area} › ${s}: ${ts.length} terms`);
  /* the domains that were three dictionaries' are one area each */
  const areaOf = (name) => term(name).path[0];
  for (const name of ["Journal Entry", "Expected Credit Loss", "Contractual Service Margin", "Liability for Remaining Coverage", "Fair Value"]) assert.equal(areaOf(name), "Finance and accounting", name);
  for (const name of ["Solvency Capital Requirement", "Basic Own Funds", "K-ICS Ratio", "CET1 Ratio", "Value at Risk", "Risk Appetite", "Risk"]) assert.equal(areaOf(name), "Risk and capital", name);
  for (const name of ["Chain Ladder", "Cape Cod Method", "Incurred But Not Reported Reserve", "Pure IBNR", "Pure Premium"]) assert.equal(areaOf(name), "Actuarial", name);
  for (const name of ["Quota Share", "Burning Cost", "Ceding Commission"]) assert.equal(areaOf(name), "Reinsurance", name);
  for (const name of ["Probable Maximum Loss", "Event Loss Table", "Catastrophe Event"]) assert.equal(areaOf(name), "Catastrophe", name);
});

test("a name, a Korean name or a synonym belongs to one term", () => {
  const seen = new Map();
  for (const t of terms) {
    assert.ok(t.korean, `${t.name} has no Korean name`);
    for (const n of new Set(namesOf(t))) {
      assert.ok(!seen.has(n), `"${n}" is both ${seen.get(n)}'s and ${t.name}'s`);
      seen.set(n, t.name);
    }
  }
});

/* a word that names one concept in one part of the business and another elsewhere is the synonym of the one an
   insurer's and a finance team's documents mean by it, or of none */
test("no synonym names another term's concept", () => {
  const SENSE = {
    retention: "Net Retention", severity: "Claim Severity", "discount rate": "Valuation Discount Rate", "line of business": "Line of Business Code",
    lob: "Line of Business Code", share: "Reinsurer Share", pv: "Present Value", "carrying amount": "Carrying Amount",
    outstanding: undefined, estimate: undefined, "to date": undefined, cat: undefined, model: undefined, "required capital": undefined, turnover: undefined,
    "tier 1": undefined, team: undefined, life: undefined, benefits: undefined, band: undefined, contribution: undefined, probability: undefined,
    credit: undefined, line: undefined, discount: undefined, category: undefined, stage: undefined, seq: undefined, "registration number": undefined, "acquisition costs": undefined, acquisitions: undefined,
  };
  for (const [word, want] of Object.entries(SENSE)) assert.equal(owner.get(normalName(word)), want, word);
  assert.equal(term("Discount Rate"), undefined, "the price discount is Price Discount Rate");
  assert.match(term("Customer Retention Rate").extra.Note, /Net Retention/);
});

test("each Korean name is written in one style: a compound noun joined, a phrase spaced", () => {
  const phrase = (k) => /(^| )(및|의)( |$)|[의이] |(된|는|있는|적인) /.test(k);
  for (const t of terms) {
    if (!phrase(t.korean)) assert.doesNotMatch(t.korean, /[가-힣] [가-힣]/, `${t.name}: ${t.korean}`);
    assert.doesNotMatch(t.korean, /\([A-Za-z]+\)/, `${t.name}: ${t.korean}`);
  }
  assert.equal(term("Customer Identifier").korean, "고객번호");
  assert.equal(term("Policy Status Code").korean, "계약상태코드");
  assert.equal(term("Credit-impaired Financial Asset").korean, "신용이 손상된 금융자산");
  assert.equal(term("K-ICS Ratio").korean, "K-ICS 비율");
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
  assert.equal(term("Currency Code").about, "A three-letter code, from ISO 4217, for a currency.");
  assert.equal(term("Currency Code").extra.Note, "USD, EUR and KRW are currency codes.");
  assert.equal(term("Quota Share").about, "Reinsurance under which the reinsurer takes the same fixed share of the premium and claims of every risk in a class.");
  assert.match(term("Quota Share").extra.Note, /ceding commission/);
  const csm = term("Contractual Service Margin");
  assert.equal(csm.about, "The component of the carrying amount of a group of insurance contracts that represents the profit the entity has not yet recognised because it relates to insurance contract services still to be provided.");
  assert.equal(csm.korean, "보험계약마진");
  /* a value in force is a note, with the date it changes */
  assert.match(term("Cost-of-Capital Rate").extra.Note, /6%.*4\.75%/);
  /* a deprecated name is an admitted synonym whose note says so */
  assert.ok(term("General Measurement Model").synonyms.includes("building block approach"));
  assert.match(term("General Measurement Model").extra.Note, /deprecated/);
  /* a note names no dictionary: there is one */
  for (const t of terms) assert.doesNotMatch(t.extra.Note || "", /dictionary/i, t.name);
});

test("no term has a data type: a column's type is the IT meta's; a reference names the standards", () => {
  for (const t of terms) assert.equal(t.type, "", t.name);
  assert.equal(term("Currency Code").extra.Reference, "ISO 4217");
  assert.match(term("Annual Cohort").extra.Reference, /^IFRS 17 paragraph 22$/);
  assert.match(term("Solvency Capital Requirement").extra.Reference, /Directive 2009\/138\/EC/);
  assert.equal(term("12-month Expected Credit Loss").extra.Reference, "IFRS 9 Appendix A; paragraph 5.5.5");
  assert.match(term("Volatility Adjustment").extra.Reference, /^Directive 2009\/138\/EC Article 77d/);
  assert.match(term("Coverage Units").extra.Reference, /B119/);
  assert.match(term("Liquidity Coverage Ratio").extra.Reference, /LCR20/);
  assert.match(term("Cape Cod Method").extra.Reference, /Friedland \(2010\) chapter 10/);
});

test("each formula parses and names only terms of the dictionary", () => {
  const names = new Set(terms.flatMap((t) => [t.name, ...t.synonyms]).map(normalName));
  const metrics = terms.filter((t) => t.formula);
  assert.ok(metrics.length >= 90, `${metrics.length} formulas`);
  for (const t of metrics) {
    for (const n of formulaColumns(parseFormula(t.formula))) assert.ok(names.has(normalName(n)), `${t.name}: ${n}`);
  }
  assert.equal(term("Loss Ratio").formula, "[Ultimate Loss] ÷ [Earned Premium] × 100");
  assert.equal(term("Combined Ratio").formula, "[Loss Ratio] + [Expense Ratio]");
  assert.equal(term("Gross Carrying Amount").formula, "[Amortised Cost] + [Loss Allowance]");
  assert.equal(term("Percent Unreported").formula, "100 - 100 ÷ [Cumulative Development Factor]");
  assert.equal(term("Indicated Rate Change").formula, "([Projected Loss Ratio] + [Fixed Expense Ratio]) ÷ (100 - [Variable Expense Ratio] - [Profit Provision]) × 100 - 100");
  assert.equal(term("Liquidity Coverage Ratio").formula, "[High-quality Liquid Assets] ÷ [Total Net Cash Outflows] × 100");
  assert.equal(term("Pure Premium").formula, "[Ultimate Loss] ÷ [Earned Exposure]");
  assert.equal(term("Price Discount Rate").formula, "[Discount Amount] ÷ ([Unit Price] × [Order Quantity]) × 100");
});

/*
 * The column descriptions the dictionary leaves out: housekeeping columns and record keys (sequences, surrogate
 * identifiers, timestamps, free text, data lineage), and general business columns a company adds as its own terms.
 */
const HOUSEKEEPING = [
  "Appointment Identifier", "Case Name", "Claimant Sequence", "Coverage Identifier", "Created Timestamp", "Driver Sequence",
  "Injury Description", "Injury Sequence", "Linked Entity Key", "Linked Entity Type", "Migration Timestamp", "Note Sequence",
  "Party Contact Identifier", "Payment Run Identifier", "Policy Identifier", "Policy Version Identifier",
  "Premium Transaction Identifier", "Reconciliation Status", "Recovery Identifier", "Reserve Movement Sequence", "Risk Sequence",
  "Source System",
];
const GENERAL = [
  "Absence Reason", "Absence Type", "Agreement Start Date", "Appointment Date", "Bank Identifier Code",
  "Business Function", "Contact Channel", "Contact Type", "County", "Days to Resolve", "Duration", "End Date", "End-to-End Identifier",
  "Fee Amount", "Journal Identifier", "Mandate Reference", "Marketing Consent Indicator", "Party Identifier",
  "Party Type Code", "Pay Element", "Payee Name", "Received Date", "Report Date", "Start Date",
  "Transaction Date", "Transaction Type",
  /* a salutation (Mr, Ms), a company's to define: no synonym of Job Title */
  "Title",
  /* the lakehouse's customer and complaint attributes */
  "Birth Year", "Customer Since Date", "Complaint Count", "Customer Tenure",
];

test("each column description of the insurer's registry is a term's name or synonym, or left out", () => {
  const url = new URL("../../../../fixtures/insurer/world/registry/schema.json", import.meta.url);
  const servers = new Set(["KMPAS01", "LARCH01", "KMCLM01", "KMFIN01", "KMHR01", "KMDW01"]);
  const remarks = new Set(JSON.parse(readFileSync(url, "utf8")).filter((t) => servers.has(t.server)).flatMap((t) => t.columns.map((c) => c.remarks).filter(Boolean)));
  const left = new Set([...HOUSEKEEPING, ...GENERAL]);
  const covered = [...remarks].filter((r) => !left.has(r));
  assert.ok(covered.length >= 150, `${covered.length} remarks`);
  for (const r of covered) assert.ok(owner.has(normalName(r)), `"${r}" is neither a term nor left out`);
  for (const r of left) {
    assert.ok(remarks.has(r), `"${r}" is left out but no column has it`);
    assert.ok(!owner.has(normalName(r)), `"${r}" is left out but is ${owner.get(normalName(r))}`);
  }
  const named = new Set(terms.map((t) => t.name));
  for (const r of ["Claim Number", "Case Reserve", "Incurred But Not Reported Reserve", "Rate on Line", "Template Row Code", "Account Class", "Financial Statement Line", "Market Value"]) assert.ok(named.has(r), r);
  /* the registry's discount rate is the valuation rate of IFRS 17, not a price discount */
  assert.equal(owner.get(normalName("Discount Rate")), "Valuation Discount Rate");
});

test("the finance columns of the insurer's registry take their terms", () => {
  const url = new URL("../../../../fixtures/insurer/world/registry/schema.json", import.meta.url);
  const tables = JSON.parse(readFileSync(url, "utf8"));
  const column = (table, name) => tables.find((t) => t.server === "KMFIN01" && t.table === table).columns.find((c) => c.name === name);
  for (const [table, name, want] of [["holding", "asset_class", "Asset Class"], ["holding", "isin", "Security Identifier"], ["holding", "market_value_eur", "Market Value"], ["holding", "modified_duration", "Modified Duration"], ["account", "account_class", "Account Class"], ["account", "ifrs_line", "Financial Statement Line"], ["treaty_share", "share", "Reinsurer Share"]]) {
    const c = column(table, name);
    assert.equal(owner.get(normalName(c.remarks)) || owner.get(normalName(c.name)), want, `${table}.${name}`);
  }
});

test("the README counts the dictionary's own terms and draws its tree", () => {
  const readme = enterpriseReadme();
  assert.match(readme, new RegExp(`\\*\\*${ENTERPRISE_COUNT} terms\\*\\* in \\*\\*${ENTERPRISE_TERMS.length} subject areas\\*\\*`));
  for (const [part] of ENTERPRISE_PARTS) assert.match(readme, new RegExp(`^### ${part}: \\d+ terms in \\d+ subject areas$`, "m"), part);
  for (const [area, ss] of ENTERPRISE_TERMS) {
    assert.ok(readme.includes(`| ${area} |`), area);
    for (const [s, ts] of ss) assert.ok(readme.includes(`${s} (${ts.length})`), `${area} › ${s}`);
  }
  /* the sources of every domain */
  for (const source of ["UN/CEFACT", "Regulation (EU) 2023/1803", "Directive 2009/138/EC", "보험업감독규정", "Basel Framework", "Directive (EU) 2016/97", "Friedland", "Werner and Modlin", "Bühlmann"]) assert.ok(readme.includes(source), source);
  assert.equal(enterpriseDictionary("Enterprise", 1).readme, readme);
});
