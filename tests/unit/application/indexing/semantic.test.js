// SPDX-License-Identifier: Apache-2.0
// The evaluation set (#52, tests/eval): search by meaning, the dictionary folded in, finds more of the right answers
// than the words' search, and more than trying the dictionary's synonyms in the words' place; held to floors so a
// change that loses ground fails.
import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluate } from "../../../eval/semantic.mjs";

test("search by meaning with the dictionary finds more right answers than the words' search (R-precision)", async () => {
  const r = await evaluate({ docs: 480 });
  const words = r.plain["words (BM25)"].recall, led = r.led["meaning (LSA)"].recall, synonyms = r.led["words, synonyms tried"].recall;
  assert.ok(led >= 0.75, "LSA with the dictionary " + led);
  assert.ok(led > words + 0.2, `LSA with the dictionary ${led} against words ${words}`);
  assert.ok(led > synonyms, `LSA with the dictionary ${led} against synonyms tried ${synonyms}`);
  assert.ok(r.led["words + meaning (fused)"].recall >= led - 0.02, "fused keeps what meaning found");
  assert.ok(r.led["meaning (LSA)"].recall > r.plain["meaning (LSA)"].recall + 0.15, "the dictionary lifts LSA");
});
