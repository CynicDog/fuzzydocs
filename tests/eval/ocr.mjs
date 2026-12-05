// SPDX-License-Identifier: Apache-2.0
// The OCR evaluation (#58): sentences in Korean and English drawn as images (18 and 28 pixels, sans serif and serif),
// read by the page's own OCR, and the words right counted before and after misreads are corrected toward known words:
// - with the dictionary alone (some of the sentences' words are its terms);
// - with the folder's other documents too (a text file holding the same words in other sentences).
// Word accuracy is the share of the sentences' words read right (as a multiset: order aside, case aside).
//   node tests/eval/ocr.mjs            (Chromium; --webkit for WebKit)
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, webkit } from "playwright";

const SENTENCES = [
  "Quarterly revenue grew in the third quarter", "The delivery schedule for the new release", "Customer complaints fell after the support update",
  "Budget approval is needed before the contract renewal", "Security audit found two access problems", "Hiring plan for backend engineers",
  "Warehouse inventory and freight delays", "Marketing campaign conversion improved", "Server outage recovery took two hours", "Supplier quote for the purchase order",
  "3분기 매출이 목표를 넘었다", "고객 만족도 조사 결과를 공유한다", "예산 집행률은 지난 분기보다 높다", "보안 점검에서 권한 문제가 나왔다", "채용 면접 일정을 다시 잡는다",
  "물류 창고 재고가 부족하다", "교육 과정 이수 현황을 정리한다", "계약 갱신 조건을 협상한다", "제품 출시 일정이 늦어졌다", "장애 복구 보고서를 작성한다",
];
const DICTIONARY = ["revenue", "delivery", "release", "customer", "budget", "contract", "security", "audit", "inventory", "campaign", "outage", "supplier", "매출", "고객", "만족도", "예산", "집행률", "보안", "채용", "면접", "물류", "재고", "교육", "계약", "갱신", "제품", "출시", "장애", "복구", "보고서"];
const wordsOf = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
const accuracy = (truth, read) => {
  const have = new Map();
  for (const w of read) have.set(w, (have.get(w) || 0) + 1);
  let right = 0;
  for (const w of truth) { const k = have.get(w) || 0; if (k) { right++; have.set(w, k - 1); } }
  return right / truth.length;
};

export async function evaluateOcr(o = {}) {
  const browser = await (o.webkit ? webkit : chromium).launch();
  const page = await browser.newPage();
  await page.goto("file://" + path.join(import.meta.dirname, "../../index.html"));
  /* each sentence drawn four ways */
  const shots = await page.evaluate((sentences) => sentences.flatMap((s, i) => [[18, "sans-serif"], [28, "sans-serif"], [18, "serif"], [28, "serif"]].map(([px, font], k) => {
    const c = document.createElement("canvas"), x = c.getContext("2d");
    x.font = `${px}px ${font}`;
    c.width = Math.ceil(x.measureText(s).width) + 40; c.height = px * 2 + 20;
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.fillStyle = "#111"; x.font = `${px}px ${font}`; x.fillText(s, 20, px + 12);
    return { name: `s${i}-${k}.png`, sentence: i, data: c.toDataURL("image/png").split(",")[1] };
  })), SENTENCES);
  const out = {};
  for (const withFolder of [false, true]) {
    const dir = path.join(mkdtempSync(path.join(tmpdir(), "fuzzydocs-ocr-eval-")), "shots");
    mkdirSync(dir);
    for (const s of shots) writeFileSync(path.join(dir, s.name), Buffer.from(s.data, "base64"));
    /* the folder's other documents: the same words, in other sentences (the sentences reversed, word by word) */
    if (withFolder) writeFileSync(path.join(dir, "notes.txt"), SENTENCES.map((s) => s.split(" ").reverse().join(" ")).join("\n\n"));
    await page.reload();
    await page.setInputFiles("#picker", dir);
    await page.waitForFunction((n) => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length === n, shots.length + (withFolder ? 1 : 0), { timeout: 300000 });
    /* the dictionary in use */
    await page.evaluate((names) => { FUZZYDOCS.app.state.glossary = { terms: names.map((n, id) => ({ id, name: n, korean: "", synonyms: [], path: ["eval"], formula: "", type: "", about: "" })), categories: 1 }; FUZZYDOCS.app.emit("glossary", FUZZYDOCS.app.state.glossary); }, DICTIONARY);
    for (const reach of [0, 0.5, 1, 1.5]) {
      await page.evaluate((r) => FUZZYDOCS.app.actions.set("ocrfix", r), reach);
      const read = await page.evaluate(() => FUZZYDOCS.app.corpus.docs.filter((d) => d.family === "image").map((d) => ({ name: d.name, before: (d.ocr ? d.ocr.original : d.blocks.map((b) => b.text)).join(" "), after: d.blocks.map((b) => b.text).join(" "), fixes: d.ocr && d.ocr.fixes ? d.ocr.fixes.map((f) => f.from) : [] })));
      let before = 0, after = 0, fixes = 0, wrong = 0;
      for (const r of read) {
        const truth = wordsOf(SENTENCES[shots.find((s) => s.name === r.name).sentence]);
        before += accuracy(truth, wordsOf(r.before));
        after += accuracy(truth, wordsOf(r.after));
        fixes += r.fixes.length;
        /* a word read right, then "corrected": a correction that does harm */
        wrong += r.fixes.filter((f) => wordsOf(f).every((w) => truth.includes(w))).length;
      }
      out[`${withFolder ? "dictionary and folder" : "dictionary alone"}, reach ${reach}`] = { before: before / read.length, after: after / read.length, fixes, wrong };
    }
    rmSync(path.dirname(dir), { recursive: true, force: true });
  }
  await browser.close();
  return { images: shots.length, results: out };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await evaluateOcr({ webkit: process.argv.includes("--webkit") });
  console.log(`${r.images} images; word accuracy, as read → corrected`);
  for (const [k, v] of Object.entries(r.results)) console.log(`  ${k.padEnd(34)} ${v.before.toFixed(3)} → ${v.after.toFixed(3)}  (${v.fixes} corrections, ${v.wrong} of words read right)`);
}
