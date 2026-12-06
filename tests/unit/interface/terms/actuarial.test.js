// SPDX-License-Identifier: Apache-2.0
// The built-in finance and actuarial dictionary keeps the enterprise and insurance dictionaries' rules
// (src/page/interface/terms/actuarial.js), and one more: it extends both, so none of its names, Korean names or
// synonyms is also theirs, and its formulas may name the terms of all three. The finance columns of the fictional
// insurer's registry that neither of the other two holds take its terms.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { formulaColumns, parseFormula } from "../../../../src/page/domain/formula/index.js";
import { dictionaryTerms, normalName } from "../../../../src/page/domain/glossary/index.js";
import { ACTUARIAL_COUNT, ACTUARIAL_SHAPE, ACTUARIAL_TERMS, actuarialDictionary, actuarialReadme } from "../../../../src/page/interface/terms/actuarial.js";
import { ENTERPRISE_SHAPE, enterpriseDictionary } from "../../../../src/page/interface/terms/enterprise.js";
import { insuranceDictionary } from "../../../../src/page/interface/terms/insurance.js";

const terms = dictionaryTerms(actuarialDictionary("Finance and Actuarial", 1));
const enterprise = dictionaryTerms(enterpriseDictionary("Enterprise", 1));
const insurance = dictionaryTerms(insuranceDictionary("Insurance", 1));
const namesOf = (t) => [t.name, t.korean, ...t.synonyms].map(normalName);
const term = (name) => terms.find((t) => t.name === name);

test("every term is made, under a subject area and a subject, in the enterprise dictionary's shape", () => {
  assert.equal(terms.length, ACTUARIAL_COUNT);
  assert.ok(terms.length >= 150 && terms.length <= 220, `${terms.length} terms`);
  assert.deepEqual(ACTUARIAL_TERMS.map(([area]) => area), ["Financial reporting", "Regulatory capital", "Actuarial", "Treasury and investments"]);
  for (const t of terms) assert.equal(t.path.length, 2, t.name);
  assert.deepEqual(ACTUARIAL_SHAPE, ENTERPRISE_SHAPE);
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

test("it extends the enterprise and insurance dictionaries: no name, Korean name or synonym is also theirs", () => {
  const owner = new Map([...enterprise.map((t) => ["enterprise", t]), ...insurance.map((t) => ["insurance", t])].flatMap(([d, t]) => namesOf(t).map((n) => [n, `the ${d} dictionary's ${t.name}`])));
  for (const t of terms) for (const n of namesOf(t)) assert.ok(!owner.has(n), `${t.name}: "${n}" is ${owner.get(n)}`);
  /* the concepts the other two hold are not repeated */
  for (const name of ["Chain Ladder", "Incurred But Not Reported Reserve", "Risk Adjustment", "Solvency Capital Requirement", "Currency Code", "Discount Rate"]) assert.equal(term(name), undefined, name);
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
  const csm = term("Contractual Service Margin");
  assert.equal(csm.about, "The component of the carrying amount of a group of insurance contracts that represents the profit the entity has not yet recognised because it relates to insurance contract services still to be provided.");
  assert.equal(csm.korean, "보험계약마진");
  /* a value in force is a note, with the date it changes */
  assert.match(term("Cost-of-Capital Rate").extra.Note, /6%.*4\.75%/);
  /* a deprecated name is an admitted synonym whose note says so */
  assert.ok(term("General Measurement Model").synonyms.includes("building block approach"));
  assert.match(term("General Measurement Model").extra.Note, /deprecated/);
});

test("no term has a data type; a reference names the paragraph or article", () => {
  for (const t of terms) assert.equal(t.type, "", t.name);
  assert.equal(term("12-month Expected Credit Loss").extra.Reference, "IFRS 9 Appendix A; paragraph 5.5.5");
  assert.match(term("Volatility Adjustment").extra.Reference, /^Directive 2009\/138\/EC Article 77d/);
  assert.match(term("Coverage Units").extra.Reference, /B119/);
  assert.match(term("Liquidity Coverage Ratio").extra.Reference, /LCR20/);
  assert.match(term("Cape Cod Method").extra.Reference, /Friedland \(2010\) chapter 10/);
  const cited = terms.filter((t) => t.extra.Reference).length;
  assert.ok(cited >= terms.length * 0.9, `${cited} of ${terms.length} terms cite a source`);
});

test("each formula parses and names only terms of the three dictionaries", () => {
  const names = new Set([...terms, ...enterprise, ...insurance].flatMap((t) => [t.name, ...t.synonyms]).map(normalName));
  const metrics = terms.filter((t) => t.formula);
  assert.ok(metrics.length >= 15, `${metrics.length} formulas`);
  for (const t of metrics) {
    for (const n of formulaColumns(parseFormula(t.formula))) assert.ok(names.has(normalName(n)), `${t.name}: ${n}`);
  }
  assert.equal(term("Gross Carrying Amount").formula, "[Amortised Cost] + [Loss Allowance]");
  assert.equal(term("Percent Unreported").formula, "100 - 100 ÷ [Cumulative Development Factor]");
  assert.equal(term("Indicated Rate Change").formula, "([Projected Loss Ratio] + [Fixed Expense Ratio]) ÷ (100 - [Variable Expense Ratio] - [Profit Provision]) × 100 - 100");
  assert.equal(term("Liquidity Coverage Ratio").formula, "[High-quality Liquid Assets] ÷ [Total Net Cash Outflows] × 100");
  /* formulas reach into the other two: pure premium over the insurance dictionary's ultimate loss and earned exposure */
  assert.equal(term("Pure Premium").formula, "[Ultimate Loss] ÷ [Earned Exposure]");
});

test("the finance columns of the insurer's registry that the other two leave take its terms", () => {
  const url = new URL("../../../../fixtures/insurer/world/registry/schema.json", import.meta.url);
  const tables = JSON.parse(readFileSync(url, "utf8"));
  const named = new Map(terms.flatMap((t) => namesOf(t).map((n) => [n, t.name])));
  const column = (table, name) => tables.find((t) => t.server === "KMFIN01" && t.table === table).columns.find((c) => c.name === name);
  for (const [table, name, want] of [["holding", "asset_class", "Asset Class"], ["holding", "isin", "Security Identifier"], ["holding", "market_value_eur", "Market Value"], ["holding", "modified_duration", "Modified Duration"], ["account", "account_class", "Account Class"], ["account", "ifrs_line", "Financial Statement Line"]]) {
    const c = column(table, name);
    assert.equal(named.get(normalName(c.remarks)) || named.get(normalName(c.name)), want, `${table}.${name}`);
  }
});

test("the README counts the dictionary's own terms and says it extends the other two", () => {
  const readme = actuarialReadme();
  assert.match(readme, new RegExp(`\\*\\*${ACTUARIAL_COUNT} terms\\*\\*`));
  assert.match(readme, /extends the enterprise and insurance dictionaries/);
  for (const [area] of ACTUARIAL_TERMS) assert.ok(readme.includes(`| ${area} |`), area);
  assert.equal(actuarialDictionary("Finance and Actuarial", 1).readme, readme);
});
