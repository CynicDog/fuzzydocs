// SPDX-License-Identifier: Apache-2.0
// The wiki written from docs/ (tools/docs/wiki.mjs): page names, links rewritten to pages and to github.com with their
// anchors, Home, the sidebar and the footer, and a link the wiki cannot follow refused; and the anchors GitHub gives
// headings (tools/docs/markdown.mjs).
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { anchorsOf, linksOf, rewriteLinks, slugOf } from "../../../tools/docs/markdown.mjs";
import { FOOTER, pageName, wikiPages } from "../../../tools/docs/wiki.mjs";

/** A repository of the given files, in a folder of its own. */
function repo(files) {
  const root = mkdtempSync(path.join(tmpdir(), "fuzzydocs-wiki-"));
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    writeFileSync(path.join(root, f), text);
  }
  return root;
}

test("anchors as GitHub makes them: lower case, punctuation dropped, Hangul kept, repeats numbered", () => {
  assert.equal(slugOf("Proposing terms: the bridge"), "proposing-terms-the-bridge");
  assert.equal(slugOf("The 스키마 pages"), "the-스키마-pages");
  assert.equal(slugOf("2. Many doors, one room"), "2-many-doors-one-room");
  assert.equal(slugOf("A person's choice"), "a-persons-choice");
  assert.equal(slugOf("The model-file runtime (#60)"), "the-model-file-runtime-60");
  assert.deepEqual([...anchorsOf("# A\n\n## Notes\n\n```\n# not a heading\n```\n\n## Notes\n")], ["a", "notes", "notes-1"]);
});

test("links are found and rewritten outside code, a code span in a link's text kept", () => {
  const md = "See [`closeness`](04-meaning-space.md#queries) and `[x](not-a-link.md)`.\n\n```\n[y](in-a-fence.md)\n```\n";
  assert.deepEqual(linksOf(md).map((l) => l.url), ["04-meaning-space.md#queries"]);
  assert.equal(rewriteLinks(md, (u) => u.toUpperCase()).split("\n")[0], "See [`closeness`](04-MEANING-SPACE.MD#QUERIES) and `[x](not-a-link.md)`.");
});

test("a link whose text wraps onto the next line is found and rewritten, its line the target's; a paragraph ends it", () => {
  const md = "One ([Search and\nrelevance](03-search-and-relevance.md), [The meaning space](04-meaning-space.md)).\n\n[open\n\nnot](x.md)";
  assert.deepEqual(linksOf(md).map((l) => [l.line, l.url]), [[2, "03-search-and-relevance.md"], [2, "04-meaning-space.md"]]);
  assert.equal(rewriteLinks(md, (u) => u.toUpperCase()), md.replace("03-search-and-relevance.md", "03-SEARCH-AND-RELEVANCE.MD").replace("04-meaning-space.md", "04-MEANING-SPACE.MD"));
});

test("a doc's page name: its number dropped, its first letter and known acronyms in capitals", () => {
  assert.equal(pageName("docs/01-overview.md"), "Overview");
  assert.equal(pageName("docs/09-ask-and-ai.md"), "Ask-and-AI");
  assert.equal(pageName("docs/04-meaning-space.md"), "Meaning-space");
});

test("the wiki: links to docs become pages with their anchors, links to code become github.com addresses", () => {
  const root = repo({
    "README.md": "# x\n\n## Documentation\n\nIntro.\n\n1. [One](docs/01-one.md): first.\n\n## License\n",
    "docs/01-one.md": "# One\n\nSee [two](02-two-and-sql.md#a-heading), [here](#one), [code](../src/a%20b.js) and [folder](../src/).\n",
    "docs/02-two-and-sql.md": "# Two\n\n## A heading\n\nBack to [one](./01-one.md).\n",
    "docs/02-two-and-sql-report.md": "# Two's report\n\n[Two](02-two-and-sql.md).\n",
    "src/a b.js": "",
  });
  const pages = wikiPages({ root, repo: "o/r", branch: "main" });
  assert.deepEqual([...pages.keys()].sort(), ["Home", "One", "Two-and-SQL", "Two-and-SQL-report", "_Footer", "_Sidebar"]);
  assert.equal(pages.get("One").split("\n")[2], "See [two](Two-and-SQL#a-heading), [here](#one), [code](https://github.com/o/r/blob/main/src/a%20b.js) and [folder](https://github.com/o/r/tree/main/src).");
  assert.match(pages.get("Two-and-SQL"), /\[one\]\(One\)/);
  /* Home: the README's list, and the doc it lacks put at its end; the report under its doc in the sidebar */
  assert.match(pages.get("Home"), /1\. \[One\]\(One\): first\.\n2\. \[Two\]\(Two-and-SQL\)/);
  assert.equal(pages.get("_Sidebar"), "**[Home](Home)**\n\n1. [One](One)\n2. [Two](Two-and-SQL)\n   - [Two's report](Two-and-SQL-report)\n");
  assert.match(pages.get("_Footer"), /\[docs\/\]\(https:\/\/github\.com\/o\/r\/tree\/main\/docs\) in the repository; edit there\./);
  assert.equal(FOOTER, "Generated from docs/ in the repository; edit there.");
});

test("a link the wiki cannot follow is refused: a missing file, a missing heading", () => {
  const readme = "# x\n\n## Documentation\n\n1. [One](docs/01-one.md)\n";
  assert.throws(() => wikiPages({ root: repo({ "README.md": readme, "docs/01-one.md": "# One\n\n[gone](02-gone.md)\n" }), repo: "o/r" }), /names nothing/);
  assert.throws(() => wikiPages({ root: repo({ "README.md": readme, "docs/01-one.md": "# One\n\n[no](#nowhere)\n" }), repo: "o/r" }), /no heading nowhere in One/);
});

test("the repository's docs make a wiki whose every link is a page, an anchor or an address", () => {
  const pages = wikiPages({ repo: "CynicDog/fuzzydocs" });
  assert.ok(pages.has("Home") && pages.has("Overview") && pages.has("Meaning-space") && pages.has("Term-suggestions-report"));
  for (const [name, md] of pages) for (const { url } of linksOf(md)) assert.ok(!/\.md(#|$)/.test(url) || url.startsWith("https://"), `${name}: ${url}`);
});
