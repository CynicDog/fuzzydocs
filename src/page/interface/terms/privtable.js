// SPDX-License-Identifier: Apache-2.0
// 개인정보 현황's table of the personal data found in the folder's columns, sorted and filtered as a spreadsheet is:
// - a header clicked sorts by it (ascending, then descending, then not); headers clicked one after another sort by each
//   in turn, their order shown on them (multi-column sort);
// - under each header a box keeps the rows whose value in that column holds what is typed (all boxes at once);
// - a page at a time (./pager.js).
// Only the table is drawn again, never the page; a box keeps its focus and caret, and Hangul is composed in it.

import { esc } from "../app/index.js";
import { pageOf, pagerHtml } from "./pager.js";

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function privacyTable(app) {
  const st = { sorts: [], filters: {}, page: 0, per: 10 };
  /** @type {{ key: string, label: string, text: (r: any) => string, html: (r: any) => string }[]} */
  let cols = [];
  let rows = [];
  const low = (s) => String(s ?? "").toLowerCase();
  const shown = () => {
    const want = cols.filter((c) => String(st.filters[c.key] || "").trim()).map((c) => [c, low(st.filters[c.key]).trim()]);
    const list = want.length ? rows.filter((r) => want.every(([c, q]) => low(c.text(r)).includes(q))) : [...rows];
    if (st.sorts.length) {
      const by = st.sorts.map((s) => [cols.find((c) => c.key === s.key), s.dir]).filter(([c]) => c);
      list.sort((a, b) => { for (const [c, dir] of by) { const d = String(c.text(a)).localeCompare(String(c.text(b)), app.lang, { numeric: true }); if (d) return d * dir; } return 0; });
    }
    return list;
  };
  const head = () => `<tr>${cols.map((c) => {
    const i = st.sorts.findIndex((s) => s.key === c.key), s = st.sorts[i];
    const mark = s ? `<span class="gpsort">${s.dir > 0 ? "↑" : "↓"}${st.sorts.length > 1 ? i + 1 : ""}</span>` : "";
    return `<th scope="col"${s ? ` aria-sort="${s.dir > 0 ? "ascending" : "descending"}"` : ""}><button type="button" data-psort="${esc(c.key)}" title="${esc(app.t("gov.p.sortWhy"))}">${esc(c.label)}${mark}</button></th>`;
  }).join("")}</tr><tr class="gpfilter">${cols.map((c) => `<th><input type="search" data-pfilter="${esc(c.key)}" value="${esc(st.filters[c.key] || "")}" placeholder="${esc(app.t("gov.p.filter"))}" aria-label="${esc(app.t("gov.p.filterOf", { col: c.label }))}" autocomplete="off" spellcheck="false"></th>`).join("")}</tr>`;
  const body = (p) => (p.rows.length ? p.rows.map((r) => `<tr>${cols.map((c) => `<td>${c.html(r)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${cols.length}" class="tnone">${esc(app.t("terms.noneFound"))}</td></tr>`);
  const foot = (list, p) => pagerHtml(app, { id: "priv", page: p.page, pages: p.pages, per: st.per, total: list.length });
  const parts = () => { const list = shown(), p = pageOf(list, st.page, st.per); st.page = p.page; return { list, p }; };
  const inner = () => { const { list, p } = parts(); return `<div class="ttable"><table class="gprivt"><thead>${head()}</thead><tbody>${body(p)}</tbody></table></div><div class="gpriv-foot">${foot(list, p)}</div>`; };
  return {
    /** The table for these rows and columns. */
    html(c, r) { cols = c; rows = r; return `<div class="gpriv" data-privtable>${inner()}</div>`; },
    /** A click in the table (a header, a pager): drawn again in place; true when it was the table's. */
    click(e, page) {
      const host = e.target.closest && e.target.closest("[data-privtable]");
      if (!host) return false;
      const s = e.target.closest("button[data-psort]");
      if (s) {
        const k = s.dataset.psort, at = st.sorts.findIndex((x) => x.key === k);
        if (at < 0) st.sorts.push({ key: k, dir: 1 });
        else if (st.sorts[at].dir > 0) st.sorts[at].dir = -1;
        else st.sorts.splice(at, 1);
        st.page = 0;
      } else if (page) {
        if (page.per !== undefined) { st.per = page.per; st.page = 0; } else st.page = page.page;
      } else return false;
      host.innerHTML = inner();
      return true;
    },
    /** A filter box typed into: the rows and the pages drawn again, the boxes left as they are. */
    input(e) {
      const box = e.target.closest && e.target.closest("input[data-pfilter]");
      if (!box) return false;
      if (e.isComposing) return true;
      st.filters[box.dataset.pfilter] = box.value;
      st.page = 0;
      const host = box.closest("[data-privtable]"), { list, p } = parts();
      host.querySelector("tbody").innerHTML = body(p);
      host.querySelector(".gpriv-foot").innerHTML = foot(list, p);
      return true;
    },
  };
}
