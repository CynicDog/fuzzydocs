// SPDX-License-Identifier: Apache-2.0
// The form signals of inferred mentions: initialisms, abbreviations and typos of a term's names, and what is not one
// (ar is no form of anything when it is "are"; border is no typo of order).

import assert from "node:assert/strict";
import { test } from "node:test";
import { abbreviationForm, CONTEXT_MIN, inferredConfidence, inferredFeatures, initialsOf, koreanTypo, placeContext, shortening, typoEdits } from "../../../../src/page/domain/inferred/index.js";

const kind = (form, name) => (abbreviationForm(form, name) || { kind: "" }).kind;

test("initials: of the name's words, stop words aside, or with them", () => {
  assert.equal(initialsOf("Accounts Receivable"), "ar");
  assert.equal(initialsOf("Incurred But Not Reported"), "ibnr");
  assert.equal(initialsOf("Contractual Service Margin"), "csm");
  assert.equal(initialsOf("Date of Birth"), "db");
  assert.equal(initialsOf("Date of Birth", true), "dob");
  assert.equal(initialsOf("Customer"), "", "one word has no initialism");
  assert.equal(initialsOf("고객번호"), "");
});

test("abbreviations: initialisms, prefixes, consonant skeletons, conventions, pieces apart or run together", () => {
  assert.equal(kind("AR", "Accounts Receivable"), "initialism");
  assert.equal(kind("IBNR", "Incurred But Not Reported"), "initialism");
  assert.equal(kind("rcvbl", "Receivable"), "truncation");
  assert.equal(kind("recv", "Receivable"), "truncation");
  assert.equal(kind("acct", "Account"), "truncation");
  assert.equal(kind("amt", "Amount"), "truncation");
  assert.equal(kind("cust_no", "Customer Number"), "abbreviation");
  assert.equal(kind("CUSTNO", "Customer Number"), "abbreviation");
  assert.equal(kind("ord_dt", "Order Date"), "abbreviation");
  assert.equal(kind("GWP_AMT", "Gross Written Premium Amount"), "abbreviation");
  assert.equal(kind("BR_CD", "Branch Code"), "", "two letters of a word, not its first and last consonant");
});

test("not abbreviations: the words they spell, queries' aliases and keywords, the name itself", () => {
  for (const [form, name] of [
    ["are", "Accounts Receivable"], ["arc", "Accounts Receivable"], ["art", "Arrangement"], ["cut", "Customer"], ["custom", "Customer"],
    ["court", "Counterparty"], ["traders", "Trade Receivables"], ["holiday", "Holiday Days"], ["co_nm", "Competitor Name"],
    ["c.clsd_dt", "Closed Date"], ["int", "Identifier"], ["set", "Settlement"], ["order_date", "Order Date"], ["order", "Order"],
  ]) assert.equal(abbreviationForm(form, name), null, `${form} for ${name}`);
  assert.equal(shortening("act", "acknowledgement"), "", "a skeleton keeps half the word's consonants");
  assert.equal(shortening("dept", "department"), "skeleton");
  assert.equal(shortening("no", "number"), "convention");
});

test("typos: one edit, two from nine letters, the first letter and not only the last two, never an inflection", () => {
  assert.equal(typoEdits("ordre", "order"), 1);
  assert.equal(typoEdits("recievable", "receivable"), 1, "two letters swapped are one edit");
  assert.equal(typoEdits("recievabel", "receivable"), 2);
  assert.equal(typoEdits("border", "order"), -1, "border is no typo of order");
  assert.equal(typoEdits("orders", "order"), -1);
  assert.equal(typoEdits("ordered", "order"), -1);
  assert.equal(typoEdits("complain", "complaint"), -1, "the last letters changed make another form of the word");
  assert.equal(typoEdits("ordre", "order"), 1, "but the last two swapped are a slip");
  assert.equal(typoEdits("treats", "treaty"), -1);
  assert.equal(typoEdits("teceivable", "receivable"), -1, "another first letter");
  assert.equal(typoEdits("ordr", "order"), -1, "under five letters");
});

test("Korean typos: three syllables or more, as many, the last kept, a letter apart (ㅐ/ㅔ half)", () => {
  assert.equal(koreanTypo("메출액", "매출액"), 0.5);
  assert.equal(koreanTypo("보헙료", "보험료"), 1);
  assert.equal(koreanTypo("사고월", "사고일"), -1, "the last syllable is the compound's class");
  assert.equal(koreanTypo("주민", "주문"), -1, "two syllables a letter apart are other words");
  assert.equal(koreanTypo("보험료율", "보험료"), -1);
});

test("the decision: a place's context from its signals, a confidence rising with each", () => {
  assert.equal(placeContext({}), 0);
  assert.ok(placeContext({ near: 1 }) >= CONTEXT_MIN);
  assert.ok(placeContext({ meaning: 0.1 }) < CONTEXT_MIN, "a passage far in meaning, alone, is no context");
  const base = { meaning: 0.3, near: 0, subject: 0, column: 0 };
  const low = inferredConfidence(inferredFeatures("initialism", base, 1, "ar"));
  const near = inferredConfidence(inferredFeatures("initialism", { ...base, near: 1 }, 1, "ar"));
  const long = inferredConfidence(inferredFeatures("initialism", { ...base, near: 1 }, 1, "ibnr"));
  assert.ok(low < near && near < long, "the term's name near, and a form of more than two letters, each count");
});
