// SPDX-License-Identifier: Apache-2.0
// The built-in language dictionaries (src/page/interface/terms/languages.js) keep their rules: 3,000 words each,
// ranked 1 to 3,000, each lemma once; each word with its part of speech, its English and Korean meanings, its forms;
// a noun with its gender; an example sentence with both translations; grouped by frequency band › part of speech; and
// made as a dictionary whose terms the page reads, with a README that counts them.

import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionaryTerms, normalName } from "../../../../src/page/domain/glossary/index.js";
import { dictionaryDocs } from "../../../../src/page/interface/terms/dictdocs.js";
import { bandOf, languageDictionary, languageReadme, PARTS_OF_SPEECH, WORD_LANGUAGES } from "../../../../src/page/interface/terms/languages.js";

for (const [lang, L] of Object.entries(WORD_LANGUAGES)) {
  test(`${L.en}: 3,000 words ranked 1 to 3,000, each lemma once, each with its part of speech, meanings and forms`, () => {
    assert.equal(L.words.length, 3000);
    const lemmas = new Set();
    L.words.forEach((w, i) => {
      const [rank, lemma, pos, gender, plural, forms, en, ko, example, exampleEn, exampleKo, note] = w;
      assert.equal(w.length, 12, `${lemma}: 12 fields`);
      assert.equal(rank, i + 1, `${lemma}: rank`);
      assert.ok(lemma && lemma === lemma.trim() && !/\s{2}/.test(lemma), `rank ${rank}: a lemma`);
      assert.ok(!lemmas.has(lemma), `${lemma} twice`);
      lemmas.add(lemma);
      assert.ok(PARTS_OF_SPEECH.includes(pos), `${lemma}: ${pos}`);
      assert.ok(typeof en === "string" && en.trim() && !/[가-힣]/.test(en), `${lemma}: English meaning`);
      assert.ok(typeof ko === "string" && /[가-힣]/.test(ko), `${lemma}: Korean meaning`);
      assert.equal(typeof forms, "string", `${lemma}: forms`);
      for (const f of forms ? forms.split("; ") : []) assert.ok(f.trim() && f !== lemma, `${lemma}: form "${f}"`);
      if (pos === "noun") assert.ok(Object.keys(L.genders).includes(gender), `${lemma}: gender ${gender}`);
      else assert.equal(gender, "", `${lemma}: only a noun has a gender`);
      assert.equal(typeof plural, "string", `${lemma}: plural`);
      if (pos !== "noun") assert.equal(plural, "", `${lemma}: only a noun has a plural`);
      assert.ok(example && exampleEn && /[가-힣]/.test(exampleKo), `${lemma}: an example with its translations`);
      assert.equal(typeof note, "string", `${lemma}: note`);
      if (lang === "de" && pos === "noun") assert.match(lemma, /^[A-ZÄÖÜ]/, `${lemma}: a German noun is capitalised`);
      if (lang === "es") assert.equal(lemma, lemma.toLowerCase(), `${lemma}: a Spanish lemma is lower case`);
    });
    /* the core words are there, near the top */
    const rankOf = (lemma) => L.words.findIndex((w) => w[1] === lemma) + 1;
    for (const lemma of lang === "es" ? ["de", "el", "que", "ser", "tener", "casa", "tiempo"] : ["der", "und", "sein", "haben", "werden", "Zeit", "Haus"]) {
      const r = rankOf(lemma);
      assert.ok(r > 0 && r <= (/^[A-Z]|casa|tiempo/.test(lemma) ? 500 : 50), `${lemma} at ${r}`);
    }
  });

  test(`${L.en}: a dictionary of frequency band › part of speech, its words found by their forms, its README counting them`, () => {
    const d = languageDictionary(lang, undefined, 1);
    const terms = dictionaryTerms(d);
    assert.equal(terms.length, 3000);
    assert.deepEqual([...new Set(terms.map((t) => t.path[0]))], ["1–500", "501–1000", "1001–1500", "1501–2000", "2001–2500", "2501–3000"]);
    assert.equal(bandOf(500), "1–500");
    assert.equal(bandOf(501), "501–1000");
    const first = terms.find((t) => t.name === L.words[0][1]);
    assert.equal(first.about, L.words[0][6]);
    assert.equal(first.korean, L.words[0][7]);
    assert.equal(first.extra.Rank, 1);
    const noun = terms.find((x) => x.path[1] === "Noun");
    assert.ok(noun.extra.Gender, `${noun.name}: its gender`);
    /* a verb is found by a form a text writes */
    const verb = L.words.find((w) => w[2] === "verb" && w[5]);
    const t = terms.find((x) => x.name === verb[1]);
    assert.ok(t.synonyms.map(normalName).includes(normalName(verb[5].split("; ")[0])), `${verb[1]} by its forms`);
    const readme = languageReadme(lang);
    assert.match(readme, new RegExp(`^# ${L.en} core 3,000$`, "m"));
    assert.match(readme, /No published frequency dictionary's list, order, definitions or examples were copied/);
    assert.equal(d.readme, readme);
  });
}

test("a language dictionary's words as documents: one a band › part of speech, each word with its example", () => {
  const terms = dictionaryTerms(languageDictionary("es", undefined, 1));
  const docs = dictionaryDocs(languageDictionary("es", "Spanish core 3000", 1));
  assert.ok(docs.length >= 30 && docs.length <= 60, `${docs.length} documents`);
  assert.equal(new Set(docs.map((d) => d.path)).size, docs.length);
  assert.equal(docs[0].path, "1–500/Adjective (1–500).md");
  /* every word is in one, with its example sentence */
  const all = docs.map((d) => d.text).join("\n");
  for (const t of terms.slice(0, 200)) {
    assert.ok(all.includes(`## ${t.name}`), t.name);
    assert.ok(all.split("\n").includes(t.extra.Example), `${t.name}: its example, a line of its own`);
  }
  /* no label on every word for the graph to take as what they are about */
  assert.ok(!docs.some((d) => d.text.split("\n").filter((l) => /^(Plural|Forms): /.test(l) || / · (Plural|Forms): /.test(l)).length > 2));
  const noun = docs.find((d) => d.path === "1–500/Noun (1–500).md");
  assert.match(noun.text, /^# 1–500 · Noun$/m);
});
