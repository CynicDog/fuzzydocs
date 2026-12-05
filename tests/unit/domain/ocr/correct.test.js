// SPDX-License-Identifier: Apache-2.0
// OCR's misreads corrected toward known words (#58), on misreads the page's own OCR made of drawn sentences
// (tests/eval/ocr.mjs): the swaps OCR makes cost less; the dictionary first; a tie, a short word, a word the index
// cuts in two, left as read; a misread particle put as the particle.
import assert from "node:assert/strict";
import { test } from "node:test";
import { correctText, nearestKnown, ocrDistance } from "../../../../src/page/domain/ocr/index.js";

const known = (dictionary, folder) => ({ dictionary: new Set(dictionary), folder: new Map(Object.entries(folder)) });

test("OCR's swaps cost less than an edit: l for I, 1 and |; rn for m; li for h; jamo drawn alike", () => {
  assert.ok(ocrDistance("scheduie", "schedule") < 0.5);
  assert.ok(ocrDistance("re|ease", "release") < 0.5);
  assert.ok(ocrDistance("rnarket", "market") < 0.5);
  assert.ok(ocrDistance("dehvery", "delivery") < 0.5);
  assert.ok(ocrDistance("0utage", "outage") < 0.5);
  assert.equal(ocrDistance("맏족도", "만족도"), 0.5);
  assert.equal(ocrDistance("얘산", "예산"), 0.5);
  assert.equal(ocrDistance("cat", "car"), 1);
});

test("the dictionary first; then the folder's words, the much more frequent at a tie; else none", () => {
  const k = known(["delivery"], { delivery: 1, deliver: 40, budget: 30, budgel: 30 });
  assert.deepEqual(nearestKnown("dehvery", k), { to: "delivery", distance: 0.3, from: "dictionary" });
  /* bxdget is one edit from budget and from bodget, as frequent: a tie, left as read; far more frequent, it wins */
  assert.equal(nearestKnown("bxdget", known([], { budget: 30, bodget: 30 })), null);
  assert.equal(nearestKnown("bxdget", known([], { budget: 300, bodget: 3 })).to, "budget");
  /* a short word is guessed at not at all */
  assert.equal(nearestKnown("tbe", known([], { the: 99 })), null);
});

test("a line corrected where it is wrong, as read where it is right; the particle kept, or put as the particle", () => {
  /* the known words as the index cuts them: 만족도 is 만족 and its particle 도 */
  const k = known(["release", "만족", "보고서"], { the: 9, delivery: 3, schedule: 4, for: 9, new: 9, 고객: 5, 조사: 4, 분기: 3, 장애: 2, 복구: 2, 작성: 2 });
  const r = correctText("The dehvery scheduIe for the new re|ease", k);
  assert.equal(r.text, "The delivery schedule for the new release");
  assert.deepEqual(r.fixes.map((f) => [f.from, f.to, f.by]), [["dehvery", "delivery", "folder"], ["scheduIe", "schedule", "folder"], ["re|ease", "release", "dictionary"]]);
  assert.equal(r.text.slice(r.fixes[0].start, r.fixes[0].end), "delivery");
  assert.equal(correctText("고객 맏족도 조사", k).text, "고객 만족도 조사");
  assert.equal(correctText("장얘 복구 뵤고서룰 작성", k).text, "장애 복구 보고서를 작성");
  /* 3분기 is cut as 3 and 분기: left as read */
  assert.equal(correctText("3분기 매출", k).text, "3분기 매출");
});
