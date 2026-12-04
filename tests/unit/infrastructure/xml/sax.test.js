// SPDX-License-Identifier: Apache-2.0
// The XML reader: elements, attributes, text, entities, CDATA, comments, and a DOCTYPE refused.

import assert from "node:assert/strict";
import { test } from "node:test";
import { saxParse, xmlDecode, xmlEscape, xmlOutline } from "../../../../src/page/infrastructure/xml/index.js";

function events(text) {
  const out = [];
  saxParse(text, {
    open: (l, a, q) => out.push(["open", l, q, a]),
    close: (l) => out.push(["close", l]),
    text: (s) => out.push(["text", s]),
  });
  return out;
}

test("elements, attributes and text come in document order, prefixes kept in the qualified name", () => {
  assert.deepEqual(events('<?xml version="1.0"?><w:p a="1" b=\'x &amp; y\'><w:t xml:space="preserve"> 고객 &lt;정보&gt; </w:t><w:br/></w:p>'), [
    ["open", "p", "w:p", { a: "1", b: "x & y" }],
    ["open", "t", "w:t", { "xml:space": "preserve" }],
    ["text", " 고객 <정보> "],
    ["close", "t"],
    ["open", "br", "w:br", {}],
    ["close", "br"],
    ["close", "p"],
  ]);
});

test("a > inside an attribute value does not end the tag; comments are skipped and CDATA is text as written", () => {
  assert.deepEqual(events('<a x="1>2"><!-- no --><![CDATA[<b>&amp;</b>]]></a>'), [
    ["open", "a", "a", { x: "1>2" }],
    ["text", "<b>&amp;</b>"],
    ["close", "a"],
  ]);
});

test("numeric references are decoded, unknown entities kept as written", () => {
  assert.equal(xmlDecode("&#44256;&#xac1d; &nbsp; &amp;"), "고객 &nbsp; &");
  assert.equal(xmlEscape("<a href=\"x\">'&'</a>"), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
});

test("a DOCTYPE is refused, so no entity can be declared", () => {
  assert.throws(() => events('<!DOCTYPE x [<!ENTITY a "b">]><x>&a;</x>'), (e) => e.why === "unsupported");
});

test("an unclosed tag is refused as damaged", () => {
  assert.throws(() => events("<a><b"), (e) => e.why === "damaged");
});

test("the outline puts one element a line; an empty element, or one holding only text, on one line", () => {
  const { lines, more } = xmlOutline("<a><b/><c>hi</c><d>x<e/></d></a>");
  assert.deepEqual(lines.map((l) => [l.depth, l.kind, l.name, l.text]), [
    [0, "open", "a", undefined], [1, "empty", "b", undefined], [1, "inline", "c", "hi"],
    [1, "open", "d", undefined], [2, "text", undefined, "x"], [2, "empty", "e", undefined], [1, "close", "d", undefined], [0, "close", "a", undefined],
  ]);
  assert.equal(more, 0);
  assert.equal(xmlOutline("<a><b/><b/><b/></a>", { max: 2 }).more, 3);
});
