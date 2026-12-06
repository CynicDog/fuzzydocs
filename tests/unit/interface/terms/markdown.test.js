// SPDX-License-Identifier: Apache-2.0
// A dictionary's README drawn from Markdown (src/page/interface/terms/markdown.js): headings, lists, tables and inline
// marks, everything escaped, links only to http, https or mailto; and the built-in dictionary's README, kept with it.

import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionaryFromJson, dictionaryJson } from "../../../../src/page/domain/glossary/index.js";
import { ENTERPRISE_COUNT, ENTERPRISE_TERMS, enterpriseDictionary, isEnterprise } from "../../../../src/page/interface/terms/enterprise.js";
import { markdownHtml } from "../../../../src/page/interface/terms/markdown.js";

test("headings, paragraphs, lists with lines going on, tables and code", () => {
  const html = markdownHtml("# Title\n\nOne line\nand the next.\n\n- **a** item\n  goes on\n- `b_id`\n\n1. first\n2. *second*\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n```\nx < y\n```\n\n> said\n\n---");
  assert.equal(html, "<h1>Title</h1><p>One line and the next.</p><ul><li><strong>a</strong> item goes on</li><li><code>b_id</code></li></ul><ol><li>first</li><li><em>second</em></li></ol>" +
    '<div class="mdtable"><table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table></div><pre><code>x &lt; y</code></pre><blockquote><p>said</p></blockquote><hr>');
});

test("nothing written becomes markup; a link goes only to the web or mail", () => {
  assert.equal(markdownHtml("<script>x</script> **b**"), "<p>&lt;script&gt;x&lt;/script&gt; <strong>b</strong></p>");
  assert.match(markdownHtml("[site](https://example.com)"), /<a href="https:\/\/example.com" target="_blank" rel="noopener noreferrer">site<\/a>/);
  assert.equal(markdownHtml("[x](javascript:alert(1))"), "<p>[x](javascript:alert(1))</p>");
  assert.equal(markdownHtml("`**not bold**`"), "<p><code>**not bold**</code></p>");
  assert.equal(markdownHtml("| a | not a table"), "<p>| a | not a table</p>", "a | line with no table under it is text, and the drawing ends");
});

test("the built-in dictionary keeps its README, counted from its own terms, through its JSON", () => {
  const d = enterpriseDictionary("Enterprise", 1);
  assert.match(d.readme, new RegExp(`\\*\\*${ENTERPRISE_COUNT} terms\\*\\* in \\*\\*${ENTERPRISE_TERMS.length} subject areas\\*\\*`));
  assert.match(d.readme, /UN\/CEFACT[\s\S]*ISO\/IEC 11179-4/);
  assert.equal((d.readme.match(/^\| (?!Subject area|Source|---)[^|]+\|[^|]+\|\s*\d+ \|\s*\d+ \|$/gm) || []).length, ENTERPRISE_TERMS.length, "a row for each subject area");
  const back = dictionaryFromJson(JSON.parse(JSON.stringify(dictionaryJson(d))));
  assert.equal(back.readme, d.readme);
  assert.ok(isEnterprise(back));
  const { readme: _r, ...none } = dictionaryJson(d);
  assert.equal(dictionaryFromJson(none).readme, undefined, "a dictionary written without one has none");
  assert.equal(markdownHtml(d.readme).match(/<h2>/g).length, 9, "with In Korean and 한국어로 읽기");
  assert.equal(markdownHtml(d.readme).match(/<h3>/g).length, 3, "a heading for each part");
});
