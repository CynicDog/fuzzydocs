// SPDX-License-Identifier: Apache-2.0
// A dictionary's shape, drawn by the person, in two columns:
// - **Fields** (left): the library. **용어** (the term: an object keyed by the terms' names, whose fields are the
//   term's), the fields the page understands (synonyms, Korean name, formula, data type, definition, owner,
//   sensitive), and the person's own fields, each made once with a name and a JSON type.
// - **Layers** (right), outermost first: **맨 위** (the dictionary's top), then each group level (named, written as an
//   object keyed by its groups' names or as an array of groups, reordered by dragging).
// A field dragged from the library onto the top or a layer is that place's; dragged onto an object field, it is that
// object's own, as deep as wanted. 용어 is one: put on the layer the terms belong to (or the top), and the term's fields
// dragged into it. Fields are reordered, moved anywhere, retyped (the person's own) or removed in place.
// Every drag has a keyboard way: a library field's + offers the places to add it to; ↑ and ↓ on a row, its × to
// remove. A preview shows the JSON the shape makes. Nothing is changed until the person saves.

import { definitionJson, FIELD_LOOKS, FIELD_ROLES, FIELD_SIZES, FIELD_TYPES, fieldOf, levelOf, newKey, ROLE_TYPE } from "../../domain/glossary/index.js";
import { esc } from "../app/index.js";
import { highlightJson } from "./code.js";
import { lookOf } from "./fields.js";

const TERM_KEY = "∷term";

/**
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ levels: any[], top?: any[], termAt?: number, termLabel: string, fields: any[] }} start
 * @param {{ onSave: (shape: any) => void, onCancel?: () => void, saveLabel?: string, hideSave?: boolean }} o
 *   `hideSave`: the save is the page's (a button of its own bar, clicking this one's); the data type and personal data
 *   are the IT meta's, not offered as fields
 */
export function mountShapeEditor(host, app, start, o) {
  const shape = { levels: start.levels.map(levelOf), top: (start.top || []).map(fieldOf) };
  /* the term, as one object field among the others, on its layer (or the top) */
  const termAt = Number.isInteger(start.termAt) ? start.termAt : shape.levels.length - 1;
  const term = { key: TERM_KEY, name: start.termLabel || "용어", type: "object", role: "term", children: (start.fields || []).map(fieldOf) };
  if (termAt >= -1) (termAt >= 0 && shape.levels[termAt] ? shape.levels[termAt].fields : shape.top).push(term);
  /* the person's own fields, made once and dragged where wanted: those the shape already has, by name */
  const own = [];
  const walk = (fs, f) => { for (const x of fs) { f(x); if (x.children) walk(x.children, f); } };
  walk([...shape.top, ...shape.levels.flatMap((l) => l.fields)], (f) => { if (!f.role && f.key !== TERM_KEY && !own.some((x) => x.name === f.name)) own.push({ name: f.name, type: f.type }); });
  let drag = null, picking = "";

  /* lists by id: "levels"; "top"; "L<i>" a layer's fields; "<id>/<n>" the fields of the n-th field of a list */
  const listOf = (id) => {
    const [base, ...path] = id.split("/");
    let list = base === "levels" ? shape.levels : base === "top" ? shape.top : shape.levels[Number(base.slice(1))].fields;
    for (const n of path) { const f = list[Number(n)]; if (!f.children) f.children = []; list = f.children; }
    return list;
  };
  const findTerm = () => {
    for (const [id, list] of [["top", shape.top], ...shape.levels.map((l, i) => ["L" + i, l.fields])]) { const at = list.findIndex((f) => f.key === TERM_KEY); if (at >= 0) return { id, at }; }
    return null;
  };
  /** Layers put in another order: the term stays at the depth it was, so the groups above it change order and none
   * of them falls below it (a layer below the term would have no values: its words' would be lost). */
  const reorderLevels = (change) => {
    const was = findTerm(), depth = was && was.id !== "top" ? Number(was.id.slice(1)) : -1;
    change();
    if (depth < 0) return;
    const now = findTerm();
    if (!now || now.id === "L" + depth) return;
    const [t] = listOf(now.id).splice(now.at, 1);
    shape.levels[Math.min(depth, shape.levels.length - 1)].fields.push(t);
  };
  /** Every place a field can go, with a name to say it: the top, each layer, each object field under them. */
  const places = () => {
    const out = [["top", app.t("shape.top")]];
    const deeper = (id, label, list) => list.forEach((f, n) => { if (f.type === "object") { const sub = id + "/" + n; out.push([sub, label + " › " + (f.name || "…")]); deeper(sub, label + " › " + (f.name || "…"), f.children || []); } });
    deeper("top", app.t("shape.top"), shape.top);
    shape.levels.forEach((l, i) => { out.push(["L" + i, l.name || "…"]); deeper("L" + i, l.name || "…", l.fields); });
    return out;
  };
  /** A field from the library: the term, a role's, or the person's own (`c:<i>`). */
  const fromLib = (lib) => {
    if (lib === "term") return term;
    if (lib.startsWith("c:")) { const d = own[Number(lib.slice(2))]; return { key: newKey("f"), name: d.name, type: d.type, role: "" }; }
    return { key: newKey("f"), name: app.t("shape.kind." + lib), type: ROLE_TYPE[lib], role: lib };
  };

  const btns = (list, i, n) => `<button type="button" class="shbtn" data-move="${list}:${i}:-1" ${i === 0 ? "disabled" : ""} aria-label="${esc(app.t("shape.up"))}">↑</button>` +
    `<button type="button" class="shbtn" data-move="${list}:${i}:1" ${i === n - 1 ? "disabled" : ""} aria-label="${esc(app.t("shape.down"))}">↓</button>` +
    `<button type="button" class="shbtn" data-remove="${list}:${i}" aria-label="${esc(app.t("shape.remove"))}">×</button>`;
  const types = (attr, at, current, locked) => `<div class="shtypes" role="group" aria-label="${esc(app.t("shape.type"))}">${FIELD_TYPES.map((t) => `<button type="button" ${attr}="${at}:${t}" aria-pressed="${current === t}" ${locked && current !== t ? "disabled" : ""}>${esc(app.t("type." + t))}</button>`).join("")}</div>`;
  /* how a card and the term's page show the field (fields.js), kept with it in the JSON: a UI part of its own, folded
     until opened (and kept open, by field, while the editor is), its look and its text size each a card */
  const uiOpen = new Set();
  const looks = (at, f) => `<details class="shui" data-ui="${esc(f.key)}"${uiOpen.has(f.key) ? " open" : ""}><summary>${esc(app.t("shape.ui"))}<span class="shuinow">${esc(app.t("look." + lookOf(f)))}${f.size ? " · " + esc(app.t("size." + f.size)) : ""}</span></summary>` +
    `<div class="shuicard"><span class="shuihead">${esc(app.t("shape.look"))}</span><div class="shtypes" role="group" aria-label="${esc(app.t("shape.look"))}">` +
    FIELD_LOOKS.map((k) => `<button type="button" class="shlook-${k}" data-look="${at}:${k}" aria-pressed="${lookOf(f) === k}">${esc(app.t("look." + k))}</button>`).join("") + "</div></div>" +
    `<div class="shuicard"><span class="shuihead">${esc(app.t("shape.size"))}</span><div class="shtypes" role="group" aria-label="${esc(app.t("shape.size"))}">` +
    FIELD_SIZES.map((k) => `<button type="button" data-size="${at}:${k}" aria-pressed="${(f.size || "normal") === k}">${esc(app.t("size." + k))}</button>`).join("") + "</div></div></details>";
  const dropList = (id, fields, emptyKey) => `<ol class="shlist sub" data-drop="${id}">${fields.map((f, j) => fieldRow(id, f, j, fields.length)).join("") || `<li class="shempty">${esc(app.t(emptyKey))}</li>`}</ol>`;
  const fieldRow = (list, f, i, n) => {
    const isTerm = f.key === TERM_KEY;
    const badge = isTerm ? `<span class="shkind term">${esc(app.t("shape.kind.term"))}</span>` : f.role ? `<span class="shkind" title="${esc(app.t("shape.kind." + f.role + ".why"))}">${esc(app.t("shape.kind." + f.role))}</span>` : `<span class="shkind own">${esc(app.t("shape.kind.custom"))}</span>`;
    return `<li class="shrow shfield${isTerm ? " shterm-field" : ""}" draggable="true" data-list="${list}" data-i="${i}">` +
      `<span class="shgrip" aria-hidden="true">⠿</span><div class="shmain"><div class="shline">` +
      `<input type="text" value="${esc(f.name)}" data-name="${list}:${i}" aria-label="${esc(app.t(isTerm ? "shape.termLabel" : "shape.fieldName", { n: i + 1 }))}">` + badge + btns(list, i, n) + "</div>" +
      (isTerm ? "" : types("data-type", list + ":" + i, f.type, !!f.role)) +
      (isTerm || f.type === "object" ? "" : looks(list + ":" + i, f)) +
      (f.type === "object" ? `<div class="shattrs"><span class="shsub">${esc(app.t(isTerm ? "shape.termFields" : "shape.objectFields", { name: f.name || "…" }))}</span>${dropList(list + "/" + i, f.children || [], isTerm ? "shape.noFields" : "shape.noKids")}</div>` : "") + "</div></li>";
  };
  /* each layer set in under the one above, as the file nests it */
  const levelRow = (l, i, n) => `<li class="shrow shlevel" draggable="true" data-list="levels" data-i="${i}" style="margin-left:${Math.min(i, 6) * 16}px"><span class="shgrip" aria-hidden="true">⠿</span><div class="shmain"><div class="shline">` +
    `<span class="shdepth" aria-hidden="true">${i + 1}</span><input type="text" value="${esc(l.name)}" data-name="levels:${i}" aria-label="${esc(app.t("shape.levelName", { n: i + 1 }))}">` + btns("levels", i, n) + "</div>" +
    `<div class="shtypes" role="group" aria-label="${esc(app.t("shape.levelType"))}">${["object", "array"].map((t) => `<button type="button" data-ltype="${i}:${t}" aria-pressed="${l.type === t}" title="${esc(app.t("shape.level." + t + ".why"))}">${esc(app.t("shape.level." + t))}</button>`).join("")}</div>` +
    `<div class="shattrs"><span class="shsub">${esc(app.t("shape.attrs", { name: l.name || "…" }))}</span>${dropList("L" + i, l.fields, "shape.noAttrs")}</div></div></li>`;
  const libCard = (lib, name, type, role) => {
    const placed = lib === "term" && !!findTerm();
    const targets = lib === "term" ? places().filter(([id]) => !id.includes("/")) : places();
    return `<li class="shlib${role ? "" : " own"}${lib === "term" ? " term" : ""}" draggable="true" data-lib="${lib}"${role ? ` title="${esc(app.t("shape.kind." + role + ".why"))}"` : ""}><span class="shgrip" aria-hidden="true">⠿</span><div class="shmain"><div class="shline">` +
      (role ? `<b>${esc(name)}</b>` : `<input type="text" value="${esc(name)}" data-libname="${lib}" aria-label="${esc(app.t("shape.fieldName", { n: Number(lib.slice(2)) + 1 }))}">`) +
      `<span class="shtag">${esc(app.t("type." + type))}${placed ? " · " + esc(app.t("shape.placed")) : ""}</span><button type="button" class="shbtn" data-pick="${lib}" aria-expanded="${picking === lib}" aria-label="${esc(app.t("shape.addField", { name }))}">+</button>` +
      (role ? "" : `<button type="button" class="shbtn" data-unown="${lib.slice(2)}" aria-label="${esc(app.t("shape.remove"))}">×</button>`) + "</div>" +
      (lib === "term" ? `<p class="shnote">${esc(app.t("shape.kind.term.why"))}</p>` : "") +
      (role ? "" : types("data-libtype", lib, type, false)) +
      (picking === lib ? `<div class="shpick" role="group" aria-label="${esc(app.t("shape.addTo"))}"><span>${esc(app.t("shape.addTo"))}</span>${targets.map(([id, n]) => `<button type="button" data-into="${id}">${esc(n)}</button>`).join("")}</div>` : "") + "</div></li>";
  };

  /* the shape as the dictionary keeps it: the term taken out of its place, its fields and where it was */
  const output = () => {
    const where = findTerm(), strip = (fs) => fs.filter((f) => f.key !== TERM_KEY);
    return {
      levels: shape.levels.map((l) => ({ ...l, fields: strip(l.fields) })),
      top: strip(shape.top),
      termAt: !where ? -2 : where.id === "top" ? -1 : Number(where.id.slice(1)),
      termLabel: term.name,
      fields: term.children,
    };
  };
  /* the definition as the dictionary's file writes it, to the letter: what is configured is what is saved */
  const nameOf = () => (typeof o.name === "function" ? o.name() : o.name || start.name || "");
  const preview = () => JSON.stringify(definitionJson(nameOf(), output()), null, 2);

  const render = () => {
    host.innerHTML = `<div class="shape">` +
      `<div class="shcol"><h3>${esc(app.t("shape.library"))}</h3><p class="thint">${esc(app.t("shape.library.why"))}</p>` +
      `<span class="shsub">${esc(app.t("shape.library.page"))}</span><ul class="shlibs">${libCard("term", term.name || app.t("shape.kind.term"), "object", "term")}${FIELD_ROLES.filter((r) => r !== "type" && r !== "sensitive" && ROLE_TYPE[r] !== "object").map((r) => libCard(r, app.t("shape.kind." + r), ROLE_TYPE[r], r)).join("")}</ul>` +
      `<span class="shsub">${esc(app.t("shape.library.own"))}</span><ul class="shlibs">${own.map((d, i) => libCard("c:" + i, d.name, d.type, "")).join("")}</ul>` +
      `<button type="button" class="shadd" data-add="custom">+ ${esc(app.t("shape.addCustom"))}</button></div>` +
      `<div class="shcol"><h3>${esc(app.t("shape.layers"))}</h3><p class="thint">${esc(app.t("shape.layers.why"))}</p>` +
      `<div class="shrow shtop"><div class="shmain"><div class="shline"><b>${esc(app.t("shape.top"))}</b></div><div class="shattrs">${dropList("top", shape.top, "shape.noTop")}</div></div></div>` +
      `<ol class="shlist" data-drop="levels">${shape.levels.map((l, i) => levelRow(l, i, shape.levels.length)).join("")}</ol>` +
      `<button type="button" class="shadd" data-add="level">+ ${esc(app.t("shape.addLevel"))}</button></div>` +
      `<div class="shcol shprev"><h3>${esc(app.t("shape.preview"))}</h3><pre class="code">${highlightJson(preview())}</pre>` +
      `<div class="shacts"${o.hideSave ? " hidden" : ""}><button type="button" class="primary" data-save>${esc(o.saveLabel || app.t("shape.save"))}</button>${o.onCancel ? `<button type="button" data-cancel>${esc(app.t("shape.cancel"))}</button>` : ""}</div><p class="problem" hidden></p></div></div>`;
  };
  const refreshPreview = () => { const pre = host.querySelector(".shprev pre"); if (pre) pre.innerHTML = highlightJson(preview()); };
  const focusName = (name) => { const el = host.querySelector(`[data-name="${name}"]`); if (el) { el.focus(); el.select(); } };
  /** A library field put in a place; the term, being one, leaves where it was. */
  const addTo = (lib, id, at) => {
    const list = listOf(id);
    let to = at ?? list.length;
    if (lib === "term") {
      if (id.includes("/")) return null;
      const was = findTerm();
      if (was) { listOf(was.id).splice(was.at, 1); if (was.id === id && was.at < to) to--; }
    }
    list.splice(Math.min(to, list.length), 0, fromLib(lib));
    return id + ":" + Math.min(to, list.length - 1);
  };
  const say = (key) => { const p = host.querySelector(".problem"); p.hidden = false; p.textContent = app.t(key); };

  host.addEventListener("input", (e) => {
    const n = e.target.closest("[data-name]");
    if (n) {
      const [list, i] = n.dataset.name.split(":");
      listOf(list)[Number(i)].name = n.value;
      refreshPreview();
      return;
    }
    const ln = e.target.closest("[data-libname]");
    if (ln) own[Number(ln.dataset.libname.slice(2))].name = ln.value;
  });
  host.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.move) {
      const [list, i, by] = b.dataset.move.split(":"), a = listOf(list), j = Number(i) + Number(by);
      const swap = () => { if (j >= 0 && j < a.length) [a[i], a[j]] = [a[j], a[i]]; };
      if (list === "levels") reorderLevels(swap);
      else swap();
      render();
      host.querySelector(`[data-name="${list}:${j}"]`)?.focus();
      return;
    }
    if (b.dataset.remove) { const [list, i] = b.dataset.remove.split(":"); listOf(list).splice(Number(i), 1); render(); return; }
    if (b.dataset.type) { const [list, i, t] = b.dataset.type.split(":"), f = listOf(list)[Number(i)]; f.type = t; if (t !== "object") delete f.children; render(); return; }
    if (b.dataset.look) { const [list, i, k] = b.dataset.look.split(":"); listOf(list)[Number(i)].look = k; render(); return; }
    if (b.dataset.size) { const [list, i, k] = b.dataset.size.split(":"), f = listOf(list)[Number(i)]; if (k === "normal") delete f.size; else f.size = k; render(); return; }
    if (b.dataset.ltype) { const [i, t] = b.dataset.ltype.split(":"); shape.levels[Number(i)].type = t; render(); return; }
    if (b.dataset.libtype) { const [, i, t] = b.dataset.libtype.split(":"); own[Number(i)].type = t; render(); return; }
    if (b.dataset.unown !== undefined) { own.splice(Number(b.dataset.unown), 1); picking = ""; render(); return; }
    if (b.dataset.pick) { picking = picking === b.dataset.pick ? "" : b.dataset.pick; render(); host.querySelector(".shpick button")?.focus(); return; }
    if (b.dataset.into) { const at = addTo(picking, b.dataset.into); picking = ""; render(); if (at) focusName(at); return; }
    if (b.dataset.add === "level") { shape.levels.push({ key: newKey("l"), name: app.t("shape.newLevel", { n: shape.levels.length + 1 }), type: "object", fields: [] }); render(); focusName(`levels:${shape.levels.length - 1}`); return; }
    if (b.dataset.add === "custom") { own.push({ name: app.t("shape.newField") + (own.length ? " " + (own.length + 1) : ""), type: "string" }); render(); const el = host.querySelector(`[data-libname="c:${own.length - 1}"]`); if (el) { el.focus(); el.select(); } return; }
    if (b.hasAttribute("data-cancel")) { o.onCancel(); return; }
    if (b.hasAttribute("data-save")) {
      const out = output();
      if (out.termAt < -1) { say("shape.err.noTerm"); return; }
      const names = [];
      const all = (fs) => { for (const f of fs) { names.push(f.name.trim()); if (f.children) all(f.children); } };
      all([...out.top, ...out.levels.flatMap((l) => l.fields), ...out.fields]);
      if ([...names, ...out.levels.map((l) => l.name.trim()), out.termLabel.trim()].some((x) => !x)) { say("shape.err.empty"); return; }
      /* names meet in one JSON object: a place's fields with the term and the layer under it; an object's own fields */
      const sameIn = (fs, extra = []) => { const here = [...fs.map((f) => f.name.trim()), ...extra]; return new Set(here).size !== here.length || fs.some((f) => f.children && sameIn(f.children)); };
      const clash = sameIn(out.top, [...(out.termAt === -1 ? [out.termLabel.trim()] : []), ...(out.levels[0] ? [out.levels[0].name.trim()] : [])]) ||
        out.levels.some((l, i) => sameIn(l.fields, [...(out.termAt === i ? [out.termLabel.trim()] : []), ...(out.levels[i + 1] ? [out.levels[i + 1].name.trim()] : [])])) ||
        sameIn(out.fields) || new Set(out.levels.map((l) => l.name.trim())).size !== out.levels.length;
      if (clash) { say("shape.err.same"); return; }
      const trim = (f) => ({ ...f, name: f.name.trim(), ...(f.children ? { children: f.children.map(trim) } : {}) });
      o.onSave({ levels: out.levels.map((l) => ({ ...l, name: l.name.trim(), fields: l.fields.map(trim) })), top: out.top.map(trim), termAt: out.termAt, termLabel: out.termLabel.trim(), fields: out.fields.map(trim) });
    }
  });
  /* drag and drop: a library field onto any list adds it there (the term only onto the top or a layer); a row onto
     another list or row moves it there, not into itself */
  host.addEventListener("dragstart", (e) => {
    const lib = e.target.closest(".shlib"), r = e.target.closest(".shrow");
    if (lib) drag = { lib: lib.dataset.lib };
    else if (r && r.dataset.list) drag = { list: r.dataset.list, i: Number(r.dataset.i) };
    else return;
    e.stopPropagation();
    e.dataTransfer.effectAllowed = lib ? "copy" : "move";
    e.dataTransfer.setData("text/plain", drag.lib || drag.list);
  });
  const target = (e) => {
    if (!drag) return null;
    const lists = [...e.composedPath()].filter((n) => n.dataset && n.dataset.drop);
    const fine = (id) => {
      if (drag.list === "levels") return id === "levels";
      if (id === "levels") return false;
      if (drag.lib === "term" || (drag.list && listOf(drag.list)[drag.i] && listOf(drag.list)[drag.i].key === TERM_KEY)) return !id.includes("/");
      return !drag.list || !id.startsWith(drag.list + "/" + drag.i);
    };
    return lists.find((l) => fine(l.dataset.drop)) || null;
  };
  host.addEventListener("dragover", (e) => {
    const list = target(e);
    if (!list) return;
    e.preventDefault();
    e.stopPropagation();
    for (const x of host.querySelectorAll(".over")) x.classList.remove("over");
    const row = e.target.closest(".shrow");
    if (row && row.parentElement === list) row.classList.add("over");
    else list.classList.add("over");
  });
  host.addEventListener("drop", (e) => {
    const list = target(e);
    if (!list) return;
    e.preventDefault();
    e.stopPropagation();
    const row = e.target.closest(".shrow"), id = list.dataset.drop;
    const to = row && row.parentElement === list ? Number(row.dataset.i) : listOf(id).length;
    if (drag.lib) addTo(drag.lib, id, to);
    else {
      const move = () => {
        const from = listOf(drag.list), [it] = from.splice(drag.i, 1);
        const dest = listOf(id);
        dest.splice(Math.min(drag.list === id && drag.i < to ? to - 1 : to, dest.length), 0, it);
      };
      if (drag.list === "levels") reorderLevels(move);
      else move();
    }
    drag = null;
    render();
  });
  host.addEventListener("toggle", (e) => { const d = e.target.closest && e.target.closest("details[data-ui]"); if (d) { if (d.open) uiOpen.add(d.dataset.ui); else uiOpen.delete(d.dataset.ui); } }, true);
  host.addEventListener("dragend", () => { drag = null; for (const x of host.querySelectorAll(".over")) x.classList.remove("over"); });
  render();
  return { shape: () => output(), refresh: refreshPreview };
}
