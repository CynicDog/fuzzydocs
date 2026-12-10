// SPDX-License-Identifier: Apache-2.0
// A dictionary's shape, drawn by the person, in two columns:
// - **Fields** (left): the library. **용어** (a kind of entry: an object keyed by its entries' names, whose fields
//   are theirs; each time it is put somewhere, a new kind), the fields the page understands (synonyms, Korean name, formula, data type, definition, owner,
//   sensitive), and the person's own fields, each made once with a name and a JSON type.
// - **Layers** (right), outermost first: **맨 위** (the dictionary's top), then each group level (named, written as an
//   object keyed by its groups' names or as an array of groups, reordered by dragging).
// A field dragged from the library onto the top or a layer is that place's; dragged onto an object field, it is that
// object's own, as deep as wanted. A kind of entry is put on the layer its entries belong to (or the top), and its
// fields dragged into it; kinds of entries can be as many as wanted, on the same layer or on different ones. Fields are reordered, moved anywhere, retyped (the person's own) or removed in place.
// - **Views** (under the layers): the same entries grouped other ways than by their places, each named, grouping by its
//   ways in turn (their kind, a level, a field's value, the folders or kinds of file using them), switched to in the
//   tree.
// Every drag has a keyboard way: a library field's + offers the places to add it to; ↑ and ↓ on a row, its × to
// remove. A preview shows the JSON the shape makes. Nothing is changed until the person saves.

import { definitionJson, FIELD_LOOKS, FIELD_ROLES, FIELD_SIZES, FIELD_TYPES, fieldOf, levelOf, newKey, PAGE_SECTIONS, ROLE_TYPE, shapeOf, VIEW_USES } from "../../domain/glossary/index.js";
import { esc } from "../app/index.js";
import { highlightJson } from "./code.js";
import { lookOf } from "./fields.js";

/* a kind of entry, as a field of the editor's: its key after this */
const KIND_PREFIX = "∷";
const isKind = (f) => !!f && f.role === "term" && String(f.key).startsWith(KIND_PREFIX);

/**
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {import("../../domain/glossary/dictionary.js").ShapeIn} start its kinds of entry, or (as earlier) its one term
 * @param {{ onSave: (shape: any) => void, onCancel?: () => void, saveLabel?: string, hideSave?: boolean, examples?: Record<string, string[]> }} o
 *   `examples`: each level's groups, by the level's key, as the dictionary has them (shown under the level's name)
 *   `hideSave`: the save is the page's (a button of its own bar, clicking this one's); the data type and personal data
 *   are the IT meta's, not offered as fields
 */
export function mountShapeEditor(host, app, start, o) {
  const given = shapeOf(start);
  const shape = { levels: given.levels.map(levelOf), top: (given.top || []).map(fieldOf) };
  /* each kind of entry, as one object field among the others, on its layer (or the top); their order is kept */
  const order = given.kinds.map((k) => k.key);
  /* the views, as edited: each its key, name and ways */
  const views = (given.views || []).map((v) => ({ key: v.key, name: v.name, by: [...v.by] }));
  for (const k of given.kinds) (k.at >= 0 && shape.levels[k.at] ? shape.levels[k.at].fields : shape.top).push({ key: KIND_PREFIX + k.key, name: k.name, type: "object", role: "term", children: k.fields.map(fieldOf), ...(k.layout ? { layout: JSON.parse(JSON.stringify(k.layout)) } : {}) });
  /* the person's own fields, made once and dragged where wanted: those the shape already has, by name */
  const own = [];
  const walk = (fs, f) => { for (const x of fs) { f(x); if (x.children) walk(x.children, f); } };
  walk([...shape.top, ...shape.levels.flatMap((l) => l.fields)], (f) => { if (!f.role && !isKind(f) && !own.some((x) => x.name === f.name)) own.push({ name: f.name, type: f.type }); });
  let drag = null, picking = "";

  /* lists by id: "levels"; "top"; "L<i>" a layer's fields; "<id>/<n>" the fields of the n-th field of a list */
  const listOf = (id) => {
    const [base, ...path] = id.split("/");
    let list = base === "levels" ? shape.levels : base === "top" ? shape.top : shape.levels[Number(base.slice(1))].fields;
    for (const n of path) { const f = list[Number(n)]; if (!f.children) f.children = []; list = f.children; }
    return list;
  };
  /** Every kind of entry where it is: its field, the list it is in, its depth (-1 the top). */
  const findKinds = () => {
    const out = [];
    for (const [id, list] of [["top", shape.top], ...shape.levels.map((l, i) => ["L" + i, l.fields])]) list.forEach((f, at) => { if (isKind(f)) out.push({ f, id, at, depth: id === "top" ? -1 : Number(id.slice(1)) }); });
    return out;
  };
  /** Layers put in another order: each kind stays at the depth it was, so the groups above it change order and none
   * of them falls below it (a layer below a kind would have no values: its entries' would be lost). */
  const reorderLevels = (change) => {
    const was = findKinds();
    change();
    for (const k of was) {
      if (k.depth < 0) continue;
      const now = findKinds().find((x) => x.f === k.f);
      if (!now || now.id === "L" + k.depth) continue;
      listOf(now.id).splice(now.at, 1);
      shape.levels[Math.min(k.depth, shape.levels.length - 1)].fields.push(k.f);
    }
  };
  /** Every place a field can go, with a name to say it: the top, each layer, each object field under them. */
  const places = () => {
    const out = [["top", app.t("shape.top")]];
    const deeper = (id, label, list) => list.forEach((f, n) => { if (f.type === "object") { const sub = id + "/" + n; out.push([sub, label + " › " + (f.name || "…")]); deeper(sub, label + " › " + (f.name || "…"), f.children || []); } });
    deeper("top", app.t("shape.top"), shape.top);
    shape.levels.forEach((l, i) => { out.push(["L" + i, l.name || "…"]); deeper("L" + i, l.name || "…", l.fields); });
    return out;
  };
  /** A field from the library: a new kind of entry, a role's, or the person's own (`c:<i>`). */
  const fromLib = (lib) => {
    if (lib === "term") {
      const taken = new Set(findKinds().map((k) => k.f.key.slice(KIND_PREFIX.length))), n = findKinds().length;
      const key = taken.has("term") ? newKey("k") : "term";
      order.push(key);
      return { key: KIND_PREFIX + key, name: app.t("shape.kind.term") + (n ? " " + (n + 1) : ""), type: "object", role: "term", children: [] };
    }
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
  /* a kind's layout, folded as a field's UI is: the field beside its entries' names, the fields its cards show, its
     page's sections in order; each as the page does it until set, set again by its own reset */
  const layoutHtml = (at, f) => {
    const l = f.layout || {}, kids = (f.children || []).filter((x) => x.type !== "object");
    const onCard = l.card ? new Set(l.card) : new Set(kids.filter((x) => lookOf(x) !== "hidden").map((x) => x.key));
    const page = l.page || PAGE_SECTIONS, sections = [...page, ...PAGE_SECTIONS.filter((s) => !page.includes(s))];
    const reset = (part) => `<button type="button" class="shlink" data-lreset="${at}:${part}"${l[part] === undefined ? " hidden" : ""}>${esc(app.t("layout.reset"))}</button>`;
    return `<details class="shui shlayout" data-ui="${esc("layout:" + f.key)}"${uiOpen.has("layout:" + f.key) ? " open" : ""}><summary>${esc(app.t("layout.title"))}<span class="shuinow">${esc(app.t(l.card || l.label || l.page ? "layout.set" : "layout.default"))}</span></summary>` +
      `<div class="shuicard"><span class="shuihead">${esc(app.t("layout.label"))}${reset("label")}</span><select data-llabel="${at}"><option value="">${esc(app.t("layout.label.default"))}</option>${kids.filter((x) => x.type !== "boolean").map((x) => `<option value="${esc(x.key)}"${l.label === x.key ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>` +
      `<div class="shuicard"><span class="shuihead">${esc(app.t("layout.card"))}${reset("card")}</span><div class="shchecks">${kids.map((x) => `<label><input type="checkbox" data-lcard="${at}:${esc(x.key)}"${onCard.has(x.key) ? " checked" : ""}>${esc(x.name)}</label>`).join("") || `<span class="tsub">${esc(app.t("shape.noFields"))}</span>`}</div></div>` +
      `<div class="shuicard"><span class="shuihead">${esc(app.t("layout.page"))}${reset("page")}</span><ol class="shsections">${sections.map((s) => {
        const on = page.includes(s), i = page.indexOf(s);
        return `<li class="${on ? "" : "off"}"><label><input type="checkbox" data-lpage="${at}:${s}"${on ? " checked" : ""}>${esc(app.t("layout.section." + s))}</label>` +
          (on ? `<button type="button" class="shbtn" data-lmove="${at}:${s}:-1" ${i === 0 ? "disabled" : ""} aria-label="${esc(app.t("shape.up"))}">↑</button><button type="button" class="shbtn" data-lmove="${at}:${s}:1" ${i === page.length - 1 ? "disabled" : ""} aria-label="${esc(app.t("shape.down"))}">↓</button>` : "") + "</li>";
      }).join("")}</ol></div></details>`;
  };
  /* a kind's field, by "list:i", and its layout, made when first set */
  const kindAt = (at) => { const [list, i] = at.split(":"); return listOf(list)[Number(i)]; };
  const layoutAt = (at) => { const f = kindAt(at); if (!f.layout) f.layout = {}; return f.layout; };
  const tidyLayout = (f) => { if (f.layout && !Object.keys(f.layout).length) delete f.layout; };
  /* a layer or an object field folds to its line: folded until opened, kept open (by the object itself) while the
     editor is; the line then counts its fields */
  const unfolded = new WeakSet();
  const foldBtn = (x) => `<button type="button" class="shbtn shfold" data-fold aria-expanded="${unfolded.has(x)}" aria-label="${esc(app.t(unfolded.has(x) ? "shape.fold" : "shape.unfold"))}">▸</button>`;
  const foldCount = (n) => `<span class="shcount">${esc(app.t("shape.nFields", { n }))}</span>`;
  const foldables = () => {
    const out = [], walk = (fs) => { for (const f of fs || []) if (f.type === "object") { out.push(f); walk(f.children); } };
    walk(shape.top);
    for (const l of shape.levels) { out.push(l); walk(l.fields); }
    return out;
  };
  const allOpen = () => foldables().every((x) => unfolded.has(x));
  /* every object on the way to a list opened, so what is put there shows */
  const openPath = (id) => {
    const [base, ...path] = id.split("/");
    let list = shape.top;
    if (base !== "top") { const l = shape.levels[Number(base.slice(1))]; unfolded.add(l); list = l.fields; }
    for (const n of path) { const f = list[Number(n)]; if (!f) return; unfolded.add(f); list = f.children || []; }
  };
  /* folded or opened in place: a drag under way keeps its rows */
  const setFold = (row, open) => {
    const x = listOf(row.dataset.list)[Number(row.dataset.i)];
    if (!x) return;
    if (open) unfolded.add(x); else unfolded.delete(x);
    row.classList.toggle("shfolded", !open);
    const b = row.querySelector(":scope > .shmain > .shline > .shfold");
    if (b) { b.setAttribute("aria-expanded", String(open)); b.setAttribute("aria-label", app.t(open ? "shape.fold" : "shape.unfold")); }
    const all = host.querySelector("[data-foldall]");
    if (all) all.textContent = app.t(allOpen() ? "shape.foldAll" : "shape.unfoldAll");
  };
  const dropList = (id, fields, emptyKey) => `<ol class="shlist sub" data-drop="${id}">${fields.map((f, j) => fieldRow(id, f, j, fields.length)).join("") || `<li class="shempty">${esc(app.t(emptyKey))}</li>`}</ol>`;
  const fieldRow = (list, f, i, n) => {
    const isTerm = isKind(f);
    const badge = isTerm ? `<span class="shkind term">${esc(app.t("shape.kind.term"))}</span>` : f.role ? `<span class="shkind" title="${esc(app.t("shape.kind." + f.role + ".why"))}">${esc(app.t("shape.kind." + f.role))}</span>` : `<span class="shkind own">${esc(app.t("shape.kind.custom"))}</span>`;
    const obj = f.type === "object", folded = obj && !unfolded.has(f);
    return `<li class="shrow shfield${isTerm ? " shterm-field" : ""}${folded ? " shfolded" : ""}" draggable="true" data-list="${list}" data-i="${i}">` +
      `<span class="shgrip" aria-hidden="true">⠿</span><div class="shmain"><div class="shline">` + (obj ? foldBtn(f) : "") +
      `<input type="text" value="${esc(f.name)}" data-name="${list}:${i}" aria-label="${esc(app.t(isTerm ? "shape.termLabel" : "shape.fieldName", { n: i + 1 }))}">` + (obj ? foldCount((f.children || []).length) : "") + badge + btns(list, i, n) + "</div>" +
      (obj ? `<div class="shbody">` : "") +
      (isTerm ? "" : types("data-type", list + ":" + i, f.type, !!f.role)) +
      (isTerm || f.type === "object" ? "" : looks(list + ":" + i, f)) +
      (isTerm ? layoutHtml(list + ":" + i, f) : "") +
      (f.type === "object" ? `<div class="shattrs"><span class="shsub">${esc(app.t(isTerm ? "shape.termFields" : "shape.objectFields", { name: f.name || "…" }))}</span>${dropList(list + "/" + i, f.children || [], isTerm ? "shape.noFields" : "shape.noKids")}</div></div>` : "") + "</div></li>";
  };
  /* each layer set in under the one above, as the file nests it */
  /* the groups a level holds now, a few of them, so it is plain which level is which */
  const egs = (l) => {
    const all = (o.examples || {})[l.key] || [], few = all.slice(0, 3).join(", ");
    const eg = !all.length ? "" : `<span class="sheg">${esc(all.length > 3 ? app.t("shape.examplesMore", { names: few, n: all.length - 3 }) : app.t("shape.examples", { names: few }))}</span>`;
    return `<div class="shegs"${all.length ? ` title="${esc(all.slice(0, 40).join(", "))}"` : ""}>${foldCount(l.fields.filter((f) => !isKind(f)).length)}${eg}</div>`;
  };
  const levelRow = (l, i, n) => `<li class="shrow shlevel${unfolded.has(l) ? "" : " shfolded"}" draggable="true" data-list="levels" data-i="${i}" style="margin-left:${Math.min(i, 6) * 16}px"><span class="shgrip" aria-hidden="true">⠿</span><div class="shmain"><div class="shline">` +
    foldBtn(l) + `<span class="shdepth" aria-hidden="true">${i + 1}</span><input type="text" value="${esc(l.name)}" data-name="levels:${i}" aria-label="${esc(app.t("shape.levelName", { n: i + 1 }))}">` + btns("levels", i, n) + "</div>" + egs(l) +
    `<div class="shbody"><div class="shtypes" role="group" aria-label="${esc(app.t("shape.levelType"))}">${["object", "array"].map((t) => `<button type="button" data-ltype="${i}:${t}" aria-pressed="${l.type === t}" title="${esc(app.t("shape.level." + t + ".why"))}">${esc(app.t("shape.level." + t))}</button>`).join("")}</div>` +
    `<div class="shattrs"><span class="shsub">${esc(app.t("shape.attrs", { name: l.name || "…" }))}</span>${dropList("L" + i, l.fields, "shape.noAttrs")}</div></div></div></li>`;
  const libCard = (lib, name, type, role) => {
    const placed = lib === "term" ? findKinds().length : 0;
    const targets = lib === "term" ? places().filter(([id]) => !id.includes("/")) : places();
    return `<li class="shlib${role ? "" : " own"}${lib === "term" ? " term" : ""}" draggable="true" data-lib="${lib}"${role ? ` title="${esc(app.t("shape.kind." + role + ".why"))}"` : ""}><span class="shgrip" aria-hidden="true">⠿</span><div class="shmain"><div class="shline">` +
      (role ? `<b>${esc(name)}</b>` : `<input type="text" value="${esc(name)}" data-libname="${lib}" aria-label="${esc(app.t("shape.fieldName", { n: Number(lib.slice(2)) + 1 }))}">`) +
      `<span class="shtag">${esc(app.t("type." + type))}${placed ? " · " + esc(app.t("shape.placedN", { n: placed })) : ""}</span><button type="button" class="shbtn" data-pick="${lib}" aria-expanded="${picking === lib}" aria-label="${esc(app.t("shape.addField", { name }))}">+</button>` +
      (role ? "" : `<button type="button" class="shbtn" data-unown="${lib.slice(2)}" aria-label="${esc(app.t("shape.remove"))}">×</button>`) + "</div>" +
      (lib === "term" ? `<p class="shnote">${esc(app.t("shape.kind.term.why"))}</p>` : "") +
      (role ? "" : types("data-libtype", lib, type, false)) +
      (picking === lib ? `<div class="shpick" role="group" aria-label="${esc(app.t("shape.addTo"))}"><span>${esc(app.t("shape.addTo"))}</span>${targets.map(([id, n]) => `<button type="button" data-into="${id}">${esc(n)}</button>`).join("")}</div>` : "") + "</div></li>";
  };

  /* the shape as the dictionary keeps it: each kind taken out of its place, with its fields and where it was, in the
     order they were made */
  const output = () => {
    const strip = (fs) => fs.filter((f) => !isKind(f)), rank = (k) => { const i = order.indexOf(k.key); return i < 0 ? order.length : i; };
    const kinds = findKinds().map(({ f, depth }) => ({ key: f.key.slice(KIND_PREFIX.length), name: f.name, at: depth, fields: f.children || [], ...(f.layout ? { layout: f.layout } : {}) })).sort((a, b) => rank(a) - rank(b));
    return { levels: shape.levels.map((l) => ({ ...l, fields: strip(l.fields) })), top: strip(shape.top), kinds, views: views.map((v) => ({ key: v.key, name: v.name, by: [...v.by] })) };
  };
  /* what a view can group by, as the shape is now: the kind (with more than one), each level, each field of a kind
     (by key: one of the same key in two kinds is one), the folders and kinds of file that use an entry */
  const bySources = () => {
    const kinds = findKinds(), out = [];
    if (kinds.length > 1) out.push(["kind", app.t("view.by.kind")]);
    shape.levels.forEach((l, i) => { out.push(["level:" + l.key, l.name || app.t("shape.newLevel", { n: i + 1 })]); });
    /* a field one kind has is named with its kind's name; one of a key several kinds have, by its name alone */
    const byKey = new Map();
    for (const { f } of kinds) for (const x of f.children || []) if (x.type !== "object") { if (!byKey.has(x.key)) byKey.set(x.key, { name: x.name, kinds: [] }); byKey.get(x.key).kinds.push(f.name); }
    for (const [key, x] of byKey) out.push(["field:" + key, kinds.length > 1 && x.kinds.length === 1 ? `${x.kinds[0]} › ${x.name}` : x.name]);
    for (const u of VIEW_USES) out.push(["use:" + u, app.t("view.by." + u)]);
    return out;
  };
  const byLabel = (s) => (bySources().find(([k]) => k === s) || [s, s.replace(/^\w+:/, "")])[1];
  const viewsHtml = () => {
    const sources = bySources();
    const rows = views.map((v, i) => `<li class="shrow shview" data-view="${i}"><div class="shmain"><div class="shline"><input type="text" value="${esc(v.name)}" data-vname="${i}" aria-label="${esc(app.t("view.name", { n: i + 1 }))}"><button type="button" class="shbtn" data-vremove="${i}" aria-label="${esc(app.t("shape.remove"))}">×</button></div>` +
      `<ol class="shvby">${v.by.map((b, j) => `<li><span class="shvn">${j + 1}</span><span class="shvk">${esc(byLabel(b))}</span><button type="button" class="shbtn" data-vmove="${i}:${j}:-1" ${j === 0 ? "disabled" : ""} aria-label="${esc(app.t("shape.up"))}">↑</button><button type="button" class="shbtn" data-vmove="${i}:${j}:1" ${j === v.by.length - 1 ? "disabled" : ""} aria-label="${esc(app.t("shape.down"))}">↓</button><button type="button" class="shbtn" data-vdrop="${i}:${j}" aria-label="${esc(app.t("shape.remove"))}">×</button></li>`).join("")}</ol>` +
      `<label class="shvadd"><span>${esc(app.t("view.then"))}</span><select data-vadd="${i}"><option value="">…</option>${sources.filter(([k]) => !v.by.includes(k)).map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join("")}</select></label></div></li>`).join("");
    return `<div class="shviews"><div class="shhead"><h3>${esc(app.t("view.title"))}</h3><button type="button" class="shadd" data-add="view">+ ${esc(app.t("view.add"))}</button></div><p class="thint">${esc(app.t("view.why"))}</p><ol class="shlist">${rows}</ol></div>`;
  };
  /* the definition as the dictionary's file writes it, to the letter: what is configured is what is saved */
  const nameOf = () => (typeof o.name === "function" ? o.name() : o.name || start.name || "");
  const preview = () => JSON.stringify(definitionJson(nameOf(), output()), null, 2);

  const render = () => {
    /* the panels open as the page has them now (a toggle's event may not have come yet) */
    for (const d of host.querySelectorAll("details[data-ui]")) { if (d.open) uiOpen.add(d.dataset.ui); else uiOpen.delete(d.dataset.ui); }
    host.innerHTML = `<div class="shape">` +
      `<div class="shcol"><h3>${esc(app.t("shape.library"))}</h3><p class="thint">${esc(app.t("shape.library.why"))}</p>` +
      `<span class="shsub">${esc(app.t("shape.library.page"))}</span><ul class="shlibs">${libCard("term", app.t("shape.kind.term"), "object", "term")}${FIELD_ROLES.filter((r) => r !== "type" && r !== "sensitive" && ROLE_TYPE[r] !== "object").map((r) => libCard(r, app.t("shape.kind." + r), ROLE_TYPE[r], r)).join("")}</ul>` +
      `<span class="shsub">${esc(app.t("shape.library.own"))}</span><ul class="shlibs">${own.map((d, i) => libCard("c:" + i, d.name, d.type, "")).join("")}</ul>` +
      `<button type="button" class="shadd" data-add="custom">+ ${esc(app.t("shape.addCustom"))}</button></div>` +
      `<div class="shcol"><div class="shhead"><h3>${esc(app.t("shape.layers"))}</h3><button type="button" class="shlink shfoldall" data-foldall>${esc(app.t(allOpen() ? "shape.foldAll" : "shape.unfoldAll"))}</button><button type="button" class="shadd" data-add="level">+ ${esc(app.t("shape.addLevel"))}</button></div><p class="thint">${esc(app.t("shape.layers.why"))}</p>` +
      `<div class="shrow shtop"><div class="shmain"><div class="shline"><b>${esc(app.t("shape.top"))}</b></div><div class="shattrs">${dropList("top", shape.top, "shape.noTop")}</div></div></div>` +
      `<ol class="shlist" data-drop="levels">${shape.levels.map((l, i) => levelRow(l, i, shape.levels.length)).join("")}</ol>` +
      `${viewsHtml()}</div>` +
      `<div class="shcol shprev"><h3>${esc(app.t("shape.preview"))}</h3><pre class="code">${highlightJson(preview())}</pre>` +
      `<div class="shacts"${o.hideSave ? " hidden" : ""}><button type="button" class="primary" data-save>${esc(o.saveLabel || app.t("shape.save"))}</button>${o.onCancel ? `<button type="button" data-cancel>${esc(app.t("shape.cancel"))}</button>` : ""}</div><p class="problem" hidden></p></div></div>`;
  };
  const refreshPreview = () => { const pre = host.querySelector(".shprev pre"); if (pre) pre.innerHTML = highlightJson(preview()); };
  const focusName = (name) => { const el = host.querySelector(`[data-name="${name}"]`); if (el) { el.focus(); el.select(); } };
  /** A library field put in a place (a kind of entry only on the top or a layer). */
  const addTo = (lib, id, at) => {
    const list = listOf(id);
    const to = at ?? list.length;
    if (lib === "term" && id.includes("/")) return null;
    openPath(id);
    const made = fromLib(lib);
    if (made.type === "object") unfolded.add(made);
    list.splice(Math.min(to, list.length), 0, made);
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
    const vn = e.target.closest("[data-vname]");
    if (vn) { views[Number(vn.dataset.vname)].name = vn.value; refreshPreview(); }
  });
  /* a way picked for a view: put last in it; a kind's layout set by its controls */
  host.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.llabel) { const l = layoutAt(t.dataset.llabel); if (t.value) l.label = t.value; else delete l.label; tidyLayout(kindAt(t.dataset.llabel)); render(); return; }
    if (t.dataset.lcard) {
      const [list, i, key] = t.dataset.lcard.split(":"), at = list + ":" + i, f = kindAt(at), kids = (f.children || []).filter((x) => x.type !== "object");
      const on = new Set(f.layout && f.layout.card ? f.layout.card : kids.filter((x) => lookOf(x) !== "hidden").map((x) => x.key));
      if (t.checked) on.add(key); else on.delete(key);
      layoutAt(at).card = kids.map((x) => x.key).filter((k) => on.has(k));
      render();
      return;
    }
    if (t.dataset.lpage) {
      const [list, i, s] = t.dataset.lpage.split(":"), at = list + ":" + i, l = layoutAt(at), page = [...(l.page || PAGE_SECTIONS)];
      l.page = t.checked ? [...page.filter((x) => x !== s), s] : page.filter((x) => x !== s);
      render();
      return;
    }
    const s = t.closest("select[data-vadd]");
    if (!s || !s.value) return;
    views[Number(s.dataset.vadd)].by.push(s.value);
    render();
    host.querySelector(`select[data-vadd="${s.dataset.vadd}"]`)?.focus();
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
    if (b.dataset.fold !== undefined) { const row = b.closest(".shrow"); setFold(row, row.classList.contains("shfolded")); return; }
    if (b.dataset.foldall !== undefined) { const open = !allOpen(); for (const x of foldables()) { if (open) unfolded.add(x); else unfolded.delete(x); } render(); return; }
    if (b.dataset.remove) { const [list, i] = b.dataset.remove.split(":"); listOf(list).splice(Number(i), 1); render(); return; }
    if (b.dataset.type) { const [list, i, t] = b.dataset.type.split(":"), f = listOf(list)[Number(i)]; f.type = t; if (t !== "object") delete f.children; else unfolded.add(f); render(); return; }
    if (b.dataset.look) { const [list, i, k] = b.dataset.look.split(":"); listOf(list)[Number(i)].look = k; render(); return; }
    if (b.dataset.size) { const [list, i, k] = b.dataset.size.split(":"), f = listOf(list)[Number(i)]; if (k === "normal") delete f.size; else f.size = k; render(); return; }
    if (b.dataset.ltype) { const [i, t] = b.dataset.ltype.split(":"); shape.levels[Number(i)].type = t; render(); return; }
    if (b.dataset.libtype) { const [, i, t] = b.dataset.libtype.split(":"); own[Number(i)].type = t; render(); return; }
    if (b.dataset.unown !== undefined) { own.splice(Number(b.dataset.unown), 1); picking = ""; render(); return; }
    if (b.dataset.pick) { picking = picking === b.dataset.pick ? "" : b.dataset.pick; render(); host.querySelector(".shpick button")?.focus(); return; }
    if (b.dataset.into) { const at = addTo(picking, b.dataset.into); picking = ""; render(); if (at) focusName(at); return; }
    if (b.dataset.add === "level") { const l = { key: newKey("l"), name: app.t("shape.newLevel", { n: shape.levels.length + 1 }), type: "object", fields: [] }; unfolded.add(l); shape.levels.push(l); render(); focusName(`levels:${shape.levels.length - 1}`); return; }
    if (b.dataset.add === "view") {
      const taken = new Set(views.map((v) => v.key));
      let key = "view" + (views.length + 1);
      for (let n = views.length + 2; taken.has(key); n++) key = "view" + n;
      views.push({ key, name: app.t("view.newName", { n: views.length + 1 }), by: [] });
      render();
      const el = host.querySelector(`[data-vname="${views.length - 1}"]`);
      if (el) { el.focus(); el.select(); }
      return;
    }
    if (b.dataset.lreset) { const [list, i, part] = b.dataset.lreset.split(":"), at = list + ":" + i; delete layoutAt(at)[part]; tidyLayout(kindAt(at)); render(); return; }
    if (b.dataset.lmove) {
      const [list, i, s, by] = b.dataset.lmove.split(":"), l = layoutAt(list + ":" + i), page = [...(l.page || PAGE_SECTIONS)], j = page.indexOf(s), k = j + Number(by);
      if (j >= 0 && k >= 0 && k < page.length) [page[j], page[k]] = [page[k], page[j]];
      l.page = page;
      render();
      return;
    }
    if (b.dataset.vremove !== undefined) { views.splice(Number(b.dataset.vremove), 1); render(); return; }
    if (b.dataset.vdrop) { const [i, j] = b.dataset.vdrop.split(":").map(Number); views[i].by.splice(j, 1); render(); return; }
    if (b.dataset.vmove) {
      const [i, j, by] = b.dataset.vmove.split(":").map(Number), a = views[i].by, k = j + by;
      if (k >= 0 && k < a.length) [a[j], a[k]] = [a[k], a[j]];
      render();
      return;
    }
    if (b.dataset.add === "custom") { own.push({ name: app.t("shape.newField") + (own.length ? " " + (own.length + 1) : ""), type: "string" }); render(); const el = host.querySelector(`[data-libname="c:${own.length - 1}"]`); if (el) { el.focus(); el.select(); } return; }
    if (b.hasAttribute("data-cancel")) { o.onCancel(); return; }
    if (b.hasAttribute("data-save")) {
      const out = output();
      if (!out.kinds.length) { say("shape.err.noTerm"); return; }
      const names = [];
      const all = (fs) => { for (const f of fs) { names.push(f.name.trim()); if (f.children) all(f.children); } };
      all([...out.top, ...out.levels.flatMap((l) => l.fields), ...out.kinds.flatMap((k) => k.fields)]);
      if ([...names, ...out.levels.map((l) => l.name.trim()), ...out.kinds.map((k) => k.name.trim())].some((x) => !x)) { say("shape.err.empty"); return; }
      /* names meet in one JSON object: a place's fields with its kinds and the layer under it; an object's own fields;
         a kind's name is its entries' wherever they are, so no two kinds share one */
      const sameIn = (fs, extra = []) => { const here = [...fs.map((f) => f.name.trim()), ...extra]; return new Set(here).size !== here.length || fs.some((f) => f.children && sameIn(f.children)); };
      const kindsAt = (at) => out.kinds.filter((k) => k.at === at).map((k) => k.name.trim());
      const clash = sameIn(out.top, [...kindsAt(-1), ...(out.levels[0] ? [out.levels[0].name.trim()] : [])]) ||
        out.levels.some((l, i) => sameIn(l.fields, [...kindsAt(i), ...(out.levels[i + 1] ? [out.levels[i + 1].name.trim()] : [])])) ||
        out.kinds.some((k) => sameIn(k.fields)) || new Set(out.levels.map((l) => l.name.trim())).size !== out.levels.length ||
        new Set(out.kinds.map((k) => k.name.trim())).size !== out.kinds.length;
      if (clash) { say("shape.err.same"); return; }
      /* a view: named, its names its own, grouping by one way at least */
      if (out.views.some((v) => !v.name.trim() || !v.by.length) || new Set(out.views.map((v) => v.name.trim())).size !== out.views.length) { say("view.err"); return; }
      const trim = (f) => ({ ...f, name: f.name.trim(), ...(f.children ? { children: f.children.map(trim) } : {}) });
      o.onSave({ levels: out.levels.map((l) => ({ ...l, name: l.name.trim(), fields: l.fields.map(trim) })), top: out.top.map(trim), kinds: out.kinds.map((k) => ({ ...k, name: k.name.trim(), fields: k.fields.map(trim) })), views: out.views.map((v) => ({ ...v, name: v.name.trim() })) });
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
      if (drag.lib === "term" || (drag.list && isKind(listOf(drag.list)[drag.i]))) return !id.includes("/");
      return !drag.list || !id.startsWith(drag.list + "/" + drag.i);
    };
    return lists.find((l) => fine(l.dataset.drop)) || null;
  };
  /* a folded row held under a drag opens, so a field can go in it */
  let spring = null, springT = 0;
  host.addEventListener("dragover", (e) => {
    const shut = e.target.closest && e.target.closest(".shrow.shfolded");
    if (shut !== spring) {
      clearTimeout(springT);
      spring = shut;
      if (shut && !(drag && drag.list === shut.dataset.list && drag.i === Number(shut.dataset.i))) springT = setTimeout(() => { if (spring === shut) setFold(shut, true); }, 600);
    }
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
  host.addEventListener("dragend", () => { drag = null; clearTimeout(springT); spring = null; for (const x of host.querySelectorAll(".over")) x.classList.remove("over"); });
  render();
  return { shape: () => output(), refresh: refreshPreview };
}
