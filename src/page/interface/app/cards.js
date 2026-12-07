// SPDX-License-Identifier: Apache-2.0
// A document as a card: its type and size, its name, its folder and when it was changed, and, for a file that could
// not be read, why. No keywords: a document's heaviest words, four at a time, read as noise across a folder of cards
// (they are in the reader's Keywords tab). Home lists the folder's documents so; the reader shows the two ends of a
// link so.

import { dateText, esc, familyClass, folderOf, sizeText } from "./html.js";

/**
 * @param {ReturnType<import("./app.js").createApp>} app
 * @param {number} d
 * @returns {string} an <li>, for a <ul class="dcards">
 */
export function docCardHtml(app, d) {
  const c = app.corpus, doc = c.docs[d];
  const about = doc.unreadable ? `<div class="dwhy">${esc(app.t("why." + doc.unreadable.why, { ext: doc.ext, modern: doc.ext + "x" }))}</div>` : "";
  return `<li class="doccard${doc.unreadable ? " unread" : ""}${app.state.selected === d ? " on" : ""}" tabindex="0" data-doc="${d}" title="${esc(doc.path)}">` +
    `<div class="dtop2"><span class="dot ${familyClass(doc.family)}${doc.unreadable ? " hollow" : ""}"></span><span class="dtype">${esc(app.t("family." + doc.family))} ${esc(doc.ext)}</span><span class="grow"></span><span class="dmeta">${esc(sizeText(doc.size))}</span></div>` +
    `<div class="dname">${esc(doc.name)}</div><div class="dmeta">${esc(folderOf(doc.path) || app.state.folderName)}${doc.modified ? " · " + esc(dateText(doc.modified, app.lang)) : ""}</div>${about}</li>`;
}
