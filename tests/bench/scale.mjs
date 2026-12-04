// SPDX-License-Identifier: Apache-2.0
// How long the page takes over a large folder: writes N documents (default 3,000: Word, Excel, PowerPoint, Markdown
// and CSV in equal parts, each drawing its words from one of 40 topics, so related documents exist, and from a long
// tail of 20,000 words by Zipf's law, as real text does), opens the folder
// in the built page in each browser chosen, and prints how long reading, relating and the layout took, and whether the
// page answered a click while it worked.
//
//   node tests/bench/scale.mjs [--docs 3000] [--browsers chromium,webkit]
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { docx, pptx, writeFolder, xlsx } from "../../tools/fixtures/make.mjs";
import { browsersChosen, launch, openPage } from "../browser/launcher.mjs";

const at = process.argv.indexOf("--docs");
const N = at >= 0 ? Number(process.argv[at + 1]) : 3000;
const WORDS = "budget revenue quarter sales customer account onboarding hiring interview candidate engineer analyst contract supplier invoice payment shipping warehouse inventory forecast marketing campaign brand launch product roadmap release incident outage security audit compliance policy training onboarding vendor travel expense laptop office lease 예산 매출 분기 고객 계약 채용 면접 보안 감사 정책 교육 출장 비용 재고 물류 마케팅 출시 제품 일정 회의 보고 실적 목표 위험 개선".split(" ");
/* a seeded generator, so a run writes the same folder */
let seed = 42;
const rnd = () => {
  /* mulberry32: 32-bit arithmetic throughout, so no product loses digits in a double */
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/* a long tail, as real text has: 20,000 made-up words drawn by Zipf's law, the k-th about 1/k as often as the first */
const SYL = "ka ke ki ko ku ra re ri ro ru ma me mi mo mu ta te ti to tu na ne ni no nu sa se si so su la le li lo lu".split(" ");
const TAIL = Array.from({ length: 20000 }, (_v, k) => SYL[k % 35] + SYL[Math.floor(k / 35) % 35] + SYL[Math.floor(k / 1225) % 35]);
const H = TAIL.reduce((h, _w, k) => h + 1 / (k + 1), 0);
const zipf = () => {
  let u = rnd() * H, k = 0;
  for (; k < TAIL.length - 1; k++) {
    u -= 1 / (k + 1);
    if (u <= 0) break;
  }
  return TAIL[k];
};
const topicWords = (t) => Array.from({ length: 6 }, (_v, i) => WORDS[(t * 7 + i * 13) % WORDS.length]);
const sentence = (t) => Array.from({ length: 12 }, () => { const u = rnd(); return u < 0.35 ? topicWords(t)[Math.floor(rnd() * 6)] : u < 0.45 ? WORDS[Math.floor(rnd() * WORDS.length)] : zipf(); }).join(" ") + ".";

const docs = [];
for (let i = 0; i < N; i++) {
  const t = i % 40, kind = i % 5, dir = "team" + (t % 8) + "/" + (kind === 0 ? "docs" : "files");
  const title = topicWords(t).slice(0, 2).join(" ") + " " + i;
  if (kind === 0) docs.push([`${dir}/${title}.docx`, () => docx([["h1", title], ...Array.from({ length: 8 }, () => ["p", sentence(t)])], { title, creator: "bench" })]);
  else if (kind === 1) docs.push([`${dir}/${title}.xlsx`, () => xlsx([["Sheet1", [["item", "note", "amount"], ...Array.from({ length: 20 }, (_v, r) => [topicWords(t)[r % 6], sentence(t), r * 10])]]], { title, creator: "bench" })]);
  else if (kind === 2) docs.push([`${dir}/${title}.pptx`, () => pptx(Array.from({ length: 4 }, (_v, s) => ({ title: title + " " + s, bullets: [sentence(t), sentence(t)], notes: sentence(t) })), { title, creator: "bench" })]);
  else if (kind === 3) docs.push([`${dir}/${title}.md`, () => Buffer.from(`# ${title}\n\n${Array.from({ length: 6 }, () => sentence(t)).join("\n\n")}\n`)]);
  else docs.push([`${dir}/${title}.csv`, () => Buffer.from("word,note\n" + Array.from({ length: 30 }, () => `${topicWords(t)[Math.floor(rnd() * 6)]},"${sentence(t)}"`).join("\n") + "\n")]);
}
const dir = mkdtempSync(path.join(tmpdir(), "fuzzydocs-bench-"));
const folder = path.join(dir, "bench");
writeFolder(folder, docs);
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
    /* SQL: the first run evaluates the front-end and builds the catalog; the next ones only run */
    const q = await page.evaluate(async () => {
      const t0 = performance.now();
      await FUZZYDOCS.app.actions.sql("SELECT count(*) FROM documents");
      const first = performance.now() - t0;
      const t1 = performance.now();
      const run = await FUZZYDOCS.app.actions.sql("SELECT family, count(*), sum(size) FROM documents GROUP BY family");
      const t2 = performance.now();
      await FUZZYDOCS.app.actions.sql("SELECT count(*) FROM cells");
      return { first, groupBy: t2 - t1, cells: performance.now() - t2, ok: run.statements.at(-1).status };
    });
    console.log(`${name}: ${r.docs} documents, ${r.terms} terms, ${r.edges} edges; read and related in ${(r.related / 1000).toFixed(1)} s, laid out by ${(r.laid / 1000).toFixed(1)} s; longest frame gap ${Math.round(r.gap)} ms`);
    console.log(`${name}: first SQL ${Math.round(q.first)} ms (front-end and catalog), a GROUP BY ${Math.round(q.groupBy)} ms, cells made and counted ${Math.round(q.cells)} ms (${q.ok})`);
    await context.close();
    await browser.close();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
