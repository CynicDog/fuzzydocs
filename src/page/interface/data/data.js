// SPDX-License-Identifier: Apache-2.0
// Data: a table of the folder (a CSV, a sheet's table, a table found in a document, or any of the catalog's) as a grid
// in the manner of paris-parquet: each column with a card of what is in it (the least, the most and the mean and a
// histogram for numbers and dates; the commonest values for text; the share of true and false), a click on a bar or a
// value to keep only those rows, a click on a column's name to sort by it. Only the rows on screen are drawn.
//
// A column can be added, by dragging a column's name (or choosing it in the form under the grid's bar):
// - onto a column of another table: that table's values for each row's key are brought beside it;
// - onto Documents: a `mentioned_at` column says, for each value, which lines of the documents mention it
//   ("name:line"), each a link that opens the document with the value marked.
// The grid is always one SQL statement (application/tables/query.js), shown under its bar and taken to the SQL view
// by "Open in SQL".

import { addedNames, gridSql, mentionsOf } from "../../application/tables/index.js";
import { choiceOf, choicesHtml, esc } from "../app/index.js";

const ROW_H = 26, OVERSCAN = 12, FETCH = 5000, BINS = 12;

/** A result column's kind from the engine's type name. */
const kindOfType = (t) => (/int|double|numeric|decimal|real|float|bigint/i.test(t) ? "number" : /date|timestamp/i.test(t) ? "date" : /bool/i.test(t) ? "bool" : "text");

/** What a column holds, for its card: numbers' range, mean and histogram; text's commonest values; true and false. */
export function summary(values, kind) {
  const present = values.filter((v) => v !== null && v !== undefined && v !== "");
  const out = { kind, n: values.length, nulls: values.length - present.length };
  if (kind === "number" || kind === "date") {
    const nums = present.map((v) => (kind === "date" ? Date.parse(String(v)) : Number(v))).filter(Number.isFinite);
    if (!nums.length) return { ...out, empty: true };
    let lo = Infinity, hi = -Infinity, sum = 0;
    for (const x of nums) { lo = Math.min(lo, x); hi = Math.max(hi, x); sum += x; }
    const bins = new Array(BINS).fill(0), w = (hi - lo) / BINS || 1;
    for (const x of nums) bins[Math.min(BINS - 1, Math.floor((x - lo) / w))]++;
    return { ...out, lo, hi, mean: sum / nums.length, bins, width: w };
  }
  if (kind === "bool") return { ...out, t: present.filter((v) => v === true || v === "true").length, f: present.filter((v) => v === false || v === "false").length };
  const count = new Map();
  for (const v of present) count.set(String(v), (count.get(String(v)) || 0) + 1);
  return { ...out, distinct: count.size, top: [...count].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 5) };
}

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {HTMLElement} host
 */
export function mountData(app, host) {
  host.innerHTML =
    '<div class="dbar"><b id="dname"></b><span class="dcount" id="dcount"></span><span class="dchips" id="dchips"></span><span class="grow"></span>' +
    '<button type="button" id="daddbtn" aria-expanded="false"></button><button type="button" id="dsqlbtn"></button></div>' +
    '<details class="dsql"><summary id="dsqlsum"></summary><pre id="dsqltext"></pre></details>' +
    '<div class="dadd" id="dadd" hidden></div>' +
    '<div class="dproblem" id="dproblem"></div>' +
    '<div class="dscroll" id="dscroll" tabindex="0"><table class="dgrid" id="dgrid"></table></div>';
  const $ = (id) => host.querySelector("#" + id);
  const scroll = $("dscroll"), grid = $("dgrid"), add = $("dadd");
  /** @type {import("../../application/tables/query.js").GridState | null} */
  let state = null;
  let columns = [], values = [], n = 0, truncated = false, widths = [], kinds = [], cards = [], baseColumns = [];

  const entries = () => (app.actions.catalog ? app.actions.catalog() : []);
  const labelOf = (name) => {
    const e = entries().find((x) => x.name === name);
    if (!e || e.about !== "found") return name;
    const d = app.corpus.docs[e.doc], t = d.tables[e.table];
    return name + " · " + [d.name, t.sheet, t.range, t.title].filter(Boolean).join(" · ");
  };

  const run = async () => {
    if (!state) return;
    const sql = gridSql(state);
    $("dsqltext").textContent = sql;
    $("dproblem").innerHTML = "";
    const out = await app.actions.sql(sql, { limit: FETCH });
    const st = out.statements[out.statements.length - 1];
    if (!st || !st.result) {
      const why = st ? (st.error ? st.error.message : st.refused.map((r) => r.construct + (r.why ? ": " + r.why : "")).join("; ")) : "";
      $("dproblem").innerHTML = `<div class="problem">${esc(why)}</div>`;
      return;
    }
    columns = st.result.columns.map((c) => ({ name: c.name, type: c.type }));
    values = st.result.columns.map((c) => c.values);
    n = st.result.numRows;
    truncated = st.result.truncated;
    kinds = columns.map((c) => kindOfType(c.type));
    cards = columns.map((_c, j) => summary(values[j], kinds[j]));
    const mentioned = mentionCols();
    widths = columns.map((c, j) => {
      let w = c.name.length;
      for (let i = 0; i < Math.min(n, 200); i++) w = Math.max(w, String(values[j][i] ?? "").length);
      return Math.max(90, Math.min(mentioned.has(c.name) ? 520 : 320, w * 7.5 + 28));
    });
    if (!state.adds.length && !state.filters.length && !baseColumns.length) { baseColumns = columns.map((c) => c.name); resetForm(); }
    $("dcount").textContent = app.t("data.rows", { n: n.toLocaleString(app.lang) }) + (truncated ? " · " + app.t("data.first", { n: FETCH.toLocaleString(app.lang) }) : "");
    renderHead();
    renderRows();
    renderAdd();
  };

  const mentionCols = () => new Map((state ? state.adds : []).filter((a) => a.kind === "mentions").map((a) => [addedNames(a)[0], a.key]));
  const fmt = (x, kind) => (kind === "date" ? new Date(x).toISOString().slice(0, 10) : Math.abs(x) >= 1000 ? Math.round(x).toLocaleString(app.lang) : String(Math.round(x * 100) / 100));

  const cardHtml = (j) => {
    const s = cards[j];
    /* a mentions column: how many rows are mentioned, in how many documents */
    if (mentionCols().has(columns[j].name)) {
      const docs = new Set();
      let rows = 0;
      for (const v of values[j]) { const m = mentionsOf(v); if (m.length) rows++; for (const x of m) docs.add(x.name); }
      return `<div class="dcard"><span>${esc(app.t("data.mentionedRows", { n: rows.toLocaleString(app.lang), of: n.toLocaleString(app.lang) }))}</span><span class="dfaint">${esc(app.t("data.mentionedDocs", { n: docs.size.toLocaleString(app.lang) }))}</span></div>`;
    }
    if (s.empty || !s.n) return `<div class="dcard"><span class="dfaint">${esc(app.t("data.noValues"))}</span></div>`;
    if (s.kind === "number" || s.kind === "date") {
      const max = Math.max(...s.bins, 1);
      return `<div class="dcard"><div class="dhist">${s.bins.map((b, k) => `<i data-bin="${k}" style="height:${Math.max(2, Math.round((b / max) * 28))}px" title="${esc(fmt(s.lo + k * s.width, s.kind))} – ${esc(fmt(s.lo + (k + 1) * s.width, s.kind))}: ${b}"></i>`).join("")}</div>` +
        `<div class="drange"><span>${esc(fmt(s.lo, s.kind))}</span><span>${s.kind === "number" ? "μ " + esc(fmt(s.mean, s.kind)) : ""}</span><span>${esc(fmt(s.hi, s.kind))}</span></div></div>`;
    }
    if (s.kind === "bool") {
      const all = Math.max(1, s.t + s.f + s.nulls);
      return `<div class="dcard"><div class="dbool"><i class="t" data-bool="true" style="flex:${s.t}" title="true ${s.t}"></i><i class="f" data-bool="false" style="flex:${s.f}" title="false ${s.f}"></i><i class="n" style="flex:${s.nulls}"></i></div><div class="drange"><span>true ${Math.round((s.t / all) * 100)}%</span><span>false ${Math.round((s.f / all) * 100)}%</span></div></div>`;
    }
    const max = s.top.length ? s.top[0][1] : 1;
    return `<div class="dcard">${s.top.map(([v, c]) => `<div class="dtop" data-value="${esc(v)}" title="${esc(v)}"><span class="dbar" style="width:${Math.round((c / max) * 100)}%"></span><span class="dv">${esc(v)}</span><span class="dc">${c}</span></div>`).join("")}` +
      (s.distinct > s.top.length ? `<div class="dfaint">${esc(app.t("data.distinct", { n: s.distinct.toLocaleString(app.lang) }))}</div>` : "") + "</div>";
  };
  const renderHead = () => {
    const order = state.order;
    const total = 48 + widths.reduce((a, b) => a + b, 0);
    grid.style.width = total + "px";
    grid.innerHTML = `<colgroup><col style="width:48px">${widths.map((w) => `<col style="width:${w}px">`).join("")}</colgroup>` +
      `<thead><tr class="dnames"><th class="rn">#</th>${columns.map((c, j) => `<th draggable="true" data-col="${j}" title="${esc(c.name)} · ${esc(c.type)} · ${esc(app.t("data.dragHint"))}"><button type="button" class="dsort" data-sort="${j}">${esc(c.name)}${order && order.col === c.name ? (order.dir === "asc" ? " ↑" : " ↓") : ""}</button><i>${esc(c.type)}</i></th>`).join("")}</tr>` +
      `<tr class="dcards"><th class="rn"></th>${columns.map((_c, j) => `<th data-card="${j}">${cardHtml(j)}</th>`).join("")}</tr></thead><tbody id="dbody"></tbody>`;
  };
  const cell = (j, i) => {
    const v = values[j][i];
    if (v === null || v === undefined) return '<td class="null">NULL</td>';
    const key = mentionCols().get(columns[j].name);
    if (key !== undefined) {
      return `<td class="dment" title="${esc(String(v))}">${mentionsOf(v).map((m) => `<a href="#" class="mention" data-name="${esc(m.name)}" data-line="${m.line}" data-row="${i}" data-key="${esc(key)}">${esc(m.name)}:${m.line}</a>`).join(", ")}</td>`;
    }
    return `<td${kinds[j] === "number" ? ' class="num"' : ""} title="${esc(String(v))}">${esc(typeof v === "object" ? JSON.stringify(v) : String(v))}</td>`;
  };
  const renderRows = () => {
    const body = grid.querySelector("#dbody");
    if (!body) return;
    const head = grid.querySelector("thead").offsetHeight || 0;
    const top = Math.max(0, scroll.scrollTop - head);
    const first = Math.max(0, Math.floor(top / ROW_H) - OVERSCAN);
    const last = Math.min(n, Math.ceil((top + scroll.clientHeight) / ROW_H) + OVERSCAN);
    let html = first > 0 ? `<tr style="height:${first * ROW_H}px"><td colspan="${columns.length + 1}"></td></tr>` : "";
    for (let i = first; i < last; i++) html += `<tr><td class="rn">${i + 1}</td>${columns.map((_c, j) => cell(j, i)).join("")}</tr>`;
    if (last < n) html += `<tr style="height:${(n - last) * ROW_H}px"><td colspan="${columns.length + 1}"></td></tr>`;
    body.innerHTML = html;
  };
  let raf = 0;
  scroll.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderRows(); }); });

  const renderChips = () => {
    $("dchips").innerHTML = (state ? state.filters : []).map((f, k) => {
      const text = f.op === "null" ? `${f.col} IS NULL` : f.op === "range" ? `${f.col} ${fmt(f.lo, f.kind)} – ${fmt(f.hi, f.kind)}` : `${f.col} = ${f.value}`;
      return `<span class="chip dchip">${esc(text)}<button type="button" data-unfilter="${k}" aria-label="${esc(app.t("data.removeFilter"))}">×</button></span>`;
    }).join("") + (state && state.adds.length ? state.adds.map((a, k) => `<span class="chip dchip dadded">+ ${esc(addedNames(a).join(", "))}<button type="button" data-unadd="${k}" aria-label="${esc(app.t("data.removeColumn"))}">×</button></span>`).join("") : "");
  };

  /* the add-a-column panel: where a column's name is dropped, or chosen with its buttons */
  const form = { jkey: "", jtable: "", jtableKey: "", bring: new Set(), loose: true, mkey: "", scope: "all", docFind: "" };
  const resetForm = () => Object.assign(form, { jkey: baseColumns[0] || "", jtable: "", jtableKey: "", bring: new Set(), loose: true, mkey: baseColumns[0] || "", scope: "all", docFind: "" });
  const renderAdd = () => {
    if (!form.jkey || !baseColumns.includes(form.jkey)) form.jkey = baseColumns[0] || "";
    if (!form.mkey || !baseColumns.includes(form.mkey)) form.mkey = baseColumns[0] || "";
    const others = entries().filter((e) => e.name !== state.base && !e.lazy && e.name !== "lines");
    const target = form.jtable ? entries().find((e) => e.name === form.jtable) : null;
    const cols = baseColumns.map((c) => ({ value: c, label: c }));
    const docs = app.corpus ? app.corpus.docs : [];
    const folders = [...new Set(docs.map((d) => (d.path.includes("/") ? d.path.slice(0, d.path.lastIndexOf("/")) : "")).filter(Boolean))].sort();
    const found = form.docFind.trim().toLowerCase();
    const docChoices = found ? docs.map((d, i) => [d, i]).filter(([d]) => !d.unreadable && d.path.toLowerCase().includes(found)).slice(0, 12).map(([d, i]) => ({ value: "doc:" + (i + 1), label: d.name, title: d.path })) : [];
    const chosenDoc = form.scope.startsWith("doc:") && !docChoices.some((c) => c.value === form.scope) ? [{ value: form.scope, label: docs[Number(form.scope.slice(4)) - 1].name }] : [];
    add.innerHTML =
      `<p class="dhint">${esc(app.t("data.addHint"))}</p><div class="dzones">` +
      `<div class="dzone" id="dzjoin"><h4>${esc(app.t("data.joinTitle"))}</h4>` +
      `<div class="dlabel">${esc(app.t("data.column"))}</div>${choicesHtml("jkey", cols, form.jkey, { label: app.t("data.column") })}` +
      `<div class="dlabel">${esc(app.t("data.table"))}</div><div class="dtables">${choicesHtml("jtable", others.map((e) => ({ value: e.name, label: labelOf(e.name) })), form.jtable, { label: app.t("data.table") })}</div>` +
      (target ? `<div class="dlabel">${esc(app.t("data.matchOn"))}</div><div class="dtargets">${target.columns.map((c) => `<span class="chip dtarget${form.jtableKey === c.name ? " on" : ""}" data-tkey="${esc(c.name)}" role="button" tabindex="0" title="${esc(app.t("data.dropKey"))}">${esc(c.name)}</span>`).join("")}</div>` +
        (form.jtableKey ? `<div class="dlabel">${esc(app.t("data.bring"))}</div>${choicesHtml("bring", target.columns.filter((c) => c.name !== form.jtableKey).map((c) => ({ value: c.name, label: c.name })), form.bring, { label: app.t("data.bring"), multi: true })}` +
          `<div class="drow">${choicesHtml("loose", [{ value: "loose", label: app.t("data.loose") }, { value: "exact", label: app.t("data.exact") }], form.loose ? "loose" : "exact", { label: app.t("data.loose") })}<span class="grow"></span><button type="button" class="primary" id="djoin"${form.bring.size ? "" : " disabled"}>${esc(app.t("data.addColumns"))}</button></div>` : `<div class="dfaint">${esc(app.t("data.pickKey"))}</div>`) : "") +
      "</div>" +
      `<div class="dzone" id="dzment" data-drop="mentions"><h4>${esc(app.t("data.mentionTitle"))}</h4><p class="dfaint">${esc(app.t("data.mentionWhy"))}</p>` +
      `<div class="dlabel">${esc(app.t("data.column"))}</div>${choicesHtml("mkey", cols, form.mkey, { label: app.t("data.column") })}` +
      `<div class="dlabel">${esc(app.t("data.scope"))}</div>${choicesHtml("scope", [{ value: "all", label: app.t("data.scopeAll") }, ...folders.map((f) => ({ value: "folder:" + f, label: f + "/" })), ...chosenDoc, ...docChoices], form.scope, { label: app.t("data.scope") })}` +
      `<input type="search" class="ddocfind" id="ddocfind" placeholder="${esc(app.t("data.findDoc"))}" aria-label="${esc(app.t("data.findDoc"))}" value="${esc(form.docFind)}">` +
      `<div class="drow"><span class="grow"></span><button type="button" class="primary" id="dmention">${esc(app.t("data.addMentions"))}</button></div></div></div>`;
  };
  const addMentions = (key) => {
    const scope = form.scope;
    const s = scope === "all" ? { kind: "all" } : scope.startsWith("folder:") ? { kind: "folder", path: scope.slice(7) } : { kind: "doc", id: Number(scope.slice(4)) };
    const taken = new Set(state.adds.flatMap(addedNames));
    let as = "mentioned_at";
    for (let k = 2; taken.has(as); k++) as = "mentioned_at_" + k;
    state.adds.push({ kind: "mentions", key, scope: s, as });
    renderChips();
    run();
  };
  /* the table's column to match on: the key's other side; every other column is brought, unless unticked */
  const pickTableKey = (name) => {
    const target = entries().find((e) => e.name === form.jtable);
    form.jtableKey = name;
    form.bring = new Set(target ? target.columns.map((c) => c.name).filter((c) => c !== name) : []);
    renderAdd();
  };
  add.addEventListener("click", (e) => {
    const c = choiceOf(e);
    if (c) {
      const v = c.dataset.v;
      if (c.dataset.group === "jkey") form.jkey = v;
      else if (c.dataset.group === "jtable") { form.jtable = v; form.jtableKey = ""; form.bring = new Set(); }
      else if (c.dataset.group === "bring") { if (form.bring.has(v)) form.bring.delete(v); else form.bring.add(v); }
      else if (c.dataset.group === "loose") form.loose = v === "loose";
      else if (c.dataset.group === "mkey") form.mkey = v;
      else if (c.dataset.group === "scope") form.scope = v;
      renderAdd();
      return;
    }
    const t = e.target.closest("[data-tkey]");
    if (t) { pickTableKey(t.dataset.tkey); return; }
    if (e.target.id === "djoin" && form.jtableKey && form.bring.size) {
      state.adds.push({ kind: "table", key: form.jkey, table: form.jtable, tableKey: form.jtableKey, bring: [...form.bring], loose: form.loose });
      form.jtable = "";
      form.jtableKey = "";
      renderChips();
      run();
    } else if (e.target.id === "dmention") addMentions(form.mkey);
  });
  add.addEventListener("keydown", (e) => {
    const t = e.target.closest("[data-tkey]");
    if (t && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pickTableKey(t.dataset.tkey); }
  });
  add.addEventListener("input", (e) => {
    if (e.target.id !== "ddocfind") return;
    form.docFind = e.target.value;
    const at = e.target.selectionStart;
    renderAdd();
    const box = $("ddocfind");
    box.focus();
    box.setSelectionRange(at, at);
  });
  /* drag a column's name: onto a column of the chosen table, or onto Documents */
  grid.addEventListener("dragstart", (e) => {
    const th = e.target.closest("th[data-col]");
    if (!th) return;
    e.dataTransfer.setData("text/plain", columns[Number(th.dataset.col)].name);
    e.dataTransfer.effectAllowed = "copy";
    if (add.hidden) toggleAdd(true);
    host.classList.add("ddragging");
  });
  grid.addEventListener("dragend", () => host.classList.remove("ddragging"));
  add.addEventListener("dragover", (e) => {
    if (e.target.closest("[data-tkey],[data-drop]")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; }
  });
  add.addEventListener("drop", (e) => {
    const col = e.dataTransfer.getData("text/plain");
    host.classList.remove("ddragging");
    if (!col || !baseColumns.includes(col)) return;
    const t = e.target.closest("[data-tkey]");
    if (t) { e.preventDefault(); form.jkey = col; pickTableKey(t.dataset.tkey); return; }
    if (e.target.closest("[data-drop=mentions]")) { e.preventDefault(); form.mkey = col; addMentions(col); }
  });

  /* sorting, filtering by a card, opening a mention */
  grid.addEventListener("click", (e) => {
    const s = e.target.closest("button[data-sort]");
    if (s) {
      const name = columns[Number(s.dataset.sort)].name, o = state.order;
      state.order = !o || o.col !== name ? { col: name, dir: "asc" } : o.dir === "asc" ? { col: name, dir: "desc" } : null;
      run();
      return;
    }
    const card = e.target.closest("th[data-card]");
    if (card) {
      const j = Number(card.dataset.card), c = cards[j], name = columns[j].name;
      const bin = e.target.closest("[data-bin]"), top = e.target.closest("[data-value]"), b = e.target.closest("[data-bool]");
      if (bin && (c.kind === "number" || c.kind === "date")) {
        const k = Number(bin.dataset.bin);
        if (c.kind === "number") state.filters.push({ col: name, op: "range", lo: c.lo + k * c.width, hi: c.lo + (k + 1) * c.width, last: k === BINS - 1, kind: c.kind });
        else state.filters.push({ col: name, op: "=", value: new Date(c.lo + k * c.width).toISOString().slice(0, 10) });
      } else if (top) state.filters.push({ col: name, op: "=", value: kinds[j] === "number" ? Number(top.dataset.value) : top.dataset.value });
      else if (b) state.filters.push({ col: name, op: "=", value: b.dataset.bool === "true" });
      else return;
      renderChips();
      run();
      return;
    }
    const m = e.target.closest("a.mention");
    if (m) {
      e.preventDefault();
      const d = app.corpus.docs.findIndex((x) => x.name === m.dataset.name);
      if (d < 0) return;
      const keyCol = columns.findIndex((c) => c.name === m.dataset.key);
      const value = keyCol >= 0 ? String(values[keyCol][Number(m.dataset.row)]) : "";
      app.setView("graph");
      app.setQuery(value, new Set([d]));
      app.select(d);
    }
  });
  $("dchips").addEventListener("click", (e) => {
    const f = e.target.closest("[data-unfilter]"), a = e.target.closest("[data-unadd]");
    if (f) state.filters.splice(Number(f.dataset.unfilter), 1);
    else if (a) state.adds.splice(Number(a.dataset.unadd), 1);
    else return;
    renderChips();
    run();
  });
  const toggleAdd = (open = add.hidden) => {
    add.hidden = !open;
    $("daddbtn").setAttribute("aria-expanded", String(open));
    if (open) renderAdd();
  };
  $("daddbtn").addEventListener("click", () => toggleAdd());
  $("dsqlbtn").addEventListener("click", () => { if (state && app.actions.openSql) app.actions.openSql(gridSql(state)); });

  const labels = () => {
    $("daddbtn").textContent = "+ " + app.t("data.add");
    $("dsqlbtn").textContent = app.t("data.openSql");
    $("dsqlsum").textContent = "SQL";
    scroll.setAttribute("aria-label", app.t("data.grid"));
  };
  /** Opens a table in the grid, from scratch. */
  const open = (name) => {
    state = { base: name, adds: [], filters: [], order: null };
    baseColumns = [];
    $("dname").textContent = labelOf(name);
    scroll.scrollTop = 0;
    renderChips();
    return run();
  };
  app.on("lang", () => { labels(); if (state) { renderHead(); renderRows(); renderChips(); if (!add.hidden) renderAdd(); } });
  app.on("corpus", () => { state = null; grid.innerHTML = ""; $("dname").textContent = ""; $("dcount").textContent = ""; $("dchips").innerHTML = ""; toggleAdd(false); });
  labels();
  return { open, state: () => state, run };
}
