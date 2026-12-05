// SPDX-License-Identifier: Apache-2.0
// A dictionary's shape, drawn by the person:
// - **Levels:** the groups a term sits under, outermost first. Each has a name typed in place and a JSON form (an object
//   keyed by its groups' names, or an array of groups), is dragged to reorder, added or removed, and can carry
//   **attributes** of its own (a 소분류's description, its owner), beside the level under it.
// - **The term's label.**
// - **Fields** of a term.
// A field is dragged in from the palette, onto the term or onto any level, or a chip clicked adds it where the "add
// to" toggles say. The palette holds the fields the page understands (synonyms, Korean name, formula, data type,
// definition, owner, sensitive) and **+ Custom**, a field of the person's own. Every field has a JSON type (string,
// number, boolean, date, array, object); a field the page understands keeps the type its meaning needs.
// Every drag has a keyboard way: ↑ and ↓ on a row, its × to remove, a palette chip as a button. A preview shows the
// JSON the shape makes. Nothing is changed until the person saves.

import { FIELD_ROLES, FIELD_TYPES, fieldOf, levelOf, newKey, ROLE_TYPE, shapeJson } from "../../domain/glossary/index.js";
import { esc } from "../app/index.js";

/**
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ levels: any[], termLabel: string, fields: any[] }} start
 * @param {{ onSave: (shape: any) => void, onCancel?: () => void, saveLabel?: string }} o
 */
export function mountShapeEditor(host, app, start, o) {
  const shape = { levels: start.levels.map(levelOf), termLabel: start.termLabel, fields: start.fields.map(fieldOf) };
  /* where a clicked chip adds a field: "fields" (the term) or "attrs-<i>" (level i's attributes) */
  let target = "fields", drag = null;
  const listOf = (id) => (id === "levels" ? shape.levels : id === "fields" ? shape.fields : shape.levels[Number(id.slice(6))].fields);

  const btns = (list, i, n) => `<button type="button" class="shbtn" data-move="${list}:${i}:-1" ${i === 0 ? "disabled" : ""} aria-label="${esc(app.t("shape.up"))}">↑</button>` +
    `<button type="button" class="shbtn" data-move="${list}:${i}:1" ${i === n - 1 ? "disabled" : ""} aria-label="${esc(app.t("shape.down"))}">↓</button>` +
    `<button type="button" class="shbtn" data-remove="${list}:${i}" aria-label="${esc(app.t("shape.remove"))}">×</button>`;
  const fieldRow = (list, f, i, n) => `<li class="shrow shfield" draggable="true" data-list="${list}" data-i="${i}">` +
    `<span class="shgrip" aria-hidden="true">⠿</span><div class="shmain"><div class="shline">` +
    `<input type="text" value="${esc(f.name)}" data-name="${list}:${i}" aria-label="${esc(app.t("shape.fieldName", { n: i + 1 }))}">` +
    (f.role ? `<span class="shkind" title="${esc(app.t("shape.kind." + f.role + ".why"))}">${esc(app.t("shape.kind." + f.role))}</span>` : `<span class="shkind own">${esc(app.t("shape.kind.custom"))}</span>`) + btns(list, i, n) + "</div>" +
    `<div class="shtypes" role="group" aria-label="${esc(app.t("shape.type"))}">${FIELD_TYPES.map((t) => `<button type="button" data-type="${list}:${i}:${t}" aria-pressed="${f.type === t}" ${f.role && ROLE_TYPE[f.role] !== t ? "disabled" : ""}>${esc(app.t("type." + t))}</button>`).join("")}</div></div></li>`;
  const levelRow = (l, i, n) => {
    const attrs = "attrs-" + i;
    return `<li class="shrow shlevel" draggable="true" data-list="levels" data-i="${i}"><span class="shgrip" aria-hidden="true">⠿</span><div class="shmain"><div class="shline">` +
      `<span class="shdepth" aria-hidden="true">${i + 1}</span><input type="text" value="${esc(l.name)}" data-name="levels:${i}" aria-label="${esc(app.t("shape.levelName", { n: i + 1 }))}">` + btns("levels", i, n) + "</div>" +
      `<div class="shtypes" role="group" aria-label="${esc(app.t("shape.levelType"))}">${["object", "array"].map((t) => `<button type="button" data-ltype="${i}:${t}" aria-pressed="${l.type === t}" title="${esc(app.t("shape.level." + t + ".why"))}">${esc(app.t("shape.level." + t))}</button>`).join("")}</div>` +
      `<div class="shattrs"><span class="shsub">${esc(app.t("shape.attrs", { name: l.name || "…" }))}</span><ol class="shlist sub${target === attrs ? " target" : ""}" data-drop="${attrs}">${l.fields.map((f, j) => fieldRow(attrs, f, j, l.fields.length)).join("") || `<li class="shempty">${esc(app.t("shape.noAttrs"))}</li>`}</ol></div></div></li>`;
  };
  const targets = () => [...shape.levels.map((l, i) => ["attrs-" + i, l.name || "…"]), ["fields", shape.termLabel || "용어"]];

  const render = () => {
    host.innerHTML = `<div class="shape">` +
      `<div class="shcol"><h3>${esc(app.t("shape.levels"))}</h3><p class="thint">${esc(app.t("shape.levels.why"))}</p>` +
      `<ol class="shlist" data-drop="levels">${shape.levels.map((l, i) => levelRow(l, i, shape.levels.length)).join("")}</ol>` +
      `<button type="button" class="shadd" data-add="level">+ ${esc(app.t("shape.addLevel"))}</button>` +
      `<label class="shterm"><span>${esc(app.t("shape.termLabel"))}</span><input type="text" value="${esc(shape.termLabel)}" data-term-label></label></div>` +
      `<div class="shcol"><h3>${esc(app.t("shape.fields", { name: shape.termLabel || "용어" }))}</h3><p class="thint">${esc(app.t("shape.fields.why"))}</p>` +
      `<ol class="shlist${target === "fields" ? " target" : ""}" data-drop="fields">${shape.fields.map((f, i) => fieldRow("fields", f, i, shape.fields.length)).join("") || `<li class="shempty">${esc(app.t("shape.noFields"))}</li>`}</ol>` +
      `<div class="shto" role="group" aria-label="${esc(app.t("shape.addTo"))}"><span>${esc(app.t("shape.addTo"))}</span>${targets().map(([id, name]) => `<button type="button" data-target="${id}" aria-pressed="${target === id}">${esc(name)}</button>`).join("")}</div>` +
      `<div class="shpalette" role="group" aria-label="${esc(app.t("shape.palette"))}">${FIELD_ROLES.map((k) => `<button type="button" class="shchip" draggable="true" data-kind="${k}" title="${esc(app.t("shape.kind." + k + ".why"))}">+ ${esc(app.t("shape.kind." + k))}</button>`).join("")}` +
      `<button type="button" class="shchip own" draggable="true" data-kind="custom" title="${esc(app.t("shape.kind.custom.why"))}">+ ${esc(app.t("shape.kind.custom"))}</button></div></div>` +
      `<div class="shcol shprev"><h3>${esc(app.t("shape.preview"))}</h3><pre>${esc(JSON.stringify(shapeJson(shape), null, 2))}</pre>` +
      `<div class="shacts"><button type="button" class="primary" data-save>${esc(o.saveLabel || app.t("shape.save"))}</button>${o.onCancel ? `<button type="button" data-cancel>${esc(app.t("shape.cancel"))}</button>` : ""}</div><p class="problem" hidden></p></div></div>`;
  };
  const refreshPreview = () => { const pre = host.querySelector(".shprev pre"); if (pre) pre.textContent = JSON.stringify(shapeJson(shape), null, 2); };
  const move = (list, i, by) => {
    const a = listOf(list), j = i + by;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
  };
  const addField = (kind, list = target, at = listOf(list).length) => {
    const f = kind === "custom" ? { key: newKey("f"), name: app.t("shape.newField"), type: "string", role: "" } : { key: newKey("f"), name: app.t("shape.kind." + kind), type: ROLE_TYPE[kind], role: kind };
    listOf(list).splice(at, 0, f);
    return list + ":" + at;
  };
  const focusName = (name) => { const el = host.querySelector(`[data-name="${name}"]`); if (el) { el.focus(); el.select(); } };

  host.addEventListener("input", (e) => {
    const n = e.target.closest("[data-name]");
    if (n) {
      const [list, i] = n.dataset.name.split(":");
      listOf(list)[Number(i)].name = n.value;
      refreshPreview();
      if (list === "levels") for (const b of host.querySelectorAll(`[data-target="attrs-${i}"]`)) b.textContent = n.value || "…";
      return;
    }
    if (e.target.closest("[data-term-label]")) { shape.termLabel = e.target.value; refreshPreview(); }
  });
  host.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.move) { const [list, i, by] = b.dataset.move.split(":"); move(list, Number(i), Number(by)); if (list === "levels") target = "fields"; render(); host.querySelector(`[data-name="${list}:${Number(i) + Number(by)}"]`)?.focus(); return; }
    if (b.dataset.remove) { const [list, i] = b.dataset.remove.split(":"); listOf(list).splice(Number(i), 1); if (list === "levels") target = "fields"; render(); return; }
    if (b.dataset.type) { const [list, i, t] = b.dataset.type.split(":"); listOf(list)[Number(i)].type = t; render(); return; }
    if (b.dataset.ltype) { const [i, t] = b.dataset.ltype.split(":"); shape.levels[Number(i)].type = t; render(); return; }
    if (b.dataset.target) { target = b.dataset.target; render(); return; }
    if (b.dataset.add === "level") { shape.levels.push({ key: newKey("l"), name: app.t("shape.newLevel", { n: shape.levels.length + 1 }), type: "object", fields: [] }); render(); focusName(`levels:${shape.levels.length - 1}`); return; }
    if (b.dataset.kind) { const at = addField(b.dataset.kind); render(); focusName(at); return; }
    if (b.hasAttribute("data-cancel")) { o.onCancel(); return; }
    if (b.hasAttribute("data-save")) {
      const p = host.querySelector(".problem");
      const all = [...shape.levels.map((l) => l.name), shape.termLabel, ...shape.fields.map((f) => f.name), ...shape.levels.flatMap((l) => l.fields.map((f) => f.name))].map((x) => x.trim());
      if (all.some((x) => !x)) { p.hidden = false; p.textContent = app.t("shape.err.empty"); return; }
      /* names meet in one JSON object: a level's attributes beside the level under it, a term's fields together */
      const clash = shape.levels.some((l, i) => { const here = [...l.fields.map((f) => f.name.trim()), (shape.levels[i + 1] ? shape.levels[i + 1].name : shape.termLabel).trim()]; return new Set(here).size !== here.length; }) ||
        new Set(shape.levels.map((l) => l.name.trim())).size !== shape.levels.length || new Set(shape.fields.map((f) => f.name.trim())).size !== shape.fields.length;
      if (clash) { p.hidden = false; p.textContent = app.t("shape.err.same"); return; }
      const trim = (f) => ({ ...f, name: f.name.trim() });
      o.onSave({ levels: shape.levels.map((l) => ({ ...l, name: l.name.trim(), fields: l.fields.map(trim) })), termLabel: shape.termLabel.trim(), fields: shape.fields.map(trim) });
    }
  });
  /* drag and drop: a row onto another row of its list moves it there; a palette chip onto the term's fields or a
     level's attributes adds one there */
  host.addEventListener("dragstart", (e) => {
    const r = e.target.closest(".shrow"), k = e.target.closest(".shchip");
    if (k) drag = { kind: k.dataset.kind };
    else if (r) drag = { list: r.dataset.list, i: Number(r.dataset.i) };
    else return;
    e.stopPropagation();
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", drag.kind || drag.list);
  });
  const dropList = (e) => {
    const lists = [...e.composedPath()].filter((n) => n.dataset && n.dataset.drop);
    if (!drag) return null;
    return lists.find((l) => (drag.kind ? l.dataset.drop !== "levels" : l.dataset.drop === drag.list)) || null;
  };
  host.addEventListener("dragover", (e) => {
    const list = dropList(e);
    if (!list) return;
    e.preventDefault();
    for (const x of host.querySelectorAll(".shrow.over")) x.classList.remove("over");
    const row = e.target.closest(".shrow");
    if (row && row.parentElement === list) row.classList.add("over");
  });
  host.addEventListener("drop", (e) => {
    const list = dropList(e);
    if (!list) return;
    e.preventDefault();
    const row = e.target.closest(".shrow"), id = list.dataset.drop;
    const to = row && row.parentElement === list ? Number(row.dataset.i) : listOf(id).length;
    if (drag.kind) addField(drag.kind, id, to);
    else { const a = listOf(id), [it] = a.splice(drag.i, 1); a.splice(Math.min(to, a.length), 0, it); }
    drag = null;
    render();
  });
  host.addEventListener("dragend", () => { drag = null; for (const x of host.querySelectorAll(".shrow.over")) x.classList.remove("over"); });
  render();
  return { shape: () => shape };
}
