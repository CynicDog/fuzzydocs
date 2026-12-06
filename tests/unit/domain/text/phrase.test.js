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

test("a name is a whole word at both ends: 'ar' is not in 'are'; an acronym that is a word counts in capitals; 출재 is not in 출재율", () => {
  const t = "AR aging: we are reviewing the area. ar_amt and AR. so the SO number. 출재는 늘었고 출재율은 98%. order dates, border, ordered; the order's line.";
  assert.equal(phraseCount(t, phrasePattern("ar")), 3, "AR, ar_amt, AR. — not are, area");
  assert.equal(phraseCount(t, phrasePattern("so")), 1, "SO, not the word so");
  assert.equal(phraseCount(t, phrasePattern("출재")), 1, "출재는, not 출재율");
  assert.equal(phraseCount(t, phrasePattern("출재율")), 1);
  assert.equal(phraseCount(t, phrasePattern("order")), 2, "order (dates), order's — not border, ordered");
  assert.equal(phraseCount(t, phrasePattern("Order Date")), 1, "order dates: a plural");
});
