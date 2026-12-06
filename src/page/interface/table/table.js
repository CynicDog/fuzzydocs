// SPDX-License-Identifier: Apache-2.0
// The page's tables, one behaviour everywhere:
// - a page at a time (10, 25, 50 or 100 rows), the page numbers below it (the first, the last, two either side of this
//   one, … between, ‹ and ›);
// - a header clicked sorts by its column: descending, then ascending, then as the rows came, an arrow saying which;
// - one box above finds the rows holding what is typed in any column;
// - each column filtered from a small button in its header, which opens a popover: the values to tick where the column
//   has few, else a box for the text its cells hold. The button is marked while its filter is on; one button clears
//   them all.
// A table is written by tableHtml with an id. Its state (page, size, sort, search, filters) is kept by that id while
// the page is drawn again, as after a row is edited or deleted; it starts again when the table's `key` (what its rows
// are of, such as a term) changes. Sorting, paging and filtering draw only the table again, in place: a box keeps its
// focus and caret, and Hangul is composed in it. The page's own handlers never see those clicks.

import { esc } from "../app/index.js";

export const TABLE_SIZES = [10, 25, 50, 100];
/* a column of this many distinct values or fewer is filtered by ticking them; one of more, by its text */
const TABLE_CHOICES = 12;
/* the toolbar (the box, the count) and the filters' buttons are shown on a table of more rows than this */
const TABLE_SMALL = 5;

/* each table's state, and what it was last drawn with (so it is drawn again in place), by its id */
const tableStates = new Map();
const tableDrawn = new Map();

const tableLow = (s) => String(s ?? "").toLowerCase();
const tableText = (c, r) => String(c.text ? c.text(r) : "");

/** A new table's state. */
export function tableState(per = TABLE_SIZES[0]) {
  return { page: 0, per, sort: null, q: "", filters: {}, open: null, key: undefined, revealed: undefined };
}

/** A header clicked: descending, then ascending, then not sorted. */
export function nextSort(sort, key) {
  if (!sort || sort.key !== key) return { key, dir: -1 };
  return sort.dir < 0 ? { key, dir: 1 } : null;
}

/** Whether a column's filter keeps anything out. */
const filterOn = (f) => !!f && (f.out ? f.out.length > 0 : String(f.text || "").trim() !== "");

/**
 * The rows a table shows, in order: found by its box, kept by its filters, sorted; and the page of them.
 * @param {{ cols: any[], rows: any[] }} spec
 * @param {ReturnType<typeof tableState>} st
 */
export function tableRows(spec, st, lang = "en") {
  const cols = spec.cols.filter((c) => c.text);
  const q = tableLow(st.q).trim();
  const want = cols.filter((c) => filterOn(st.filters[c.key])).map((c) => [c, st.filters[c.key]]);
  let list = spec.rows.filter((r) => {
    for (const [c, f] of want) {
      const v = tableText(c, r);
      if (f.out ? f.out.includes(v) : !tableLow(v).includes(tableLow(f.text).trim())) return false;
    }
    return !q || cols.some((c) => tableLow(tableText(c, r)).includes(q));
  });
  const by = st.sort && spec.cols.find((c) => c.key === st.sort.key);
  if (by) {
    const dir = st.sort.dir, value = by.num || ((r) => tableText(by, r));
    const keyed = list.map((r, i) => [r, value(r), i]);
    keyed.sort((a, b) => {
      const x = a[1], y = b[1];
      const d = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), lang, { numeric: true });
      return d ? d * dir : a[2] - b[2];
    });
    list = keyed.map((k) => k[0]);
  }
  const pages = Math.max(1, Math.ceil(list.length / st.per));
  if (spec.reveal && spec.reveal.key !== st.revealed) {
    st.revealed = spec.reveal.key;
    const at = list.findIndex(spec.reveal.test);
    if (at >= 0) st.page = Math.floor(at / st.per);
  }
  st.page = Math.min(Math.max(0, st.page), pages - 1);
  return { list, pages, page: st.page, rows: list.slice(st.page * st.per, (st.page + 1) * st.per) };
}

/** A column's distinct values, each with how many rows hold it, or null where there are too many to tick. */
function tableChoices(spec, c) {
  const n = new Map();
  for (const r of spec.rows) {
    const v = tableText(c, r);
    n.set(v, (n.get(v) || 0) + 1);
    if (n.size > TABLE_CHOICES) return null;
  }
  return n.size > 1 || (spec.st.filters[c.key] && spec.st.filters[c.key].out) ? [...n].sort((a, b) => a[0].localeCompare(b[0], spec.app.lang, { numeric: true })) : null;
}

const FUNNEL = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2 3h12l-4.6 5.4v4.4l-2.8 1.4V8.4z" fill="currentColor"/></svg>';

function tableHead(spec) {
  const { app, st } = spec, big = spec.rows.length > TABLE_SMALL;
  return `<tr>${spec.cols.map((c) => {
    const s = st.sort && st.sort.key === c.key ? st.sort.dir : 0;
    const sortable = c.sort !== false && !!(c.text || c.num) && spec.rows.length > 1, filterable = c.filter !== false && !!c.text && big;
    if (!sortable && !filterable) return `<th scope="col"${c.width ? ` style="width:${c.width}"` : ""}>${esc(c.label || "")}</th>`;
    const label = sortable
      ? `<button type="button" class="dt-sort" data-dt-sort="${esc(c.key)}" title="${esc(app.t("table.sortWhy"))}">${esc(c.label)}<span class="dt-arrow${s ? " on" : ""}" aria-hidden="true">${s < 0 ? "↓" : s > 0 ? "↑" : "↕"}</span></button>`
      : `<span>${esc(c.label)}</span>`;
    const on = filterOn(st.filters[c.key]);
    const funnel = filterable ? `<button type="button" class="dt-filt${on ? " on" : ""}" data-dt-filter="${esc(c.key)}" aria-haspopup="dialog" aria-expanded="${st.open === c.key}" aria-label="${esc(app.t(on ? "table.filterOn" : "table.filterOf", { col: c.label }))}" title="${esc(app.t(on ? "table.filterOn" : "table.filterOf", { col: c.label }))}">${FUNNEL}</button>` : "";
    return `<th scope="col"${s ? ` aria-sort="${s < 0 ? "descending" : "ascending"}"` : ""}${c.width ? ` style="width:${c.width}"` : ""}><span class="dt-th">${label}${funnel}</span></th>`;
  }).join("")}</tr>`;
}

function tableBody(spec, p) {
  const { app, cols } = spec;
  const cells = (r) => cols.map((c) => `<td${c.cls ? ` class="${c.cls}"` : ""}>${c.html ? c.html(r) : esc(tableText(c, r))}</td>`).join("");
  const rows = p.rows.map((r) => (spec.row ? spec.row(r, cells) : `<tr${spec.attrs ? spec.attrs(r) : ""}>${cells(r)}</tr>`)).join("");
  return (spec.lead || "") + (rows || (spec.lead ? "" : `<tr><td colspan="${cols.length}" class="tnone">${esc(app.t("table.noMatch"))}</td></tr>`));
}

function tablePager(spec, p) {
  const { app, st } = spec;
  if (spec.rows.length <= TABLE_SIZES[0]) return "";
  const nums = [];
  for (let n = 0; n < p.pages; n++) if (n === 0 || n === p.pages - 1 || Math.abs(n - p.page) <= 2) { if (nums.length && n - nums[nums.length - 1] > 1) nums.push(-1); nums.push(n); }
  const pages = p.pages > 1
    ? `<button type="button" data-dt-page="${p.page - 1}" ${p.page ? "" : "disabled"} aria-label="${esc(app.t("terms.prevPage"))}">‹</button>` +
      nums.map((n) => (n < 0 ? '<span class="dt-gap">…</span>' : `<button type="button" data-dt-page="${n}"${n === p.page ? ' aria-current="page" class="on"' : ""}>${n + 1}</button>`)).join("") +
      `<button type="button" data-dt-page="${p.page + 1}" ${p.page + 1 < p.pages ? "" : "disabled"} aria-label="${esc(app.t("terms.nextPage"))}">›</button>`
    : "";
  return `<nav class="dt-pages" aria-label="${esc(app.t("terms.pages"))}">${pages}</nav><span class="grow"></span>` +
    `<select class="dt-per" data-dt-per aria-label="${esc(app.t("terms.perPage"))}">${TABLE_SIZES.map((n) => `<option value="${n}"${n === st.per ? " selected" : ""}>${esc(app.t("terms.perPageN", { n }))}</option>`).join("")}</select>`;
}

/** The count of rows, and the button clearing the box and the filters while any is on. */
function tableCount(spec, p) {
  const { app, st } = spec, total = spec.rows.length;
  const any = st.q.trim() || Object.values(st.filters).some(filterOn);
  return `<span class="dt-n">${esc(p.list.length === total ? app.t("terms.rows", { n: total.toLocaleString(app.lang) }) : app.t("table.shown", { n: p.list.length.toLocaleString(app.lang), total: total.toLocaleString(app.lang) }))}</span>` +
    (any ? `<button type="button" class="dt-clear" data-dt-clear>${esc(app.t("table.clearAll"))}</button>` : "");
}

/** The popover of the column whose filter is open: its values to tick, or a box for its text. */
function tablePopover(spec) {
  const { app, st } = spec, c = st.open && spec.cols.find((x) => x.key === st.open);
  if (!c) return "";
  const f = st.filters[c.key] || {}, choices = tableChoices(spec, c);
  const body = choices
    ? `<div class="dt-pop-acts"><button type="button" data-dt-every="1">${esc(app.t("table.every"))}</button><button type="button" data-dt-every="0">${esc(app.t("table.nothing"))}</button></div>` +
      `<div class="dt-pop-list">${choices.map(([v, n], i) => `<label><input type="checkbox" data-dt-val="${i}"${(f.out || []).includes(v) ? "" : " checked"}><span>${v === "" ? `<i>${esc(app.t("table.blank"))}</i>` : esc(v)}</span><small>${n}</small></label>`).join("")}</div>`
    : `<input type="search" class="dt-ftext" data-dt-ftext value="${esc(f.text || "")}" placeholder="${esc(app.t("table.contains"))}" aria-label="${esc(app.t("table.filterOf", { col: c.label }))}" autocomplete="off" spellcheck="false">`;
  return `<div class="dt-pop" role="dialog" aria-label="${esc(app.t("table.filterOf", { col: c.label }))}" data-dt-pop="${esc(c.key)}"><b class="dt-pop-h">${esc(c.label)}</b>${body}` +
    `<div class="dt-pop-foot"><button type="button" data-dt-fclear>${esc(app.t("table.clear"))}</button><span class="grow"></span><button type="button" data-dt-fclose>${esc(app.t("table.close"))}</button></div></div>`;
}

function tableInner(spec) {
  const p = tableRows(spec, spec.st, spec.app.lang), big = spec.rows.length > TABLE_SMALL;
  const tools = big ? `<div class="dt-tools"><input type="search" class="dt-find" data-dt-find value="${esc(spec.st.q)}" placeholder="${esc(spec.app.t("table.find", { n: spec.rows.length.toLocaleString(spec.app.lang) }))}" aria-label="${esc(spec.app.t("table.find", { n: spec.rows.length.toLocaleString(spec.app.lang) }))}" autocomplete="off" spellcheck="false"><span class="dt-count">${tableCount(spec, p)}</span></div>` : "";
  return tools + `<div class="ttable${spec.cls ? " " + spec.cls : ""}"><table${spec.tableCls ? ` class="${spec.tableCls}"` : ""}>${spec.colgroup || ""}<thead>${tableHead(spec)}</thead><tbody>${tableBody(spec, p)}</tbody></table></div>` +
    `<div class="dt-foot">${tablePager(spec, p)}</div>` + tablePopover(spec);
}

/**
 * A table, sorted, found, filtered and paged in place.
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ id: string, key?: string, cols: { key: string, label: string, text?: (r: any) => string, html?: (r: any) => string,
 *   num?: (r: any) => number, sort?: boolean, filter?: boolean, cls?: string, width?: string }[], rows: any[],
 *   attrs?: (r: any) => string, row?: (r: any, cells: (r: any) => string) => string, lead?: string, cls?: string,
 *   tableCls?: string, colgroup?: string, per?: number, reveal?: { key: string, test: (r: any) => boolean } }} spec
 */
export function tableHtml(app, spec) {
  tableListen();
  let st = tableStates.get(spec.id);
  if (!st) {
    st = tableState(spec.per);
    tableStates.set(spec.id, st);
  }
  if (spec.key !== undefined && st.key !== spec.key) Object.assign(st, { page: 0, q: "", filters: {}, key: spec.key, revealed: undefined });
  st.open = null;
  tableRefocus(spec.id);
  const drawn = { ...spec, app, st };
  tableDrawn.set(spec.id, drawn);
  return `<div class="dt" data-dt="${esc(spec.id)}">${tableInner(drawn)}</div>`;
}

/** A table drawn again whole while its box was being typed in (the page drawn again for another reason): the new
    box given the focus and the caret, once the page is in place. */
function tableRefocus(id) {
  if (typeof document === "undefined") return;
  const a = document.activeElement, host = a && a.matches && a.matches("[data-dt-find]") && a.closest("[data-dt]");
  if (!host || host.dataset.dt !== id) return;
  const at = a.selectionStart;
  queueMicrotask(() => {
    const box = document.querySelector(`[data-dt="${CSS.escape(id)}"] [data-dt-find]`);
    if (!box || box === a) return;
    box.focus({ preventScroll: true });
    box.setSelectionRange(at, at);
  });
}

/** The table a node is in, with what it was drawn with; null when none. */
function tableAt(node) {
  const host = node && node.closest && node.closest("[data-dt]");
  const spec = host && tableDrawn.get(host.dataset.dt);
  return spec ? { host, spec } : null;
}

/** The table drawn again in place; its popover put under its button, and the focus put back where it was. */
function tableRedraw(host, spec, focus) {
  host.innerHTML = tableInner(spec);
  const pop = host.querySelector(".dt-pop");
  if (pop) {
    const btn = host.querySelector(`[data-dt-filter="${CSS.escape(spec.st.open)}"]`), hb = host.getBoundingClientRect();
    if (btn) {
      const b = btn.getBoundingClientRect(), w = pop.offsetWidth;
      pop.style.top = `${b.bottom - hb.top + 4}px`;
      pop.style.left = `${Math.max(0, Math.min(b.right - hb.left - w, host.clientWidth - w))}px`;
    }
  }
  const el = focus && host.querySelector(focus);
  if (el) { el.focus({ preventScroll: true }); if (el.setSelectionRange && el.type === "search") el.setSelectionRange(el.value.length, el.value.length); }
}

/** The rows, the pages and the count drawn again, the boxes left as they are (a box typed into keeps its focus). */
function tableRefresh(host, spec) {
  const p = tableRows(spec, spec.st, spec.app.lang);
  host.querySelector("tbody").innerHTML = tableBody(spec, p);
  host.querySelector(".dt-foot").innerHTML = tablePager(spec, p);
  const count = host.querySelector(".dt-count");
  if (count) count.innerHTML = tableCount(spec, p);
  for (const b of host.querySelectorAll("[data-dt-filter]")) b.classList.toggle("on", filterOn(spec.st.filters[b.dataset.dtFilter]));
}

let tableListening = false;
/* the tables' clicks, boxes and menus, heard once for the whole page, before the views' own handlers */
function tableListen() {
  if (tableListening || typeof document === "undefined") return;
  tableListening = true;
  document.addEventListener("click", (e) => {
    const at = tableAt(e.target);
    /* a click outside an open popover closes it */
    for (const [id, spec] of tableDrawn) {
      if (!spec.st.open || (at && at.spec === spec && e.target.closest(".dt-pop, [data-dt-filter]"))) continue;
      spec.st.open = null;
      const host = document.querySelector(`[data-dt="${CSS.escape(id)}"]`), pop = host && host.querySelector(".dt-pop");
      if (pop) pop.remove();
      for (const b of host ? host.querySelectorAll('[data-dt-filter][aria-expanded="true"]') : []) b.setAttribute("aria-expanded", "false");
    }
    if (!at) return;
    const { host, spec } = at, st = spec.st, b = e.target.closest("button");
    if (!b || !host.contains(b)) return;
    const d = b.dataset;
    let focus = null;
    if (d.dtSort !== undefined) { st.sort = nextSort(st.sort, d.dtSort); st.page = 0; focus = `[data-dt-sort="${CSS.escape(d.dtSort)}"]`; }
    else if (d.dtPage !== undefined) st.page = Number(d.dtPage);
    else if (d.dtFilter !== undefined) { st.open = st.open === d.dtFilter ? null : d.dtFilter; focus = st.open ? ".dt-pop input" : `[data-dt-filter="${CSS.escape(d.dtFilter)}"]`; }
    else if (d.dtEvery !== undefined) {
      const c = spec.cols.find((x) => x.key === st.open), choices = c && tableChoices(spec, c);
      if (choices) st.filters[c.key] = { out: d.dtEvery === "1" ? [] : choices.map((x) => x[0]) };
      st.page = 0;
      focus = `[data-dt-every="${d.dtEvery}"]`;
    } else if (d.dtFclear !== undefined) { delete st.filters[st.open]; st.page = 0; focus = ".dt-pop input"; }
    else if (d.dtFclose !== undefined) { focus = `[data-dt-filter="${CSS.escape(st.open)}"]`; st.open = null; }
    else if (d.dtClear !== undefined) { st.filters = {}; st.q = ""; st.page = 0; focus = "[data-dt-find]"; }
    else return;
    e.stopPropagation();
    tableRedraw(host, spec, focus);
  }, true);
  const typed = (e) => {
    const at = tableAt(e.target);
    if (!at || !e.target.matches("[data-dt-find], [data-dt-ftext]")) return false;
    e.stopPropagation();
    if (e.isComposing) return true;
    const { host, spec } = at;
    if (e.target.matches("[data-dt-find]")) spec.st.q = e.target.value;
    else spec.st.filters[spec.st.open] = { text: e.target.value };
    spec.st.page = 0;
    tableRefresh(host, spec);
    return true;
  };
  document.addEventListener("input", typed, true);
  document.addEventListener("compositionend", typed, true);
  document.addEventListener("change", (e) => {
    const at = tableAt(e.target);
    if (!at) return;
    const { host, spec } = at, st = spec.st, t = e.target;
    if (t.matches("[data-dt-per]")) { st.per = Number(t.value) || TABLE_SIZES[0]; st.page = 0; e.stopPropagation(); tableRedraw(host, spec, "[data-dt-per]"); return; }
    if (t.matches("[data-dt-val]")) {
      const c = spec.cols.find((x) => x.key === st.open), choices = c && tableChoices(spec, c);
      if (!choices) return;
      const v = choices[Number(t.dataset.dtVal)][0], out = new Set((st.filters[c.key] && st.filters[c.key].out) || []);
      if (t.checked) out.delete(v);
      else out.add(v);
      st.filters[c.key] = { out: [...out] };
      st.page = 0;
      e.stopPropagation();
      tableRedraw(host, spec, `[data-dt-val="${t.dataset.dtVal}"]`);
    }
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const at = tableAt(e.target);
    if (!at || !at.spec.st.open || !e.target.closest(".dt-pop")) return;
    e.stopPropagation();
    const key = at.spec.st.open;
    at.spec.st.open = null;
    tableRedraw(at.host, at.spec, `[data-dt-filter="${CSS.escape(key)}"]`);
  }, true);
}
