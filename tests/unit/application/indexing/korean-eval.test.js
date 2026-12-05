// SPDX-License-Identifier: Apache-2.0
// The Korean evaluation set (#92, tests/eval/korean.mjs): each way Korean is typed finds its right answers, held to
// floors so a change that loses ground fails. Before #91 a compound written as one listed every document holding its
// first piece (precision 0.037), spaced 0.764; and a word typed in English mode with a Shift letter (dptks for 예산)
// was not found (recall 0.833).
import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateKorean } from "../../../eval/korean.mjs";

test("Korean as typed: the word, particles, typos, layouts, and compounds spaced or not; initial consonants as far as they tell", async () => {
  const { kinds } = await evaluateKorean({ docs: 360 });
  for (const kind of ["word", "particle", "typo", "layout", "compound as one", "compound spaced"]) {
    assert.ok(kinds[kind].recall >= 0.99, `${kind} recall ${kinds[kind].recall}`);
    assert.ok(kinds[kind].mrr >= 0.99, `${kind} MRR ${kinds[kind].mrr}`);
  }
  for (const kind of ["compound as one", "compound spaced", "layout"]) assert.ok(kinds[kind].precision >= 0.95, `${kind} precision ${kinds[kind].precision}`);
  /* ㄱㄱ is 고객, 광고 and 결과 alike: initial consonants cannot tell them apart, only rank them */
  assert.ok(kinds.chosung.recall >= 0.8 && kinds.chosung.mrr >= 0.9, JSON.stringify(kinds.chosung));
});
