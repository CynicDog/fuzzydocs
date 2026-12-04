// SPDX-License-Identifier: Apache-2.0
// How smooth the graph is over a large folder: writes N documents (default 3,000; see corpus.mjs), opens them, and in
// each shape measures how long one frame takes to draw (the median and the slowest of 30), with nothing selected and
// with a document selected, and how long the page takes to answer a pointer moving over the graph (the hover test of
// nodes and links). A frame has 16 ms; a pointer move should cost a few.
//
//   node tests/bench/frames.mjs [--docs 3000] [--browsers chromium,webkit]
import { rmSync } from "node:fs";
import { browsersChosen, launch, openPage } from "../browser/launcher.mjs";
import { docsWanted, writeBenchFolder } from "./corpus.mjs";

const { dir, folder } = writeBenchFolder(docsWanted());
try {
  for (const name of browsersChosen()) {
    const browser = await launch(name);
    const { page, context } = await openPage(browser, { width: 1440, height: 900 });
    await page.setInputFiles("#picker", folder);
    await page.waitForFunction(() => FUZZYDOCS.app.corpus, null, { timeout: 600000 });
    await page.click('#navbar button[data-view="graph"]');
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 600000 });
    const facts = await page.evaluate(() => ({ docs: FUZZYDOCS.app.corpus.docs.length, edges: FUZZYDOCS.app.corpus.edges.length }));
    console.log(`${name}: ${facts.docs} documents, ${facts.edges} links`);
    for (const shape of ["network", "tree", "radial", "sunburst"]) {
      await page.evaluate((s) => FUZZYDOCS.graph.setShape(s), shape);
      await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 600000 });
      const r = await page.evaluate(() => {
        const g = FUZZYDOCS.graph, c = document.getElementById("graph"), box = c.getBoundingClientRect();
        const frames = () => { const t = []; for (let k = 0; k < 30; k++) t.push(g.drawTimed()); t.sort((a, b) => a - b); return [t[15], t[29]]; };
        const idle = frames();
        let hover = 0;
        for (let k = 0; k < 40; k++) {
          const ev = new PointerEvent("pointermove", { clientX: box.left + 40 + ((k * 97) % (box.width - 80)), clientY: box.top + 40 + ((k * 53) % (box.height - 80)), bubbles: true });
          const t0 = performance.now();
          c.dispatchEvent(ev);
          hover = Math.max(hover, performance.now() - t0);
        }
        const near = FUZZYDOCS.app.corpus.docs.map((_d, i) => i).sort((a, b) => FUZZYDOCS.app.corpus.neighbours(b).length - FUZZYDOCS.app.corpus.neighbours(a).length)[0];
        const t0 = performance.now();
        FUZZYDOCS.app.select(near);
        const select = performance.now() - t0;
        const lit = frames();
        FUZZYDOCS.app.select(-1);
        return { idle, lit, hover, select };
      });
      const f = (v) => v.toFixed(1);
      console.log(`  ${shape.padEnd(7)} frame ${f(r.idle[0])} ms (slowest ${f(r.idle[1])}), selected ${f(r.lit[0])} ms (slowest ${f(r.lit[1])}); a pointer move ${f(r.hover)} ms at most; selecting ${f(r.select)} ms`);
    }
    await context.close();
    await browser.close();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
