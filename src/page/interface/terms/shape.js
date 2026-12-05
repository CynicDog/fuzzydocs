// SPDX-License-Identifier: Apache-2.0
// A dictionary's shape, drawn by the person, in two columns:
// - **Fields** (left): the library. The fields the page understands (synonyms, Korean name, formula, data type,
//   definition, owner, sensitive), each with the type its meaning needs, and the person's own fields, each made once
//   with a name and a JSON type (string, number, boolean, date, array, object).
// - **Layers** (right), outermost first, down to the term itself: each group level (named, written as an object keyed
//   by its groups' names or as an array of groups, reordered by dragging), then the term, whose name is what a term is
//   called. A field dragged from the library onto a layer is that layer's: a group level's attribute, or a term's
//   field. Fields on a layer are reordered, moved to another layer, retyped (the person's own) or removed there.
// Every drag has a keyboard way: a library field's + offers the layers to add it to; ↑ and ↓ on a row, its × to
// remove. A preview shows the JSON the shape makes. Nothing is changed until the person saves.

import { FIELD_ROLES, FIELD_TYPES, fieldOf, levelOf, newKey, ROLE_TYPE, shapeJson } from "../../domain/glossary/index.js";
import { esc } from "../app/index.js";

/**
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ levels: any[], termLabel: string, fields: any[] }} start
 * @param {{ onSave: (shape: any) => void, onCancel?: () => void, saveLabel?: string }} o
 */
export function mountShapeEditor(host, app, start, o) {
  const shape = { levels: start.levels.map(levelOf), termLabel: start.termLabel || "용어", fields: start.fields.map(fieldOf) };
  /* the person's own fields, made once and dragged onto layers: those the shape already has, by name */
  const own = [];
  for (const f of [...shape.fields, ...shape.levels.flatMap((l) => l.fields)]) if (!f.role && !own.some((x) => x.name === f.name)) own.push({ name: f.name, type: f.type });
  let drag = null, picking = "";
  const listOf = (id) => (id === "levels" ? shape.levels : id === "fields" ? shape.fields : shape.levels[Number(id.slice(6))].fields);
  const layers = () => [...shape.levels.map((l, i) => ["attrs-" + i, l.name || "…"]), ["fields", shape.termLabel || "용어"]];
  /** A field from the library: a role's, or the person's own (`c:<i>`). */
  const fromLib = (lib) => {
    if (lib.startsWith("c:")) { const d = own[Number(lib.slice(2))]; return { key: newKey("f"), name: d.name, type: d.type, role: "" }; }
    return { key: newKey("f"), name: app.t("shape.kind." + lib), type: ROLE_TYPE[lib], role: lib };
  };

  const btns = (list, i, n) => `<button type="button" class="shbtn" data-move="${list}:${i}:-1" ${i === 0 ? "disabled" : ""} aria-label="${esc(app.t("shape.up"))}">↑</button>` +
    `<button type="button" class="shbtn" data-move="${list}:${i}:1" ${i === n - 1 ? "disabled" : ""} aria-label="${esc(app.t("shape.down"))}">↓</button>` +
    `<button type="button" class="shbtn" data-remove="${list}:${i}" aria-label="${esc(app.t("shape.remove"))}">×</button>`;
  const types = (attr, at, current, locked) => `<div class="shtypes" role="group" aria-label="${esc(app.t("shape.type"))}">${FIELD_TYPES.map((t) => `<button type="button" ${attr}="${at}:${t}" aria-pressed="${current === t}" ${locked && current !== t ? "disabled" : ""}>${esc(app.t("type." + t))}</button>`).join("")}</div>`;
  const fieldRow = (list, f, i, n) => `<li class="shrow shfield" draggable="true" data-list="${list}" data-i="${i}">` +
    `<span class="shgrip" aria-hidden="true">⠿</span><div class="shmain"><div class="shline">` +
    `<input type="text" value="${esc(f.name)}" data-name="${list}:${i}" aria-label="${esc(app.t("shape.fieldName", { n: i + 1 }))}">` +
    (f.role ? `<span class="shkind" title="${esc(app.t("shape.kind." + f.role + ".why"))}">${esc(app.t("shape.kind." + f.role))}</span>` : `<span class="shkind own">${esc(app.t("shape.kind.custom"))}</span>`) + btns(list, i, n) + "</div>" +
    types("data-type", list + ":" + i, f.type, !!f.role) + "</div></li>";
  const dropList = (id, fields) => `<ol class="shlist sub" data-drop="${id}">${fields.map((f, j) => fieldRow(id, f, j, fields.length)).join("") || `<li class="shempty">${esc(app.t(id === "fields" ? "shape.noFields" : "shape.noAttrs"))}</li>`}</ol>`;
  const levelRow = (l, i, n) => `<li class="shrow shlevel" draggable="true" data-list="levels" data-i="${i}"><span class="shgrip" aria-hidden="true">⠿</span><div class="shmain"><div class="shline">` +
    `<span class="shdepth" aria-hidden="true">${i + 1}</span><input type="text" value="${esc(l.name)}" data-name="levels:${i}" aria-label="${esc(app.t("shape.levelName", { n: i + 1 }))}">` + btns("levels", i, n) + "</div>" +
    `<div class="shtypes" role="group" aria-label="${esc(app.t("shape.levelType"))}">${["object", "array"].map((t) => `<button type="button" data-ltype="${i}:${t}" aria-pressed="${l.type === t}" title="${esc(app.t("shape.level." + t + ".why"))}">${esc(app.t("shape.level." + t))}</button>`).join("")}</div>` +
    `<div class="shattrs"><span class="shsub">${esc(app.t("shape.attrs", { name: l.name || "…" }))}</span>${dropList("attrs-" + i, l.fields)}</div></div></li>`;
  const libCard = (lib, name, type, role) => `<li class="shlib${role ? "" : " own"}" draggable="true" data-lib="${lib}"${role ? ` title="${esc(app.t("shape.kind." + role + ".why"))}"` : ""}><span class="shgrip" aria-hidden="true">⠿</span><div class="shmain"><div class="shline">` +
    (role ? `<b>${esc(name)}</b>` : `<input type="text" value="${esc(name)}" data-libname="${lib}" aria-label="${esc(app.t("shape.fieldName", { n: Number(lib.slice(2)) + 1 }))}">`) +
    `<span class="shtag">${esc(app.t("type." + type))}</span><button type="button" class="shbtn" data-pick="${lib}" aria-expanded="${picking === lib}" aria-label="${esc(app.t("shape.addField", { name }))}">+</button>` +
    (role ? "" : `<button type="button" class="shbtn" data-unown="${lib.slice(2)}" aria-label="${esc(app.t("shape.remove"))}">×</button>`) + "</div>" +
    (role ? "" : types("data-libtype", lib, type, false)) +
    (picking === lib ? `<div class="shpick" role="group" aria-label="${esc(app.t("shape.addTo"))}"><span>${esc(app.t("shape.addTo"))}</span>${layers().map(([id, n]) => `<button type="button" data-into="${id}">${esc(n)}</button>`).join("")}</div>` : "") + "</div></li>";

  const render = () => {
    host.innerHTML = `<div class="shape">` +
      `<div class="shcol"><h3>${esc(app.t("shape.library"))}</h3><p class="thint">${esc(app.t("shape.library.why"))}</p>` +
      `<span class="shsub">${esc(app.t("shape.library.page"))}</span><ul class="shlibs">${FIELD_ROLES.map((r) => libCard(r, app.t("shape.kind." + r), ROLE_TYPE[r], r)).join("")}</ul>` +
      `<span class="shsub">${esc(app.t("shape.library.own"))}</span><ul class="shlibs">${own.map((d, i) => libCard("c:" + i, d.name, d.type, "")).join("")}</ul>` +
      `<button type="button" class="shadd" data-add="custom">+ ${esc(app.t("shape.addCustom"))}</button></div>` +
      `<div class="shcol"><h3>${esc(app.t("shape.layers"))}</h3><p class="thint">${esc(app.t("shape.layers.why"))}</p>` +
      `<ol class="shlist" data-drop="levels">${shape.levels.map((l, i) => levelRow(l, i, shape.levels.length)).join("")}</ol>` +
      `<button type="button" class="shadd" data-add="level">+ ${esc(app.t("shape.addLevel"))}</button>` +
      `<div class="shrow shleaf"><div class="shmain"><div class="shline"><span class="shdepth" aria-hidden="true">${shape.levels.length + 1}</span><input type="text" value="${esc(shape.termLabel)}" data-term-label aria-label="${esc(app.t("shape.termLabel"))}"><span class="shkind own">${esc(app.t("shape.leaf"))}</span></div>` +
      `<div class="shattrs"><span class="shsub">${esc(app.t("shape.fields", { name: shape.termLabel || "용어" }))}</span>${dropList("fields", shape.fields)}</div></div></div></div>` +
      `<div class="shcol shprev"><h3>${esc(app.t("shape.preview"))}</h3><pre>${esc(JSON.stringify(shapeJson(shape), null, 2))}</pre>` +
      `<div class="shacts"><button type="button" class="primary" data-save>${esc(o.saveLabel || app.t("shape.save"))}</button>${o.onCancel ? `<button type="button" data-cancel>${esc(app.t("shape.cancel"))}</button>` : ""}</div><p class="problem" hidden></p></div></div>`;
  };
  const refreshPreview = () => { const pre = host.querySelector(".shprev pre"); if (pre) pre.textContent = JSON.stringify(shapeJson(shape), null, 2); };
  const focusName = (name) => { const el = host.querySelector(`[data-name="${name}"]`); if (el) { el.focus(); el.select(); } };
  const addTo = (lib, id, at = listOf(id).length) => { listOf(id).splice(at, 0, fromLib(lib)); return id + ":" + at; };

  host.addEventListener("input", (e) => {
    const n = e.target.closest("[data-name]");
    if (n) {
      const [list, i] = n.dataset.name.split(":");
      listOf(list)[Number(i)].name = n.value;
      refreshPreview();
      if (list === "levels") { const s = host.querySelector(`.shrow[data-list="levels"][data-i="${i}"] .shattrs > .shsub`); if (s) s.textContent = app.t("shape.attrs", { name: n.value || "…" }); }
      return;
    }
    const ln = e.target.closest("[data-libname]");
    if (ln) { own[Number(ln.dataset.libname.slice(2))].name = ln.value; return; }
    if (e.target.closest("[data-term-label]")) { shape.termLabel = e.target.value; refreshPreview(); }
  });
  host.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.move) { const [list, i, by] = b.dataset.move.split(":"), a = listOf(list), j = Number(i) + Number(by); if (j >= 0 && j < a.length) [a[i], a[j]] = [a[j], a[i]]; render(); host.querySelector(`[data-name="${list}:${j}"]`)?.focus(); return; }
    if (b.dataset.remove) { const [list, i] = b.dataset.remove.split(":"); listOf(list).splice(Number(i), 1); render(); return; }
    if (b.dataset.type) { const [list, i, t] = b.dataset.type.split(":"); listOf(list)[Number(i)].type = t; render(); return; }
    if (b.dataset.ltype) { const [i, t] = b.dataset.ltype.split(":"); shape.levels[Number(i)].type = t; render(); return; }
    if (b.dataset.libtype) { const [, i, t] = b.dataset.libtype.split(":"); own[Number(i)].type = t; render(); return; }
    if (b.dataset.unown !== undefined) { own.splice(Number(b.dataset.unown), 1); picking = ""; render(); return; }
    if (b.dataset.pick) { picking = picking === b.dataset.pick ? "" : b.dataset.pick; render(); host.querySelector(".shpick button")?.focus(); return; }
    if (b.dataset.into) { const at = addTo(picking, b.dataset.into); picking = ""; render(); focusName(at); return; }
    if (b.dataset.add === "level") { shape.levels.push({ key: newKey("l"), name: app.t("shape.newLevel", { n: shape.levels.length + 1 }), type: "object", fields: [] }); render(); focusName(`levels:${shape.levels.length - 1}`); return; }
    if (b.dataset.add === "custom") { own.push({ name: app.t("shape.newField") + (own.length ? " " + (own.length + 1) : ""), type: "string" }); render(); const el = host.querySelector(`[data-libname="c:${own.length - 1}"]`); if (el) { el.focus(); el.select(); } return; }
    if (b.hasAttribute("data-cancel")) { o.onCancel(); return; }
    if (b.hasAttribute("data-save")) {
      const p = host.querySelector(".problem");
      const all = [...shape.levels.map((l) => l.name), shape.termLabel, ...shape.fields.map((f) => f.name), ...shape.levels.flatMap((l) => l.fields.map((f) => f.name))].map((x) => x.trim());
      if (all.some((x) => !x)) { p.hidden = false; p.textContent = app.t("shape.err.empty"); return; }
      /* names meet in one JSON object: a level's attributes beside the layer under it, a term's fields together */
      const clash = shape.levels.some((l, i) => { const here = [...l.fields.map((f) => f.name.trim()), (shape.levels[i + 1] ? shape.levels[i + 1].name : shape.termLabel).trim()]; return new Set(here).size !== here.length; }) ||
        new Set(shape.levels.map((l) => l.name.trim())).size !== shape.levels.length || new Set(shape.fields.map((f) => f.name.trim())).size !== shape.fields.length;
      if (clash) { p.hidden = false; p.textContent = app.t("shape.err.same"); return; }
      const trim = (f) => ({ ...f, name: f.name.trim() });
      o.onSave({ levels: shape.levels.map((l) => ({ ...l, name: l.name.trim(), fields: l.fields.map(trim) })), termLabel: shape.termLabel.trim(), fields: shape.fields.map(trim) });
    }
  });
  /* drag and drop: a library field onto a layer's list adds it there; a row onto another row of a list moves it there
     (a field to any layer's list, a level among the levels) */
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
    return lists.find((l) => (drag.list === "levels" ? l.dataset.drop === "levels" : l.dataset.drop !== "levels")) || null;
  };
  host.addEventListener("dragover", (e) => {
    const list = target(e);
    if (!list) return;
    e.preventDefault();
    for (const x of host.querySelectorAll(".over")) x.classList.remove("over");
    const row = e.target.closest(".shrow");
    if (row && row.parentElement === list) row.classList.add("over");
    else list.classList.add("over");
  });
  host.addEventListener("drop", (e) => {
    const list = target(e);
    if (!list) return;
    e.preventDefault();
    const row = e.target.closest(".shrow"), id = list.dataset.drop;
    const to = row && row.parentElement === list ? Number(row.dataset.i) : listOf(id).length;
    if (drag.lib) addTo(drag.lib, id, to);
    else {
      const from = listOf(drag.list), [it] = from.splice(drag.i, 1);
      listOf(id).splice(Math.min(drag.list === id && drag.i < to ? to : to, listOf(id).length), 0, it);
    }
    drag = null;
    render();
  });
  host.addEventListener("dragend", () => { drag = null; for (const x of host.querySelectorAll(".over")) x.classList.remove("over"); });
  render();
  return { shape: () => shape };
}
