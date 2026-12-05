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

test("passages as the rows: where documents go through several topics, scoring by the best passage finds more; definitions tie the dictionary's words (#51)", async () => {
  const docs = (await evaluate({ docs: 480, mixed: 0.5, units: "documents" })).led["meaning (LSA)"].recall;
  const mean = (await evaluate({ docs: 480, mixed: 0.5, pool: "mean" })).led["meaning (LSA)"].recall;
  const best = (await evaluate({ docs: 480, mixed: 0.5 })).led["meaning (LSA)"].recall;
  const defined = (await evaluate({ docs: 480, mixed: 0.5, definitions: true })).led["meaning (LSA)"].recall;
  assert.ok(mean >= docs && best > docs, `documents ${docs}, passages by mean ${mean}, by best ${best}`);
  assert.ok(defined > best, `with definitions ${defined} against ${best}`);
  assert.ok(defined >= 0.8, "with definitions " + defined);
});

test("with an embedding model, words, LSA and the model fused find more than words and LSA (FUZZYDOCS_MODEL)", { skip: !process.env.FUZZYDOCS_MODEL && "FUZZYDOCS_MODEL names no model folder" }, async () => {
  const { evaluateEmbedding } = await import("../../../eval/embedding.mjs");
  const r = await evaluateEmbedding({ docs: 120 });
  const without = r.results["words + LSA (the page without a model)"].recall, withModel = r.results["words + LSA + model (the page with one)"].recall;
  assert.ok(withModel > without, `with the model ${withModel} against ${without}`);
});
