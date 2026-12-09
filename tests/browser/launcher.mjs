// SPDX-License-Identifier: Apache-2.0
// Which browsers the browser suites run in, after paris-parquet's tests/browser/launcher.mjs (PROVENANCE.md):
// `--browsers chromium,webkit` or FUZZYDOCS_BROWSERS, Chromium and WebKit by default. Each suite gets a fresh page of
// the built index.html opened from file://, in the language asked, and fails on any error the page throws.
import path from "node:path";
import { fileURLToPath } from "node:url";
import playwright from "playwright";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const PAGE_URL = "file://" + path.join(ROOT, "index.html");
export const SAMPLE_DIR = path.join(ROOT, "fixtures", "insurer", "testdrive");
const KNOWN = ["chromium", "webkit", "firefox"];

/** The browsers named on the command line or in the environment. */
export function browsersChosen(argv = process.argv) {
  const at = argv.indexOf("--browsers");
  const raw = (at >= 0 ? argv[at + 1] : null) || process.env.FUZZYDOCS_BROWSERS || "chromium,webkit";
  const names = raw.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const unknown = names.filter((n) => !KNOWN.includes(n));
  if (unknown.length) throw new Error("unknown browser " + unknown.join(",") + ": choose from " + KNOWN.join(", "));
  return names;
}

/**
 * A page of index.html in a browser, with its errors collected.
 * @param {import("playwright").Browser} browser
 * @param {{ locale?: string, width?: number, height?: number }} [o]
 */
export async function openPage(browser, o = {}) {
  const context = await browser.newContext({ locale: o.locale || "en-US", viewport: { width: o.width || 1280, height: o.height || 800 } });
  /* IT 메타's sections, folded until opened, open for the suites that click them; `asShipped` keeps the page's own default */
  if (!o.asShipped) await context.addInitScript(() => { try { if (localStorage.getItem("fuzzydocs-dict-fold-gov") === null) localStorage.setItem("fuzzydocs-dict-fold-gov", "open"); } catch (_e) { /* file:// may refuse storage */ } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(PAGE_URL);
  return { page, context, errors };
}

/** Opens the test drive through the folder input, and waits until it is read and related; then, unless `home`,
 * opens the graph, as a person clicking Graph would. */
export async function openSample(page, o = {}) {
  /* the CI runner's WebKit now and then stalls handing a folder to the input: the page is loaded again, once */
  try {
    await page.setInputFiles("#picker", SAMPLE_DIR, { timeout: 20000 });
  } catch (e) {
    if (!/Timeout/.test(String(e && e.message))) throw e;
    await page.reload();
    await page.setInputFiles("#picker", SAMPLE_DIR);
  }
  await page.waitForFunction(() => globalThis.FUZZYDOCS.app.corpus && globalThis.FUZZYDOCS.app.corpus.docs.length > 0, null, { timeout: 20000 });
  if (!o.home) await page.click('#navbar button[data-view="graph"]');
}

export async function launch(name) {
  return playwright[name].launch();
}
