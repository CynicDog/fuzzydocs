// SPDX-License-Identifier: Apache-2.0
// A term drafted from a column name no term names: its readable name from the schema's logical names or its spelled
// out abbreviations, its other spellings in the folder as synonyms (none another term's), its Korean name word by
// word, and its place by the columns beside it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { abbreviationsOf, nameParts, readableName, suggestTerm } from "../../../../src/page/application/glossary/index.js";

const pairs = [["POL_STAT_CD", "Policy Status Code"], ["CLM_NO", "Claim Number"], ["POL_NO", "Policy Number"], ["CUST_NO", "Customer Number"], ["PREV_POL_ID", "Policy: the previous policy period of the same policy"]];
const terms = [
  { id: 1, name: "Customer Number", korean: "고객 번호", synonyms: ["cust_no"], path: ["Party", "Customer"] },
  { id: 2, name: "Contract", korean: "계약", synonyms: [], path: ["Agreements", "Contract"] },
  { id: 3, name: "Contract Status", korean: "계약 상태", synonyms: [], path: ["Agreements", "Contract"] },
  { id: 4, name: "Policy Holder", korean: "보험 계약자", synonyms: ["policyholder"], path: ["Agreements", "Policy"] },
];

test("a column name cut into its words, and abbreviations learned from physical and logical names", () => {
  assert.deepEqual(nameParts("POL_NO"), ["POL", "NO"]);
  assert.deepEqual(nameParts("policyNumber"), ["policy", "Number"]);
  const ab = abbreviationsOf(pairs);
  assert.equal(ab.get("pol"), "policy");
  assert.equal(ab.get("no"), "number");
  assert.equal(ab.get("clm"), "claim");
});

test("a readable name: the schema's logical name for a code, its parts spelled out, or the name as written", () => {
  const known = { logical: new Map([["polno", "Policy Number"]]), abbr: abbreviationsOf(pairs) };
  assert.equal(readableName("POL_NO", known).name, "Policy Number");
  assert.equal(readableName("pol_stat_cd", known).name, "Policy Status Code");
  assert.equal(readableName("CLM_NO", { logical: new Map(), abbr: known.abbr }).name, "Claim Number");
  assert.equal(readableName("Claims paid", known).name, "Claims paid");
  assert.equal(readableName("고객번호", known).name, "고객번호");
});

test("POL_NO drafted as Policy Number, its folder spellings its synonyms, its Korean name and place where known", () => {
  const headers = ["POL_NO", "policy_number", "Policy No", "pol_no", "cust_no", "CLM_NO"];
  const tables = [{ columns: [{ name: "POL_NO" }, { name: "POL_STAT_CD" }, { name: "Contract Status" }] }];
  const s = suggestTerm("POL_NO", { terms, pairs, headers, tables });
  assert.equal(s.name, "Policy Number");
  assert.deepEqual(s.synonyms, ["POL_NO", "policy_number", "Policy No"], "the dropped form first, then the folder's other spellings, each once");
  assert.equal(s.korean, "보험 번호", "each word's Korean from the terms whose names have as many words");
  assert.deepEqual(s.path, ["Agreements", "Policy"], "the group whose names share its words");
  const c = suggestTerm("CUST_ID", { terms, pairs: [...pairs, ["CUST_ID", "Customer Number"]], headers: ["CUST_ID", "cust_no"] });
  assert.equal(c.name, "Customer Number");
  assert.ok(!c.synonyms.includes("cust_no"), "a name of another term is not a synonym");
  assert.equal(suggestTerm("CUSTOMER_STATUS", { terms, pairs: [] }).korean, "고객 상태", "the Korean name put together word by word");
});

test("a logical name that explains itself gives the definition", () => {
  const s = suggestTerm("PREV_POL_ID", { terms, pairs });
  assert.equal(s.name, "Policy");
  assert.equal(s.about, "The previous policy period of the same policy");
});
