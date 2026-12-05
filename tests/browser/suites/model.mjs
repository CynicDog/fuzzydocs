// SPDX-License-Identifier: Apache-2.0
// An embedding model picked in Settings › Model (#60): read in its worker, the folder embedded in the background with
// its progress shown, the nearest documents found by meaning, and the vectors kept: after a reload, the model picked
// again embeds nothing anew. Runs when FUZZYDOCS_MODEL names the model's folder (multilingual-e5-small); the model is
// not in the repository.
import assert from "node:assert/strict";
import { openPage, openSample } from "../launcher.mjs";

const dir = process.env.FUZZYDOCS_MODEL;

export const tests = dir ? [
  ["the embedding model: picked in Settings, the folder embedded, Ask by meaning, the vectors kept across a reload", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    const pick = async () => {
      await page.click("#setbtn");
      const chooser = page.waitForEvent("filechooser");
      await page.click("#setbody button[data-model-open]");
      await (await chooser).setFiles(dir);
      await page.click("#setclose");
      await page.waitForFunction(() => { const m = FUZZYDOCS.app.model; return m.state === "ready" && m.total > 0 && m.done === m.total; }, null, { timeout: 600000 });
    };
    await pick();
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.model.dims), 384);
    assert.equal(await page.textContent("#modelbadge"), "Model");
    const near = await page.evaluate(async () => { const qv = await FUZZYDOCS.app.actions.embedQuery("hiring interviews for engineers"); return FUZZYDOCS.app.corpus.nearestByVectors(qv, 3).map((r) => FUZZYDOCS.app.corpus.docs[r.doc].name); });
    assert.ok(near.includes("interview-notes.txt"), near.join());
    await page.evaluate(() => FUZZYDOCS.kept.saved());
    await page.reload();
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.state.kept, null, { timeout: 30000 });
    const t0 = Date.now();
    await pick();
    assert.ok(Date.now() - t0 < 60000);
    assert.deepEqual(errors, []);
    await context.close();
  }],
] : [];
