// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { phraseCount, phrasePattern } from "../../../../src/page/domain/text/index.js";

test("a name is counted as a phrase: apart, joined or with _ - . / between; not inside a word, not as a query's X BY", () => {
  const t = "SELECT order_date FROM t ORDER BY order_date; the Order Date is set. border dates. ORDER-DATE, orderdate. 주문 일자는";
  assert.equal(phraseCount(t, phrasePattern("Order Date")), 5);
  assert.equal(phraseCount(t, phrasePattern("Sales Order")), 0);
  assert.equal(phraseCount("orders by region", phrasePattern("Order")), 0);
  assert.equal(phraseCount("an order was placed", phrasePattern("Order")), 1);
  assert.equal(phraseCount(t, phrasePattern("주문 일자")), 1);
  assert.equal(phrasePattern("—"), null);
  assert.equal(phraseCount("x", null), 0);
});
