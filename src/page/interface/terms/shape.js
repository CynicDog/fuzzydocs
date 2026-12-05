// SPDX-License-Identifier: Apache-2.0
// A dictionary's shape, drawn by the person:
// - **Levels:** the groups a term sits under, outermost first. Each has a name typed in place; rows are dragged to
//   reorder, and a level is added or removed.
// - **The term's label.**
// - **Fields:** dragged in from a palette of kinds (or a kind clicked), then reordered, renamed or removed.
// Every drag has a keyboard way: ↑ and ↓ on a row, its × to remove, a palette kind as a button. A preview shows the
// JSON the shape makes. Nothing is changed until the person saves.

import { FIELD_KINDS, newKey } from "../../domain/glossary/index.js";
import { esc } from "../app/index.js";

/**
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ levels: { key: string, name: string }[], termLabel: string, fields: { key: string, name: string, kind: string }[] }} start
 * @param {{ onSave: (shape: any) => void, onCancel?: () => void, saveLabel?: string }} o
 */
export function mountShapeEditor(host, app, start, o) {
  const shape = { levels: start.levels.map((l) => ({ ...l })), termLabel: start.termLabel, fields: start.fields.map((f) => ({ ...f })) };
  let drag = null;

  const row = (list, item, i, n) => `<li class="shrow" draggable="true" data-list="${list}" data-i="${i}">` +
    `<span class="shgrip" aria-hidden="true">⠿</span>` +
    (list === "levels" ? `<span class="shdepth" aria-hidden="true">${i + 1}</span>` : "") +
    `<input type="text" value="${esc(item.name)}" data-name="${list}:${i}" aria-label="${esc(app.t(list === "levels" ? "shape.levelName" : "shape.fieldName", { n: i + 1 }))}">` +
    (list === "fields" ? `<span class="shkind">${esc(app.t("shape.kind." + item.kind))}</span>` : "") +
    `<button type="button" class="shbtn" data-move="${list}:${i}:-1" ${i === 0 ? "disabled" : ""} aria-label="${esc(app.t("shape.up"))}">↑</button>` +
    `<button type="button" class="shbtn" data-move="${list}:${i}:1" ${i === n - 1 ? "disabled" : ""} aria-label="${esc(app.t("shape.down"))}">↓</button>` +
    `<button type="button" class="shbtn" data-remove="${list}:${i}" aria-label="${esc(app.t("shape.remove"))}">×</button></li>`;

  /* the JSON a record of this shape makes, nested by its levels */
  const preview = () => {
    const leaf = Object.fromEntries(shape.fields.map((f) => [f.name || "…", f.kind === "synonyms" || f.kind === "list" ? ["…"] : f.kind === "sensitive" ? false : "…"]));
    let v = { [shape.termLabel || "용어"]: leaf };
    for (let i = shape.levels.length - 1; i >= 0; i--) v = { [shape.levels[i].name || "…"]: v };
    return JSON.stringify(v, null, 2);
  };

  const render = () => {
    host.innerHTML = `<div class="shape">` +
      `<div class="shcol"><h3>${esc(app.t("shape.levels"))}</h3><p class="thint">${esc(app.t("shape.levels.why"))}</p>` +
      `<ol class="shlist" data-drop="levels">${shape.levels.map((l, i) => row("levels", l, i, shape.levels.length)).join("")}</ol>` +
      `<button type="button" class="shadd" data-add="level">+ ${esc(app.t("shape.addLevel"))}</button>` +
      `<label class="shterm"><span>${esc(app.t("shape.termLabel"))}</span><input type="text" value="${esc(shape.termLabel)}" data-term-label></label></div>` +
      `<div class="shcol"><h3>${esc(app.t("shape.fields"))}</h3><p class="thint">${esc(app.t("shape.fields.why"))}</p>` +
      `<ol class="shlist" data-drop="fields">${shape.fields.map((f, i) => row("fields", f, i, shape.fields.length)).join("") || `<li class="shempty">${esc(app.t("shape.noFields"))}</li>`}</ol>` +
      `<div class="shpalette" role="group" aria-label="${esc(app.t("shape.palette"))}">${FIELD_KINDS.map((k) => `<button type="button" class="shchip" draggable="true" data-kind="${k}" title="${esc(app.t("shape.kind." + k + ".why"))}">+ ${esc(app.t("shape.kind." + k))}</button>`).join("")}</div></div>` +
      `<div class="shcol shprev"><h3>${esc(app.t("shape.preview"))}</h3><pre>${esc(preview())}</pre>` +
      `<div class="shacts"><button type="button" class="primary" data-save>${esc(o.saveLabel || app.t("shape.save"))}</button>${o.onCancel ? `<button type="button" data-cancel>${esc(app.t("shape.cancel"))}</button>` : ""}</div><p class="problem" hidden></p></div></div>`;
  };
  const refreshPreview = () => { const pre = host.querySelector(".shprev pre"); if (pre) pre.textContent = preview(); };
  const move = (list, i, by) => {
    const a = shape[list], j = i + by;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
  };
  const addField = (kind, at = shape.fields.length) => {
    shape.fields.splice(at, 0, { key: newKey("f"), name: app.t("shape.kind." + kind), kind });
  };

  host.addEventListener("input", (e) => {
    const n = e.target.closest("[data-name]");
    if (n) { const [list, i] = n.dataset.name.split(":"); shape[list][Number(i)].name = n.value; refreshPreview(); return; }
    if (e.target.closest("[data-term-label]")) { shape.termLabel = e.target.value; refreshPreview(); }
  });
  host.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.move) { const [list, i, by] = b.dataset.move.split(":"); move(list, Number(i), Number(by)); render(); host.querySelector(`[data-name="${list}:${Number(i) + Number(by)}"]`)?.focus(); return; }
    if (b.dataset.remove) { const [list, i] = b.dataset.remove.split(":"); shape[list].splice(Number(i), 1); render(); return; }
    if (b.dataset.add === "level") { shape.levels.push({ key: newKey("l"), name: app.t("shape.newLevel", { n: shape.levels.length + 1 }) }); render(); host.querySelector(`[data-name="levels:${shape.levels.length - 1}"]`)?.select(); return; }
    if (b.dataset.kind) { addField(b.dataset.kind); render(); host.querySelector(`[data-name="fields:${shape.fields.length - 1}"]`)?.select(); return; }
    if (b.hasAttribute("data-cancel")) { o.onCancel(); return; }
    if (b.hasAttribute("data-save")) {
      const p = host.querySelector(".problem");
      const names = [...shape.levels.map((l) => l.name.trim()), shape.termLabel.trim(), ...shape.fields.map((f) => f.name.trim())];
      if (names.some((x) => !x)) { p.hidden = false; p.textContent = app.t("shape.err.empty"); return; }
      if (new Set(names).size !== names.length) { p.hidden = false; p.textContent = app.t("shape.err.same"); return; }
      o.onSave({ levels: shape.levels.map((l) => ({ ...l, name: l.name.trim() })), termLabel: shape.termLabel.trim(), fields: shape.fields.map((f) => ({ ...f, name: f.name.trim() })) });
    }
  });
  /* drag and drop: a row onto another row of its list moves it there; a palette kind onto the fields adds one there */
  host.addEventListener("dragstart", (e) => {
    const r = e.target.closest(".shrow"), k = e.target.closest(".shchip");
    if (r) drag = { list: r.dataset.list, i: Number(r.dataset.i) };
    else if (k) drag = { kind: k.dataset.kind };
    else return;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", drag.kind || drag.list);
  });
  host.addEventListener("dragover", (e) => {
    if (!drag) return;
    const list = e.target.closest("[data-drop]");
    if (!list || (drag.list && drag.list !== list.dataset.drop) || (drag.kind && list.dataset.drop !== "fields")) return;
    e.preventDefault();
    for (const x of host.querySelectorAll(".shrow.over")) x.classList.remove("over");
    e.target.closest(".shrow")?.classList.add("over");
  });
  host.addEventListener("drop", (e) => {
    if (!drag) return;
    const list = e.target.closest("[data-drop]");
    if (!list) return;
    e.preventDefault();
    const over = e.target.closest(".shrow"), to = over ? Number(over.dataset.i) : shape[list.dataset.drop].length;
    if (drag.kind && list.dataset.drop === "fields") addField(drag.kind, to);
    else if (drag.list === list.dataset.drop) { const a = shape[drag.list], [it] = a.splice(drag.i, 1); a.splice(Math.min(to, a.length), 0, it); }
    drag = null;
    render();
  });
  host.addEventListener("dragend", () => { drag = null; for (const x of host.querySelectorAll(".shrow.over")) x.classList.remove("over"); });
  render();
  return { shape: () => shape };
}
