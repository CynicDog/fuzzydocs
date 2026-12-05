// SPDX-License-Identifier: Apache-2.0
// What does not depend on a provider (#61): the prompt with numbered passages and their places; citations read back,
// a number not sent flagged, an answer citing nothing flagged; vector scores blended by rank.
import assert from "node:assert/strict";
import { test } from "node:test";
import { blendByVectors, citationsOf, promptFor, promptText } from "../../../../src/page/application/ai/index.js";

test("the prompt: the passages numbered, each with its file and place; the question last", () => {
  const p = promptFor(" 예산은? ", [{ file: "재무/plan.docx", place: "§ 예산", text: "예산은 1,200" }, { file: "a.pptx", place: "Slide 2", text: "집행 96%" }]);
  assert.match(p.system, /only the numbered passages/);
  assert.equal(p.user, "Passages:\n\n[1] 재무/plan.docx · § 예산\n예산은 1,200\n\n[2] a.pptx · Slide 2\n집행 96%\n\nQuestion: 예산은?");
  assert.ok(promptText(p).startsWith(p.system));
});

test("citations: single, grouped and ranged; a number not sent shown as text and flagged; none cited is unsupported", () => {
  const c = citationsOf("Revenue grew [1][3], costs fell [2, 4] and [1-2]; see [9].", 4);
  assert.deepEqual(c.cited, [1, 2, 3, 4]);
  assert.deepEqual(c.unknown, [9]);
  assert.equal(c.unsupported, false);
  assert.deepEqual(c.parts.filter((x) => x.cite).map((x) => x.cite), [1, 3, 2, 4, 1, 2]);
  assert.equal(c.parts.map((x) => x.text ?? `{${x.cite}}`).join(""), "Revenue grew {1}{3}, costs fell {2}{4} and {1}{2}; see [9].");
  assert.equal(citationsOf("I cannot tell.", 3).unsupported, true);
});

test("blended: a result its vector puts first rises, its own order still counting", () => {
  const results = [{ doc: 10 }, { doc: 11 }, { doc: 12 }];
  const q = Float32Array.of(1, 0), v = [Float32Array.of(0, 1), Float32Array.of(0.6, 0.8), Float32Array.of(1, 0)];
  /* the vectors counted twice: their order wins (at equal weight, two opposite orders of three cancel) */
  const b = blendByVectors(results, q, v, 2);
  assert.deepEqual(b.map((r) => r.doc), [12, 11, 10]);
  assert.equal(b[0].cosine, 1);
  /* the vectors weighted little: the first ranking holds */
  assert.deepEqual(blendByVectors(results, q, v, 0.2).map((r) => r.doc), [10, 11, 12]);
});
