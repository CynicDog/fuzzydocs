// SPDX-License-Identifier: Apache-2.0
// How long the page takes over a large folder: writes N documents (default 3,000; see corpus.mjs), opens the folder
// in the built page in each browser chosen, and prints how long reading, relating and the layout took, and whether the
// page answered a click while it worked.
//
//   node tests/bench/scale.mjs [--docs 3000] [--browsers chromium,webkit]
import { rmSync } from "node:fs";
import { browsersChosen, launch, openPage } from "../browser/launcher.mjs";
import { docsWanted, writeBenchFolder } from "./corpus.mjs";

const { dir, folder } = writeBenchFolder(docsWanted());
try {
  for (const name of browsersChosen()) {
    const browser = await launch(name);
    const { page, context } = await openPage(browser);
    await page.evaluate(() => {
      globalThis.BENCH = { t0: 0, read: 0, related: 0, laid: 0, longestGap: 0, last: 0 };
      FUZZYDOCS.app.on("busy", (b) => { if (b && !BENCH.t0) BENCH.t0 = performance.now(); });
      FUZZYDOCS.app.on("corpus", () => { BENCH.related = performance.now() - BENCH.t0; });
      /* the longest time the page went without a frame: how long it stopped answering */
      const beat = (now) => { if (BENCH.last && BENCH.t0) BENCH.longestGap = Math.max(BENCH.longestGap, now - BENCH.last); BENCH.last = now; requestAnimationFrame(beat); };
      requestAnimationFrame(beat);
    });
    await page.setInputFiles("#picker", folder);
    await page.waitForFunction(() => FUZZYDOCS.app.corpus, null, { timeout: 600000 });
    await page.waitForFunction(() => { const L = FUZZYDOCS.graph.layout(); return L && L.alpha < 0.01; }, null, { timeout: 600000 });
    const r = await page.evaluate(() => ({ docs: FUZZYDOCS.app.corpus.docs.length, edges: FUZZYDOCS.app.corpus.edges.length, terms: FUZZYDOCS.app.corpus.index.df.size, related: BENCH.related, laid: performance.now() - BENCH.t0, gap: BENCH.longestGap }));
    console.log(`${name}: ${r.docs} documents, ${r.terms} terms, ${r.edges} edges; read and related in ${(r.related / 1000).toFixed(1)} s, laid out by ${(r.laid / 1000).toFixed(1)} s; longest frame gap ${Math.round(r.gap)} ms`);
    await context.close();
    await browser.close();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
