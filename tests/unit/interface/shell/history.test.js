// SPDX-License-Identifier: Apache-2.0
// The page's places in the address after # (src/page/interface/shell/history.js): Home, the graph and its document,
// a dictionary's view and term, the IT meta's section; each read back as it was written.

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRoute, routeOf } from "../../../../src/page/interface/shell/index.js";

test("a place written in the address and read back: Home, the graph and its document, a dictionary's view and term", () => {
  assert.equal(routeOf({ view: "home" }), "#/home");
  assert.equal(routeOf({ view: "graph", doc: "" }), "#/graph");
  assert.equal(routeOf({ view: "graph", doc: "회사/영업/매출 보고.md" }), "#/graph/%ED%9A%8C%EC%82%AC%2F%EC%98%81%EC%97%85%2F%EB%A7%A4%EC%B6%9C%20%EB%B3%B4%EA%B3%A0.md");
  assert.equal(routeOf({ view: "terms", at: "d1", tab: "overview", term: 12 }), "#/terms/d1/overview/12");
  assert.equal(routeOf({ view: "terms", at: "d1", tab: "map", term: 12 }), "#/terms/d1/map");
  assert.equal(routeOf({ view: "terms", at: "d1", tab: "overview", term: -1 }), "#/terms/d1/overview");
  assert.equal(routeOf({ view: "terms", at: "governance", gov: "meta" }), "#/terms/governance/meta");
  for (const p of [
    { view: "home" },
    { view: "graph", doc: "" },
    { view: "graph", doc: "회사/영업/매출 보고.md" },
    { view: "graph", doc: "a#b/c%d.txt" },
    { view: "terms", at: "d1", tab: "overview", term: 12 },
    { view: "terms", at: "d 2", tab: "random", term: -1 },
    { view: "terms", at: "governance", gov: "catalog" },
    { view: "terms", at: "d1", tab: "overview", term: -1, group: ["Actuarial", "Claims / development"] },
  ]) assert.deepEqual(parseRoute(routeOf(p)), p, routeOf(p));
  /* an address the page does not know is Home */
  assert.deepEqual(parseRoute(""), { view: "home" });
  assert.deepEqual(parseRoute("#/elsewhere/x"), { view: "home" });
  assert.deepEqual(parseRoute("#/graph/%E0%A4%A"), { view: "graph", doc: "%E0%A4%A" });
});
