// SPDX-License-Identifier: Apache-2.0
// Masking by what a value is (#53): a value's first character and length kept; every occurrence in a text masked,
// case aside, the longest first; a one-character value masked only in its own column.
import assert from "node:assert/strict";
import { test } from "node:test";
import { masker, maskValue } from "../../../../src/page/domain/privacy/index.js";

test("a value masked: its first character and its length kept, separators kept", () => {
  assert.equal(maskValue("김민수"), "김••");
  assert.equal(maskValue("010-1234-5678"), "0••-••••-••••");
  assert.equal(maskValue("Kim Min-su"), "K•• •••-••");
  assert.equal(maskValue(""), "");
});

test("every occurrence masked, case aside, the longest value first; one-letter values left to their column", () => {
  const m = masker(["김민수", "Kim", "Kim Minsu", "M", " 박영희 "]);
  assert.equal(m.text("담당: 김민수님, 박영희"), "담당: 김••님, 박••");
  assert.equal(m.text("KIM MINSU and kim"), "K•• ••••• and k••");
  assert.equal(m.text("M and m stay"), "M and m stay");
  assert.equal(m.text("2026년 예산"), "2026년 예산");
  assert.ok(m.has("박영희") && m.has("m") && !m.has("예산"));
  assert.equal(masker([]).text("김민수"), "김민수");
});
