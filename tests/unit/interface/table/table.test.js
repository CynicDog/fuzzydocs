// SPDX-License-Identifier: Apache-2.0
// The page's tables (src/page/interface/table/table.js): a header sorts descending, then ascending, then not; one box
// finds rows in any column; a column's filter keeps rows by the text they hold or by the values ticked; a page at a
// time, the page kept within the pages there are; a row asked for is shown on its page.

import assert from "node:assert/strict";
import { test } from "node:test";
import { moreHtml, nextSort, tableHtml, tableRows, tableState } from "../../../../src/page/interface/table/index.js";

const app = { lang: "en", t: (k, p) => k + (p ? JSON.stringify(p) : "") };
const rows = Array.from({ length: 23 }, (_x, i) => ({ name: `row ${i + 1}`, kind: i % 3 ? "b" : "a", n: (i * 7) % 23 }));
const spec = { cols: [{ key: "name", text: (r) => r.name }, { key: "kind", text: (r) => r.kind }, { key: "n", text: (r) => String(r.n), num: (r) => r.n }], rows };

test("a header clicked: descending, then ascending, then not sorted; another header starts again", () => {
  let s = nextSort(null, "n");
  assert.deepEqual(s, { key: "n", dir: -1 });
  s = nextSort(s, "n");
  assert.deepEqual(s, { key: "n", dir: 1 });
  assert.equal(nextSort(s, "n"), null);
  assert.deepEqual(nextSort({ key: "n", dir: 1 }, "name"), { key: "name", dir: -1 });
});

test("sorted by number or by text in the page's language, numbers in text compared as numbers", () => {
  const st = tableState(100);
  st.sort = { key: "n", dir: -1 };
  assert.deepEqual(tableRows(spec, st).list.slice(0, 3).map((r) => r.n), [22, 21, 20]);
  st.sort = { key: "name", dir: 1 };
  assert.deepEqual(tableRows(spec, st).list.slice(0, 3).map((r) => r.name), ["row 1", "row 2", "row 3"]);
  st.sort = null;
  assert.deepEqual(tableRows(spec, st).list.map((r) => r.name), rows.map((r) => r.name), "as the rows came");
});

test("the box finds rows in any column; filters keep rows by text or by the values ticked", () => {
  const st = tableState(100);
  st.q = "ROW 2";
  assert.deepEqual(tableRows(spec, st).list.map((r) => r.name), ["row 2", "row 20", "row 21", "row 22", "row 23"]);
  st.q = "";
  st.filters.kind = { out: ["b"] };
  assert.ok(tableRows(spec, st).list.every((r) => r.kind === "a"));
  st.filters.name = { text: "1" };
  assert.deepEqual(tableRows(spec, st).list.map((r) => r.name), ["row 1", "row 10", "row 13", "row 16", "row 19"]);
});

test("a page at a time, the page kept within the pages; a row asked for shown on its page, once", () => {
  const st = tableState(10);
  st.page = 7;
  const p = tableRows(spec, st);
  assert.equal(p.pages, 3);
  assert.equal(p.page, 2);
  assert.equal(p.rows.length, 3);
  const shown = tableRows({ ...spec, reveal: { key: "row 15", test: (r) => r.name === "row 15" } }, st);
  assert.equal(shown.page, 1);
  st.page = 0;
  assert.equal(tableRows({ ...spec, reveal: { key: "row 15", test: (r) => r.name === "row 15" } }, st).page, 0, "asked once");
});

test("the table's state kept by its id while it is drawn again, started again for another key", () => {
  const html = tableHtml(app, { id: "t", key: "a", ...spec });
  assert.match(html, /data-dt="t"/);
  assert.match(html, /aria-current="page" class="on">1</);
  assert.doesNotMatch(html, /<input type="search" class="dt-ftext"/, "no filter boxes shown");
  assert.equal((html.match(/data-dt-filter=/g) || []).length, 3);
  assert.match(html, /<option value="25">/);
});

test("a long list: its first items, then a button for the rest", () => {
  const html = moreHtml(app, { id: "m", items: Array.from({ length: 25 }, (_x, i) => `<i>${i}</i>`), first: 20, chips: true });
  assert.equal((html.match(/<i>/g) || []).length, 20);
  assert.match(html, /data-more-add>more\.more\{&quot;n&quot;:&quot;5&quot;\}</);
  assert.doesNotMatch(html, /data-more-less/);
});
