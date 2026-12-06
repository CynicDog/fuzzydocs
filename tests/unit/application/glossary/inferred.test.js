// SPDX-License-Identifier: Apache-2.0
// A term's inferred mentions over a small folder: a form needs its letters and its context; it is kept apart from the
// exact names, which it never changes; a form dismissed is left out.

import assert from "node:assert/strict";
import { test } from "node:test";
import { acronymDefined, columnIndex, inferredMentions, inferredOf } from "../../../../src/page/application/glossary/index.js";
import { Corpus } from "../../../../src/page/application/indexing/index.js";
import { termsOf } from "../../../../src/page/domain/text/index.js";

const doc = (name, text, tables = []) => ({ name, path: name, family: "text", text, meta: {}, blocks: [{ kind: "p", text }], tables });
const term = (id, name, path, synonyms = []) => ({ id, name, path, synonyms, korean: "", formula: "", type: "", about: "", record: id });
const TERMS = [
  term(0, "Accounts Receivable", ["Finance", "Receivables"]),
  term(1, "Invoice", ["Finance", "Receivables"]),
  term(2, "Customer", ["Party", "Customer"]),
  term(3, "Order", ["Sales", "Orders"]),
  term(4, "Payment Terms", ["Finance", "Receivables"]),
];

async function folder() {
  const c = new Corpus();
  const docs = [
    doc("ar-close.md", "Month-end close. The AR ledger holds every open invoice. Accounts Receivable is reconciled to the general ledger, and the AR aging is reviewed by customer before the invoice run."),
    doc("ar-policy.md", "Collections. AR balances over 90 days go to collections; each invoice and its payment terms are checked against Accounts Receivable."),
    doc("ar-memo.md", "These are the receivables we expect: they are due, and they are in the ar file as it stands."),
    doc("vr.md", "Headsets. We tried augmented reality (AR) headsets for the warehouse tour: AR worked, and the headsets were light."),
    doc("orders.md", "Every order is checked. The order went out on Monday; one ordre was late, and the order was then closed."),
    doc("map.md", "The border of the region is drawn on the map; the border runs along the river. A border, and another border."),
    doc("map2.md", "A second border note for the region."),
    doc("sales.md", "Order lines and order dates, one order a line."),
  ];
  for (const d of docs) c.add(d, termsOf(d.text));
  c.setDictionary(TERMS, { space: false });
  await c.build();
  return c;
}

test("AR in a receivables passage is inferred; ar is never found in are, nor where AR is spelled out as another thing", async () => {
  const c = await folder();
  const found = inferredMentions(TERMS[0], c, { terms: TERMS, columns: columnIndex(c.docs) });
  const ar = found.find((m) => m.key === "ar");
  assert.ok(ar, "AR is put forward for Accounts Receivable");
  assert.equal(ar.kind, "initialism");
  assert.ok(ar.confidence >= 0.35, `shown (confidence ${ar.confidence.toFixed(2)})`);
  const docs = ar.places.map((p) => c.docs[p.doc].name).sort();
  assert.deepEqual(docs, ["ar-close.md", "ar-policy.md"], "the receivables passages only");
  for (const p of ar.places) assert.equal(p.written, "AR", "written in capitals, as the folder writes it");
  assert.ok(!found.some((m) => m.key === "are"));
  assert.equal(acronymDefined(c.docs.find((d) => d.name === "vr.md").text, "ar"), "augmented reality");
});

test("border is never a typo of order; ordre, in a document that writes order, is", async () => {
  const c = await folder();
  const found = inferredMentions(TERMS[3], c, { terms: TERMS, columns: columnIndex(c.docs), all: true });
  assert.ok(!found.some((m) => m.key === "border"));
  const typo = found.find((m) => m.key === "ordre");
  assert.ok(typo && typo.kind === "typo" && typo.context, "ordre is a typo with a context");
});

test("inferred mentions never change the exact ones; a form dismissed is left out", async () => {
  const c = await folder();
  const before = c.exactMatches("Accounts Receivable").map((r) => r.doc);
  const ctx = { terms: TERMS, columns: columnIndex(c.docs) };
  assert.ok(inferredOf(TERMS[0], c, ctx).some((m) => m.key === "ar"));
  assert.deepEqual(c.exactMatches("Accounts Receivable").map((r) => r.doc), before);
  assert.ok(!inferredOf(TERMS[0], c, { ...ctx, dismissed: new Set(["ar"]) }).some((m) => m.key === "ar"));
  /* once a synonym, the form is the term's exact name and no longer inferred */
  const withAr = TERMS.map((t) => (t.id === 0 ? { ...t, synonyms: ["AR"] } : t));
  assert.ok(!inferredMentions(withAr[0], c, { terms: withAr, columns: ctx.columns }).some((m) => m.key === "ar"));
});

test("a column header abbreviating a name, among its subject's columns, is inferred with its table as context", async () => {
  const c = new Corpus();
  const table = { columns: [{ name: "INV_NO", type: "text" }, { name: "Invoice", type: "text" }, { name: "Payment Terms", type: "text" }, { name: "ACCT_RCVBL", type: "number" }], rows: [["1", "I-1", "30 days", 10], ["2", "I-2", "60 days", 20]] };
  const d = doc("ledger.csv", "INV_NO Invoice Payment Terms ACCT_RCVBL", [table]);
  c.add(d, termsOf(d.text));
  c.setDictionary(TERMS, { space: false });
  await c.build();
  const found = inferredMentions(TERMS[0], c, { terms: TERMS, columns: columnIndex(c.docs) });
  const col = found.find((m) => m.key === "acctrcvbl");
  assert.ok(col, "ACCT_RCVBL is put forward");
  assert.ok(col.places.some((p) => p.header === "ACCT_RCVBL" && p.column === 1), "its siblings are all of the subject");
});
