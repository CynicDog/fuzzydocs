// SPDX-License-Identifier: Apache-2.0
// Sensitive values known by their form (#121): found in running text for the kinds the sensitive file lists, by the
// names companies give them; dates, amounts and account numbers left alone; a column's kind when most values have it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { formFor, formMasker, formOf } from "../../../../src/page/domain/privacy/index.js";

test("the kinds the file lists, by their names, found in text and masked by type; what has no form left alone", () => {
  assert.equal(formFor("주민등록번호").kind, "주민번호");
  assert.equal(formFor("e-mail").kind, "이메일");
  assert.equal(formFor("계좌번호"), null, "an account number has no form of its own");
  const m = formMasker(["주민등록번호", "EMAIL", "휴대폰번호", "계좌번호"]);
  assert.deepEqual(m.kinds, ["주민번호", "이메일", "전화번호"]);
  assert.equal(m.text("김민수(900101-1234567), kim@corp.com, 010-1234-5678; 계좌 110-123-456789, 2026-03-09, 1,200,000원"), "김민수(900101-•••••••), k••@corp.com, 010-1234-••••; 계좌 110-123-456789, 2026-03-09, 1,200,000원");
  /* a kind the file does not list is not looked for */
  assert.equal(formMasker(["이메일"]).text("900101-1234567"), "900101-1234567");
  /* not a date of birth: not a 주민번호 */
  assert.equal(formMasker(["주민번호"]).text("991399-1234567"), "991399-1234567");
});

test("a column's kind: three values at least, four in five of them", () => {
  assert.deepEqual(formOf(["kim@a.com", "lee@b.co.kr", "x@y.org", ""]), { kind: "이메일", share: 1, sample: "kim@a.com" });
  assert.equal(formOf(["800101-2345678", "990505-1234567", "010101-3456789", "n/a"]), null, "three in four");
  assert.equal(formOf(["a@b.com", "c@d.com"]), null, "two values");
  assert.equal(formOf(["1", "2", "3"]), null);
});
