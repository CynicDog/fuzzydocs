// SPDX-License-Identifier: Apache-2.0
// A term's fields shown as its dictionary's shape says (src/page/interface/terms/fields.js): in the shape's order, under
// their names, each by its look; quoted fields one after another as one quote; those off the cards left off.

import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionaryTerms, newDictionary, putRecord, reshape } from "../../../../src/page/domain/glossary/index.js";
import { cardFields, cardFieldsHtml, entryRowsHtml, fieldRowsHtml, isHidden, labelKeyOf, lookOf, pageValueHtml, shownFields } from "../../../../src/page/interface/terms/fields.js";

const shape = {
  levels: [], top: [], termAt: -1, termLabel: "Word",
  fields: [
    { key: "about", name: "English", type: "string", role: "about" },
    { key: "forms", name: "Forms", type: "array", role: "synonyms" },
    { key: "rank", name: "Rank", type: "number", role: "", look: "hidden" },
    { key: "ex", name: "Example", type: "string", role: "", look: "quote", size: "large" },
    { key: "exEn", name: "In English", type: "string", role: "", look: "quote" },
    { key: "src", name: "Sources", type: "array", role: "", look: "bullets" },
    { key: "f", name: "Formula", type: "string", role: "formula" },
    { key: "g", name: "Gender", type: "string", role: "", look: "code", size: "small" },
  ],
};
const d = putRecord(newDictionary("w", shape, 1), { path: [], name: "Haus", values: { about: "house", forms: ["Häuser"], rank: 7, ex: "Das Haus ist groß.", exEn: "The house is big.", src: ["A", "B"], f: "a + b", g: "n" } }, 1);
const t = dictionaryTerms(d)[0];

test("a field's look: as the shape says, else its role's, else its type's", () => {
  assert.equal(lookOf(shape.fields[3]), "quote");
  assert.equal(lookOf(shape.fields[6]), "codeblock");
  assert.equal(lookOf(shape.fields[1]), "chips");
  assert.equal(lookOf({ type: "number", role: "" }), "code");
  assert.equal(lookOf({ type: "string", role: "" }), "plain");
});

test("hidden (숨김): a field so set is hidden; nothing else is", () => {
  assert.equal(isHidden(shape.fields[2]), true);
  assert.equal(isHidden(shape.fields[0]), false);
  assert.equal(isHidden(undefined), false);
});

test("a page's rows: every field in the shape's order under its name, in its look; hidden left off; empty a dash; an object nested", () => {
  const rows = (html) => [...html.matchAll(/<dt>([^<]*)<\/dt>/g)].map((m) => m[1]);
  assert.deepEqual(rows(entryRowsHtml(d, t)), ["English", "Forms", "Example", "In English", "Sources", "Formula", "Gender"], "the rank hidden");
  assert.match(entryRowsHtml(d, t), /<dt>Forms<\/dt><dd>[^<]*<[^>]*><span class="tchip">Häuser<\/span>/, "a list as chips, its look by its role");
  const fields = [{ key: "a", name: "A", type: "string" }, { key: "o", name: "Std", type: "object", children: [{ key: "x", name: "X", type: "string" }, { key: "y", name: "Y", type: "string", look: "hidden" }] }];
  assert.equal(fieldRowsHtml(fields, {}), "<dt>A</dt><dd>—</dd><dt>Std</dt><dd>—</dd>");
  assert.equal(fieldRowsHtml(fields, { a: "1", o: { x: "2", y: "3" } }), '<dt>A</dt><dd>1</dd><dt>Std</dt><dd><dl class="tdef tsubdef"><dt>X</dt><dd>2</dd></dl></dd>');
  assert.equal(labelKeyOf(d, t), "", "no label said and no 한글명");
});

test("a card: the fields in the shape's order by their names, quotes together, those off the cards left off", () => {
  assert.deepEqual(shownFields(d, t, ["about"]).map(({ f }) => f.name), ["Forms", "Rank", "Example", "In English", "Sources", "Formula", "Gender"]);
  const html = cardFieldsHtml(d, t, { skip: ["about"] });
  assert.ok(!html.includes(">7<"), "the rank is off the cards");
  assert.equal((html.match(/<blockquote/g) || []).length, 1, "the example and its translation, one quote");
  assert.match(html, /tlk-qtitle">Example<\/p><p class="tlk-qfirst tlk-large">Das Haus ist groß\.<\/p><p class="">The house is big\.<\/p>/);
  assert.match(html, /<span class="tchip">Häuser<\/span>/);
  assert.match(html, /<ul class="tlk-bullets"><li>A<\/li><li>B<\/li><\/ul>/);
  assert.match(html, /<pre class="tlk-block"><code>a \+ b<\/code><\/pre>/);
  assert.match(html, /tlk-row tlk-small"><span class="tlk-k">Gender<\/span><span class="tlk-v"><code class="tlk-code">n<\/code>/);
  assert.ok(html.indexOf("Forms") < html.indexOf("Example") && html.indexOf("Example") < html.indexOf("Sources"));
});

test("on the term's page every field is shown, a quote as one", () => {
  assert.match(pageValueHtml(shape.fields[2], 7), /7/);
  assert.match(pageValueHtml(shape.fields[3], "Das Haus ist groß."), /^<blockquote class="tlk-quote tlk-inpage"><p class="tlk-qfirst tlk-large">/);
  assert.equal(pageValueHtml(shape.fields[7], "n"), '<div class="tlk-small"><code class="tlk-code">n</code></div>');
  assert.match(pageValueHtml({ type: "array", role: "sources" }, ["A"]), /^<ul class="tlk-bullets">/);
});

test("a card as its kind's layout says: its fields in its order, one off the cards by its look shown when listed", () => {
  const laid = reshape(d, { ...shape, termAt: undefined, fields: undefined, kinds: [{ ...d.kinds[0], layout: { card: ["g", "rank", "about"] } }] });
  const lt = dictionaryTerms(laid)[0];
  assert.deepEqual(cardFields(laid, lt, ["about"]).map(({ f }) => f.name), ["Gender", "Rank", "English"], "in its order, all it names: a list said outright is not cut");
  assert.match(cardFieldsHtml(laid, lt, { skip: ["about"] }), /Gender.*Rank.*>7<.*English/);
  const none = reshape(d, { ...shape, termAt: undefined, fields: undefined, kinds: [{ ...d.kinds[0], layout: { card: [] } }] });
  assert.equal(cardFieldsHtml(none, dictionaryTerms(none)[0]), "", "a card of nothing");
});
