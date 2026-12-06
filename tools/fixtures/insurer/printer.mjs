// SPDX-License-Identifier: Apache-2.0
// PDFs and images of Kestrelmoor's documents, printed by a real browser engine (Chromium, through the Playwright the
// repository tests with), so that they look as a company's print and scans do: A4 pages with the letterhead, a running
// header and page numbers; images as a scanner or a screenshot leaves them.
// - `printer()` starts one browser for a run; its `pdf(html, o)` and `image(html, o)` lay out a page of HTML.
// - `page(title, bodyHtml, o)` wraps a document's body in the house style; `o.lang: "ko"` sets it in Korean, the
//   letterhead's lines in Korean and the text in a Korean typeface (Apple SD Gothic Neo on macOS, then Noto Sans KR,
//   Malgun Gothic and Nanum Gothic), as `printer({ lang: "ko" })` does for the running header and footer.

import { chromium } from "playwright";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const STYLE = `
@page { size: A4; margin: 22mm 18mm 20mm 18mm; }
* { box-sizing: border-box; }
body { font: 10.5pt/1.45 "Helvetica Neue", Arial, sans-serif; color: #1d1d1f; margin: 0; }
.letterhead { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #1F3864; padding-bottom: 8px; margin-bottom: 18px; }
.brand { font: 700 17pt/1 Georgia, "Times New Roman", serif; color: #1F3864; letter-spacing: .3px; }
.brand small { display: block; font: 8pt Arial, sans-serif; color: #555; margin-top: 4px; letter-spacing: 0; }
.addr { font-size: 8pt; color: #555; text-align: right; line-height: 1.35; }
h1 { font-size: 16pt; color: #1F3864; margin: 6px 0 10px; }
h2 { font-size: 12.5pt; color: #2E5395; margin: 18px 0 6px; }
h3 { font-size: 11pt; color: #333; margin: 14px 0 4px; }
p { margin: 0 0 8px; }
.meta { color: #555; font-size: 9pt; margin-bottom: 14px; }
table { border-collapse: collapse; width: 100%; margin: 6px 0 12px; font-size: 9pt; page-break-inside: auto; }
th, td { border: 1px solid #b7c3d0; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #DCE6F0; }
td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; }
ul, ol { margin: 0 0 8px 18px; padding: 0; }
.box { border: 1px solid #b7c3d0; padding: 8px 10px; margin: 8px 0; background: #f7f9fb; }
.small { font-size: 8.5pt; color: #555; }
.sig { margin-top: 28px; }
`;

/* Korean: a CJK typeface first for Hangul, the Latin faces kept for names and figures; Korean wraps by word */
export const KOREAN_FONTS = `"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "Nanum Gothic"`;
const STYLE_KO = `body { font-family: "Helvetica Neue", Arial, ${KOREAN_FONTS}, sans-serif; word-break: keep-all; line-height: 1.6; }
.brand small, .addr { font-family: Arial, ${KOREAN_FONTS}, sans-serif; }`;

/** A document's HTML in the house style: the letterhead, its title, a line of who and when, its body. */
export function page(title, body, o = {}) {
  const ko = o.lang === "ko";
  const regulated = ko ? "아일랜드 중앙은행 감독 대상(C418772)" : "Regulated by the Central Bank of Ireland (C418772)";
  const head = o.letterhead === false ? "" : `<div class="letterhead"><div class="brand">Kestrelmoor Insurance<small>Kestrelmoor Insurance DAC${o.branch ? ` · ${esc(o.branch)}` : ""}</small></div><div class="addr">${o.branch ? "Maaskade 211, 3071 Rotterdam, Netherlands" : "4 Gannet Quay, Dublin 2, Ireland"}<br>kestrelmoor.example<br>${regulated}</div></div>`;
  return `<!doctype html><html lang="${ko ? "ko-KR" : "en-IE"}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}${ko ? STYLE_KO : ""}${o.css || ""}</style></head><body>${head}${o.noTitle ? "" : `<h1>${esc(title)}</h1>`}${o.meta ? `<div class="meta">${esc(o.meta)}</div>` : ""}${body}</body></html>`;
}

/** One browser for a run of prints; closed by `close()`. `lang: "ko"` prints the running header and footer in Korean. */
export async function printer({ lang = "en" } = {}) {
  const ko = lang === "ko", font = ko ? `font:7pt Arial,${KOREAN_FONTS.replace(/"/g, "'")}` : "font:7pt Arial";
  const browser = await chromium.launch();
  const context = await browser.newContext({ locale: ko ? "ko-KR" : "en-IE", deviceScaleFactor: 1 });
  const tab = await context.newPage();
  return {
    /** A PDF of the HTML: A4, the document's title and page numbers in the margins. */
    async pdf(html, o = {}) {
      await tab.setContent(html, { waitUntil: "load" });
      return tab.pdf({ format: "A4", printBackground: true, displayHeaderFooter: true, margin: { top: "22mm", bottom: "20mm", left: "18mm", right: "18mm" },
        headerTemplate: `<div style="${font};color:#777;width:100%;padding:0 18mm;display:flex;justify-content:space-between"><span>Kestrelmoor Insurance DAC</span><span>${esc(o.classification || (ko ? "사내한정" : "Internal"))}</span></div>`,
        footerTemplate: `<div style="${font};color:#777;width:100%;padding:0 18mm;display:flex;justify-content:space-between"><span>${esc(o.footer || "")}</span><span>${ko ? '<span class="pageNumber"></span> / <span class="totalPages"></span>' : 'Page <span class="pageNumber"></span> of <span class="totalPages"></span>'}</span></div>` });
    },
    /** An image of the HTML at A4-ish width: a scan (grey, a slight skew, JPEG) or a screenshot (PNG). */
    async image(html, o = {}) {
      const width = o.width || 1240, height = o.height || 1754;
      await tab.setViewportSize({ width, height });
      const scan = o.scan ? `<style>html{background:#e9e7e1}body{transform:rotate(${o.skew ?? 0.35}deg);transform-origin:50% 0;filter:grayscale(1) contrast(1.08) brightness(.97);background:#fbfaf6;margin:40px;padding:48px 56px;box-shadow:0 0 0 1px #d7d4cc;min-height:${height - 120}px}</style>` : "";
      await tab.setContent(html.replace("</head>", scan + "</head>"), { waitUntil: "load" });
      const shot = await tab.screenshot({ type: o.scan ? "jpeg" : "png", quality: o.scan ? 82 : undefined, fullPage: !o.scan, clip: o.scan ? { x: 0, y: 0, width, height } : undefined });
      await tab.setViewportSize({ width: 1280, height: 800 });
      return shot;
    },
    close: () => browser.close(),
  };
}
