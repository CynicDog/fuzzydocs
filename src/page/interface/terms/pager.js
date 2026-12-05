// SPDX-License-Identifier: Apache-2.0
// A long table's pages, the same everywhere on the Terms page: the page numbers on the left (the first, the last, two
// either side of this one, … between, ‹ and ›), the rows and how many a page from a small menu on the right (10개씩 ▾:
// 10, 30, 50, 100, 전체). A table of 10 rows or fewer has none. Its buttons say which table they turn (data-pg).

import { esc } from "../app/index.js";

export const PAGE_SIZES = [10, 30, 50, 100, 0];

/** The page of a list shown: its rows, the page (kept within the pages there are) and how many pages. */
export function pageOf(list, page, per) {
  const pages = per ? Math.max(1, Math.ceil(list.length / per)) : 1, at = Math.min(Math.max(0, page), pages - 1);
  return { rows: per ? list.slice(at * per, (at + 1) * per) : list, page: at, pages };
}

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ id: string, page: number, pages: number, per: number, total: number }} o
 */
export function pagerHtml(app, o) {
  if (o.total <= PAGE_SIZES[0]) return "";
  const nums = [];
  for (let n = 0; n < o.pages; n++) if (n === 0 || n === o.pages - 1 || Math.abs(n - o.page) <= 2) { if (nums.length && n - nums[nums.length - 1] > 1) nums.push(-1); nums.push(n); }
  const perLabel = (n) => (n ? app.t("terms.perPageN", { n }) : app.t("terms.all"));
  const pages = o.pages > 1
    ? `<button type="button" data-pg-page="${o.page - 1}" ${o.page ? "" : "disabled"} aria-label="${esc(app.t("terms.prevPage"))}">‹</button>` +
      nums.map((n) => (n < 0 ? `<span class="tgap">…</span>` : `<button type="button" data-pg-page="${n}"${n === o.page ? ' aria-current="page" class="on"' : ""}>${n + 1}</button>`)).join("") +
      `<button type="button" data-pg-page="${o.page + 1}" ${o.page + 1 < o.pages ? "" : "disabled"} aria-label="${esc(app.t("terms.nextPage"))}">›</button>`
    : "";
  return `<div class="tcolpager" data-pg="${esc(o.id)}"><nav class="tpages" aria-label="${esc(app.t("terms.pages"))}">${pages}</nav><span class="grow"></span>` +
    `<span class="tsub">${esc(app.t("terms.rows", { n: o.total.toLocaleString(app.lang) }))}</span>` +
    `<details class="tdrop"><summary aria-label="${esc(app.t("terms.perPage"))}">${esc(perLabel(o.per))}</summary><div class="tdrop-menu" role="menu">${PAGE_SIZES.map((n) => `<button type="button" role="menuitemradio" aria-checked="${o.per === n}" data-pg-per="${n}">${esc(perLabel(n))}</button>`).join("")}</div></details></div>`;
}

/** A click on a pager: which table, and the page or the size asked for; null when it was not one. */
export function pagerClick(e) {
  const b = e.target.closest && e.target.closest("button[data-pg-page], button[data-pg-per]");
  const host = b && b.closest("[data-pg]");
  if (!host) return null;
  return b.dataset.pgPer !== undefined ? { id: host.dataset.pg, per: Number(b.dataset.pgPer) } : { id: host.dataset.pg, page: Number(b.dataset.pgPage) };
}
