// SPDX-License-Identifier: Apache-2.0
// A dictionary's own face (src/page/interface/terms/face.js): what its terms come to, folder or not, and the term of
// the day, the same all day and each dictionary its own.

import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionaryTerms } from "../../../../src/page/domain/glossary/index.js";
import { dayPick, dictionaryFacts } from "../../../../src/page/interface/terms/face.js";
import { languageDictionary } from "../../../../src/page/interface/terms/languages.js";

test("a dictionary's facts: its terms and groups, what they have, how they fall by level and by a field of few values", () => {
  const f = dictionaryFacts(dictionaryTerms(languageDictionary("de", undefined, 1)));
  assert.equal(f.n, 3000);
  assert.ok(f.groups > 6 && f.groups <= 60, `${f.groups} groups`);
  assert.equal(f.filled.about, 3000);
  assert.equal(f.filled.korean, 3000);
  assert.equal(f.filled.example, 3000);
  /* the bands in their order, by number; the parts of speech by size */
  assert.deepEqual(f.levels[0].map(([k]) => k), ["1–500", "501–1000", "1001–1500", "1501–2000", "2001–2500", "2501–3000"]);
  assert.equal(f.levels[1][0][0], "Noun");
  for (let i = 1; i < f.levels[1].length; i++) assert.ok(f.levels[1][i - 1][1] >= f.levels[1][i][1]);
  /* a noun's gender is a field of a few values; its example, of many, is not */
  const gender = f.fields.find(([k]) => k === "Gender");
  assert.ok(gender && gender[1].length >= 3, "Gender by its values");
  assert.ok(!f.fields.some(([k]) => k === "Example"));
  assert.deepEqual([f.missing.about.length, f.missing.korean.length], [0, 0]);
});

test("what is still to fill: only where the dictionary has the field on some of its terms", () => {
  const t = (name, about, korean) => ({ name, about, aboutKo: "", korean, synonyms: [], path: ["A"], extra: {} });
  const f = dictionaryFacts([t("a", "x", ""), t("b", "", ""), t("c", "y", "")]);
  assert.deepEqual(f.missing.about.map((x) => x.name), ["b"]);
  assert.deepEqual(f.missing.korean, []);
  assert.equal(f.filled.korean, 0);
});

test("the term of the day: the same all day, another day another, within the dictionary", () => {
  const morning = new Date(2026, 11, 9, 8), night = new Date(2026, 11, 9, 23);
  assert.equal(dayPick(3000, "d1", morning), dayPick(3000, "d1", night));
  const week = Array.from({ length: 7 }, (_x, i) => dayPick(3000, "d1", new Date(2026, 11, 9 + i)));
  assert.ok(new Set(week).size > 1);
  for (const i of week) assert.ok(i >= 0 && i < 3000);
  assert.equal(dayPick(0, "d1"), -1);
});
