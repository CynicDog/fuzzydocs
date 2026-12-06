// SPDX-License-Identifier: Apache-2.0
// The built-in enterprise dictionary keeps its own rules (src/page/interface/terms/enterprise.js): each name, Korean name
// and synonym belongs to one term; each definition is one descriptive sentence that does not use its own term
// (ISO/IEC 11179-4); each formula parses and names only the dictionary's terms; none has a data type (the IT meta's).

import assert from "node:assert/strict";
import { test } from "node:test";
import { formulaColumns, parseFormula } from "../../../../src/page/domain/formula/index.js";
import { dictionaryTerms, normalName } from "../../../../src/page/domain/glossary/index.js";
import { ENTERPRISE_COUNT, ENTERPRISE_TERMS, enterpriseDictionary } from "../../../../src/page/interface/terms/enterprise.js";

const terms = dictionaryTerms(enterpriseDictionary("Enterprise", 1));

test("every term is made, under a subject area and a subject", () => {
  assert.equal(terms.length, ENTERPRISE_COUNT);
  assert.ok(terms.length >= 250, `${terms.length} terms`);
  assert.equal(ENTERPRISE_TERMS.length, 11, "eleven subject areas");
  for (const t of terms) assert.equal(t.path.length, 2, t.name);
});

test("a name, a Korean name or a synonym belongs to one term", () => {
  const owner = new Map();
  for (const t of terms) {
    for (const n of new Set([t.name, t.korean, ...t.synonyms].map(normalName))) {
      assert.ok(!owner.has(n), `"${n}" is both ${owner.get(n)}'s and ${t.name}'s`);
      owner.set(n, t.name);
    }
  }
});

test("each definition is one sentence that says what the term is, without the term", () => {
  for (const t of terms) {
    assert.match(t.about, /^[A-Z0-9].*\.$/, t.name);
    assert.ok(!t.about.toLowerCase().includes(t.name.toLowerCase()), `${t.name} defined by itself`);
    assert.ok(t.about.split(/\s+/).length <= 45, `${t.name}: too long`);
  }
});

test("no term has a data type: a column's type is the IT meta's; a reference names the standards", () => {
  for (const t of terms) assert.equal(t.type, "", t.name);
  assert.equal(terms.find((t) => t.name === "Currency Code").extra.Reference, "ISO 4217");
});

test("each formula parses and names only terms of the dictionary", () => {
  const names = new Set(terms.flatMap((t) => [t.name, ...t.synonyms]).map(normalName));
  const metrics = terms.filter((t) => t.formula);
  assert.ok(metrics.length >= 40, `${metrics.length} formulas`);
  for (const t of metrics) {
    for (const n of formulaColumns(parseFormula(t.formula))) assert.ok(names.has(normalName(n)), `${t.name}: ${n}`);
  }
});

/* ISO 704:2000: examples, typical members and remarks go in a note (6.3.3, 6.5); an open-ended list is not a
   definition (6.4.2); nothing in parentheses hides a definition of another concept (6.3.3) */
test("a definition keeps to ISO 704: no examples, open lists or hidden definitions; those are notes", () => {
  for (const t of terms) {
    assert.doesNotMatch(t.about, /\b(such as|e\.g\.|etc\b|for example|for instance|including)\b/i, `${t.name}: "${t.about}"`);
    assert.doesNotMatch(t.about, /[()]/, `${t.name}: "${t.about}"`);
    assert.doesNotMatch(t.about, /, not (the|their|its) /, `${t.name}: a contrast belongs in the note`);
  }
  const currency = terms.find((t) => t.name === "Currency Code");
  assert.equal(currency.about, "A three-letter code, from ISO 4217, for a currency.");
  assert.equal(currency.extra.Note, "USD, EUR and KRW are currency codes.");
});

