// SPDX-License-Identifier: Apache-2.0
// 용어 사전 › 표준 단어: the business vocabulary of the company's column names (고객 = CUST, 번호 = NO), learned from the
// schema's names and descriptions (domain/meta's learnWords), and the words a person gives, which win. A word is added
// or corrected here; a given one is taken off; the list is saved as CSV.

import { esc } from "../app/index.js";

/** The page. */
export function wordsHtml(app) {
  const words = app.metaWords || [];
  const given = words.filter((w) => w.from === "given").length;
  let html = `<div class="tbar1"><h2>${esc(app.t("words.title"))}</h2><span class="grow"></span>${words.length ? `<button type="button" data-words-save>${esc(app.t("words.save"))}</button>` : ""}</div><p class="thint">${esc(app.t("words.why"))}</p>`;
  html += `<form class="wadd" data-words-add><input name="word" class="gcolfind" placeholder="${esc(app.t("words.word"))}" aria-label="${esc(app.t("words.word"))}" autocomplete="off"><input name="abbr" class="gcolfind" placeholder="${esc(app.t("words.abbr"))}" aria-label="${esc(app.t("words.abbr"))}" autocomplete="off"><button type="submit" class="primary">${esc(app.t("words.add"))}</button></form>`;
  if (!words.length) return html + `<p class="tnone">${esc(app.t(app.schema ? "words.none" : "words.noSchema"))}</p>`;
  html += `<p class="tsub">${esc(app.t("words.count", { n: words.length, given }))}</p><div class="ttable"><table><thead><tr><th>${esc(app.t("words.word"))}</th><th>${esc(app.t("words.abbr"))}</th><th>${esc(app.t("words.from"))}</th><th>${esc(app.t("words.used"))}</th><th></th></tr></thead><tbody>` +
    words.map((w) => `<tr><td><b>${esc(w.word)}</b></td><td><code>${esc(w.abbr)}</code></td><td><span class="tsub">${esc(app.t("words.from." + w.from))}</span></td><td>${w.n}</td><td class="enacts"><button type="button" data-words-edit="${esc(w.abbr)}">${esc(app.t("entry.edit"))}</button>${w.from === "given" ? `<button type="button" data-words-remove="${esc(w.abbr)}">${esc(app.t("shape.remove"))}</button>` : ""}</td></tr>`).join("") +
    "</tbody></table></div>";
  return html;
}

/** The words given, as the CSV the registry keeps. */
export function wordsCsv(words) {
  const q = (v) => (/[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
  return "표준단어,영문약어\n" + words.map((w) => q(w.word) + "," + q(w.abbr)).join("\n") + "\n";
}
