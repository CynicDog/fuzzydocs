// SPDX-License-Identifier: Apache-2.0
// A long list that is not a table, shown a part at a time: its first items, then a button that shows more of them
// (with how many are left), and one that folds the list back to its first items. Chips (documents, column names) are
// put in a rounded card, the buttons as chips at their end. How many are shown is kept by the list's id while the page
// is drawn again; it starts again when the list's `key` changes. Only the list is drawn again, in place.

import { esc } from "../app/index.js";

const moreStates = new Map();
const moreDrawn = new Map();

function moreInner(o) {
  const { app, items } = o, n = Math.min(items.length, o.st.n);
  const left = items.length - n;
  const add = left > 0 ? `<button type="button" class="dt-morebtn" data-more-add>${esc(app.t("more.more", { n: left.toLocaleString(app.lang) }))}</button>` : "";
  const less = n > o.first ? `<button type="button" class="dt-morebtn less" data-more-less>${esc(app.t("more.less"))}</button>` : "";
  return items.slice(0, n).join("") + (add || less ? (o.chips ? add + less : `<div class="dt-moreacts">${add}${less}</div>`) : "");
}

/**
 * A list shown a part at a time.
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ id: string, key?: string, items: string[], first?: number, step?: number, chips?: boolean, cls?: string }} o
 */
export function moreHtml(app, o) {
  moreListen();
  const first = o.first || 10;
  let st = moreStates.get(o.id);
  if (!st || (o.key !== undefined && st.key !== o.key)) {
    st = { n: first, key: o.key };
    moreStates.set(o.id, st);
  }
  const drawn = { ...o, app, first, step: o.step || first, st };
  moreDrawn.set(o.id, drawn);
  return `<div class="dt-more${o.chips ? " dt-chips" : ""}${o.cls ? " " + o.cls : ""}" data-more="${esc(o.id)}">${moreInner(drawn)}</div>`;
}

let moreListening = false;
function moreListen() {
  if (moreListening || typeof document === "undefined") return;
  moreListening = true;
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("button[data-more-add], button[data-more-less]");
    const host = b && b.closest("[data-more]"), o = host && moreDrawn.get(host.dataset.more);
    if (!o) return;
    e.stopPropagation();
    const adding = b.hasAttribute("data-more-add");
    o.st.n = adding ? o.st.n + o.step : o.first;
    host.innerHTML = moreInner(o);
    host.querySelector(adding ? "[data-more-add], [data-more-less]" : "[data-more-add]")?.focus({ preventScroll: true });
    if (!adding && host.getBoundingClientRect().top < 0) host.scrollIntoView({ block: "nearest" });
  }, true);
}
