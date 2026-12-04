// SPDX-License-Identifier: Apache-2.0
// SQL in the page, from file://: the vendored engine and its front-end run over the opened folder's tables.
import assert from "node:assert/strict";
import { openPage, openSample } from "../launcher.mjs";

export const tests = [
  ["SQL runs in the page over the folder's documents", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page);
    const out = await page.evaluate(async () => {
      const run = await FUZZYDOCS.app.actions.sql("SELECT family, count(*) AS n FROM documents GROUP BY family ORDER BY n DESC, family");
      const st = run.statements.at(-1);
      return { status: st.status, columns: st.result.columns.map((c) => c.name), first: [st.result.columns[0].values[0], st.result.columns[1].values[0]], ms: run.ms };
    });
    assert.equal(out.status, "done");
    assert.deepEqual(out.columns, ["family", "n"]);
    assert.deepEqual(out.first, ["excel", 4]);
    assert.deepEqual(errors, []);
    await context.close();
  }],
];
