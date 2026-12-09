// SPDX-License-Identifier: Apache-2.0
// A dictionary as the page keeps it (src/page/domain/glossary/dictionary.js), as the repository's rows, and back:
// - **the shape as rows**: its levels, its kinds of entries (each named, on a level or the top), and its fields (the
//   top's, each level's, each kind's), an object field's or an array of objects' fields under it (`parent`), in their
//   order (`position`), each with how the page shows it (`look`, `size`);
// - **a kind's layout**: the field beside its entries' names (`label`), whether it says its cards' fields and its
//   page's sections (`card_set`, `page_set`: a list of none is not a list unsaid), and those lists in order
//   (`kindLayout`);
// - **its views**: each its number, key and name, and its ways to group by in order (`view_by`);
// - **the instances**: an item for each group of the levels' tree (대분류 › 중분류 › …) and each entry, the groups by
//   their parent and name, an entry of its kind under the group of the level its kind is on;
// - **the values**, a row each in the table of its primitive type (text, number, boolean, date), keyed by its item,
//   its field and `ord` (an array's element, 0 for a single value). An object, or an array, is a row of its own
//   (`composite`: that it is there, and an array's length), its values under it. A value that is not of its field's
//   type (a date field holding words, say) goes in its own type's table and is read back as it was.
// - **free values**: an object field the shape gives no fields of its own (the page takes it as JSON), or a list
//   holding lists or objects, is kept to its last value all the same: each part a row keyed also by its `path` (a JSON
//   pointer, "/name/0"), its objects and lists composites. Its keys come back in the order of their paths.
// Rows refer to each other by local numbers (`local`, from 0); the repository gives them their ids. What is kept is
// what the page keeps: values by the shape's fields (as the page's putRecord does), an empty list of dismissed forms
// dropped (as dictionaryJson does).

import { FIELD_ROLES } from "../../../page/domain/glossary/index.js";
import { ShapeError } from "../errors/index.js";

/** The kinds of a field's values. */
export const TYPES = Object.freeze(["string", "number", "boolean", "date", "array", "object"]);
/** The tables a value can be in, by the JavaScript value it is. */
export const VALUE_TABLES = Object.freeze(["text", "number", "boolean", "date"]);


const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Whether a text is a date PostgreSQL keeps as it is (YYYY-MM-DD, a real day, from year 1). */
export function isIsoDate(s) {
  const m = ISO_DATE.exec(s);
  if (!m || Number(m[1]) < 1) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/* the table a single value goes in: its own type's, a date as a date only where its field is one */
function tableOf(v, type) {
  if (v === null) return type === "number" ? "number" : type === "boolean" ? "boolean" : type === "date" ? "date" : "text";
  if (typeof v === "string") return type === "date" && isIsoDate(v) ? "date" : "text";
  if (typeof v === "number") { if (!Number.isFinite(v)) throw new ShapeError("a number that is not finite: " + v); return "number"; }
  if (typeof v === "boolean") return "boolean";
  throw new ShapeError("a list or an object where a single value belongs");
}

/**
 * The rows of a dictionary.
 * @param {any} dict a dictionary of version 4, as the page keeps it
 */
export function dictionaryRows(dict) {
  if (!dict || typeof dict !== "object") throw new ShapeError("no dictionary");
  if (dict.version !== 4) throw new ShapeError("a dictionary of version 4 is kept; this one is version " + dict.version);
  if (typeof dict.id !== "string" || !dict.id) throw new ShapeError("a dictionary has an id");
  const out = { dictionary: null, levels: [], kinds: [], kindLayout: [], views: [], viewBy: [], fields: [], items: [], groups: [], terms: [], text: [], number: [], boolean: [], date: [], composite: [], dismissed: [] };
  const levels = dict.levels || [];
  out.dictionary = {
    page_key: dict.id, name: String(dict.name ?? ""),
    readme: typeof dict.readme === "string" ? dict.readme : null, created_ms: Number(dict.created) || 0, changed_ms: Number(dict.changed) || 0,
  };
  const kinds = Array.isArray(dict.kinds) ? dict.kinds : [];
  kinds.forEach((k, i) => {
    if (!k || typeof k.key !== "string" || !k.key) throw new ShapeError("a kind of entry has a key");
    if (kinds.findIndex((x) => x.key === k.key) !== i) throw new ShapeError(`two kinds of entry have the key ${k.key}`);
    if (!Number.isInteger(k.at) || k.at < -1 || k.at >= levels.length) throw new ShapeError(`the kind ${k.key} is on no level there is`);
    const l = k.layout || {};
    out.kinds.push({ kind_no: i, key: k.key, name: String(k.name ?? ""), level_no: k.at < 0 ? null : k.at, label: typeof l.label === "string" ? l.label : null, card_set: Array.isArray(l.card), page_set: Array.isArray(l.page) });
    for (const part of ["card", "page"]) if (Array.isArray(l[part])) l[part].forEach((key, ord) => { out.kindLayout.push({ kind_no: i, part, ord, key: String(key) }); });
  });
  /* the views: as the page keeps them (viewsOf), so a key once and the ways as written */
  const views = Array.isArray(dict.views) ? dict.views : [];
  views.forEach((v, i) => {
    if (!v || typeof v.key !== "string" || !v.key) throw new ShapeError("a view has a key");
    if (views.findIndex((x) => x.key === v.key) !== i) throw new ShapeError(`two views have the key ${v.key}`);
    out.views.push({ view_no: i, key: v.key, name: String(v.name ?? "") });
    (Array.isArray(v.by) ? v.by : []).forEach((b, ord) => { out.viewBy.push({ view_no: i, ord, source: String(b) }); });
  });

  /* the fields, depth first, each under its parent */
  let fieldNo = 0;
  const addFields = (list, owner, levelNo, parent, inArray, kindNo = null) => {
    const byKey = new Map();
    (list || []).forEach((f, position) => {
      if (!f || typeof f.key !== "string" || !f.key) throw new ShapeError("a field has a key");
      if (!TYPES.includes(f.type)) throw new ShapeError(`the field ${f.key} has the type ${f.type}, not one of ${TYPES.join(", ")}`);
      if (byKey.has(f.key)) throw new ShapeError(`two fields have the key ${f.key}`);
      /* a role is one the page knows (FIELD_ROLES): a role the page adds is taken without a migration */
      if (f.role && !FIELD_ROLES.includes(f.role)) throw new ShapeError(`the field ${f.key} has the role ${f.role}, not one of ${FIELD_ROLES.join(", ")}`);
      const kids = Array.isArray(f.children) && f.children.length ? f.children : null;
      if (f.type === "array" && inArray) throw new ShapeError(`the list ${f.key} is inside a list of objects: one level of lists is kept`);
      const row = { local: fieldNo++, owner_kind: owner, level_no: levelNo, kind_no: kindNo, parent, key: f.key, name: String(f.name ?? ""), type: f.type, item_type: f.type === "array" ? (kids ? "object" : "string") : null, role: f.role ? String(f.role) : null, look: f.look ? String(f.look) : null, size: f.size ? String(f.size) : null, position, field: f, children: null };
      out.fields.push(row);
      byKey.set(f.key, row);
      if (kids && (f.type === "object" || f.type === "array")) row.children = addFields(kids, owner, levelNo, row.local, inArray || f.type === "array", kindNo);
    });
    return byKey;
  };
  const kindFields = new Map(kinds.map((k, i) => [k.key, addFields(k.fields, "term", null, null, false, i)]));
  const levelFields = levels.map((l, i) => {
    if (!l || typeof l.key !== "string" || !l.key) throw new ShapeError("a level has a key");
    out.levels.push({ level_no: i, key: l.key, name: String(l.name ?? ""), form: l.type === "array" ? "array" : "object" });
    return addFields(l.fields, "level", i, null, false);
  });
  addFields(dict.top, "top", null, null, false);

  /* the values of an item, by the fields they are of */
  const esc = (k) => String(k).replace(/~/g, "~0").replace(/\//g, "~1");
  const isScalar = (x) => x === null || typeof x !== "object";
  /* a value the shape says nothing of, to its last part: objects and lists as composites, the rest by their type */
  const putFree = (item, field, ord, path, v) => {
    if (Array.isArray(v)) {
      out.composite.push({ item, field, ord, path, kind: "array", length: v.length });
      v.forEach((x, i) => { putFree(item, field, ord, path + "/" + i, x); });
    } else if (v && typeof v === "object") {
      out.composite.push({ item, field, ord, path, kind: "object", length: null });
      for (const [k, x] of Object.entries(v)) putFree(item, field, ord, path + "/" + esc(k), x);
    } else out[tableOf(v, "string")].push({ item, field, ord, path, v });
  };
  const putValue = (item, row, ord, v) => {
    if (v === undefined) return;
    if (row.type === "object") {
      if (v === null || typeof v !== "object" || Array.isArray(v)) throw new ShapeError(`the field ${row.key} holds an object`);
      if (!row.children) { putFree(item, row.local, ord, "", v); return; }
      out.composite.push({ item, field: row.local, ord, path: "", kind: "object", length: null });
      for (const [k, x] of Object.entries(v)) { const c = row.children.get(k); if (c) putValue(item, c, ord, x); }
      return;
    }
    if (row.type === "array") {
      if (!Array.isArray(v)) throw new ShapeError(`the field ${row.key} holds a list`);
      if (!row.children && !v.every(isScalar)) { putFree(item, row.local, ord, "", v); return; }
      out.composite.push({ item, field: row.local, ord, path: "", kind: "array", length: v.length });
      v.forEach((x, i) => {
        if (row.children) {
          if (x === null || typeof x !== "object" || Array.isArray(x)) throw new ShapeError(`the list ${row.key} holds objects`);
          for (const [k, y] of Object.entries(x)) { const c = row.children.get(k); if (c) putValue(item, c, i, y); }
        } else out[tableOf(x, "string")].push({ item, field: row.local, ord: i, path: "", v: x });
      });
      return;
    }
    out[tableOf(v, row.type)].push({ item, field: row.local, ord, path: "", v });
  };
  const putValues = (item, fields, values) => { for (const [k, v] of Object.entries(values || {})) { const row = fields.get(k); if (row) putValue(item, row, 0, v); } };

  /* the groups' tree, a node a level's group under its parent */
  let itemNo = 0;
  const nodes = new Map();
  const groupAt = (at) => {
    let parent = null;
    for (let d = 0; d < at.length; d++) {
      const key = JSON.stringify(at.slice(0, d + 1));
      if (!nodes.has(key)) {
        const g = { item: itemNo++, level_no: d, parent, name: String(at[d] ?? ""), attrs_position: null };
        out.items.push({ local: g.item, kind: "group" });
        out.groups.push(g);
        nodes.set(key, g);
      }
      parent = nodes.get(key).item;
    }
    return parent === null ? null : nodes.get(JSON.stringify(at));
  };
  (dict.records || []).forEach((r, position) => {
    const kindNo = Math.max(0, kinds.findIndex((k) => k.key === r.kind));
    const kind = kinds[kindNo];
    if (!kind) throw new ShapeError("an entry where the dictionary has no kind of entry");
    const depth = kind.at + 1;
    const path = (r.path || []).slice(0, depth).map((x) => String(x ?? ""));
    while (path.length < depth) path.push("");
    const g = groupAt(path);
    const item = itemNo++;
    out.items.push({ local: item, kind: "term" });
    out.terms.push({ item, group: g ? g.item : null, kind_no: kindNo, record_no: r.id, name: String(r.name ?? ""), position });
    putValues(item, kindFields.get(kind.key), r.values);
  });
  (dict.groups || []).forEach((g, position) => {
    const lv = levels.findIndex((l) => l.key === g.level);
    if (lv < 0) return;
    const at = (g.at || []).slice(0, lv + 1).map((x) => String(x ?? ""));
    while (at.length < lv + 1) at.push("");
    const node = groupAt(at);
    node.attrs_position = position;
    putValues(node.item, levelFields[lv], g.values);
  });
  for (const [record, forms] of Object.entries(dict.dismissed || {})) {
    if (Array.isArray(forms)) forms.forEach((form, position) => { out.dismissed.push({ record_key: String(record), position, form: String(form) }); });
  }
  for (const f of out.fields) { delete f.field; delete f.children; }
  return out;
}

/**
 * A dictionary from its rows, as the page keeps it. Rows refer to each other by `id`s (any, as long as they agree).
 * @param {{ dictionary: any, levels: any[], fields: any[], groups: any[], terms: any[], text: any[], number: any[], boolean: any[], date: any[], composite: any[], dismissed: any[] }} rows
 */
export function dictionaryFromRows(rows) {
  const d = rows.dictionary;
  /* a field's number: the repository's id, or the local number rows are made with */
  const fid = (f) => f.id ?? f.local;
  const byParent = new Map();
  const ownerKey = (f) => `${f.owner_kind}|${f.level_no ?? ""}|${f.kind_no ?? ""}|${f.parent ?? ""}`;
  for (const f of rows.fields) { const k = ownerKey(f); if (!byParent.has(k)) byParent.set(k, []); byParent.get(k).push(f); }
  for (const list of byParent.values()) list.sort((a, b) => a.position - b.position);
  const kids = (f) => byParent.get(`${f.owner_kind}|${f.level_no ?? ""}|${f.kind_no ?? ""}|${fid(f)}`) || [];
  /* a field as the page keeps it: key, name, type, role, how it is shown when set, and an object's (or list of
     objects') children */
  const fieldOut = (f) => {
    const out = { key: f.key, name: f.name, type: f.type, role: f.role || "" };
    if (f.look) out.look = f.look;
    if (f.size) out.size = f.size;
    const c = kids(f);
    if (c.length) out.children = c.map(fieldOut);
    return out;
  };
  const list = (owner, levelNo, kindNo) => byParent.get(`${owner}|${levelNo ?? ""}|${kindNo ?? ""}|`) || [];

  const leaf = new Map(), composite = new Map(), freeKids = new Map();
  const at = (item, field, ord, path = "") => `${item}|${field}|${ord}|${path}`;
  const unesc = (k) => k.replace(/~1/g, "/").replace(/~0/g, "~");
  /* a free part's place under its parent: the parent's path, and its own */
  const underParent = (r) => {
    if (!r.path) return;
    const k = at(r.item, r.field, r.ord, r.path.slice(0, r.path.lastIndexOf("/")));
    if (!freeKids.has(k)) freeKids.set(k, []);
    freeKids.get(k).push(r.path);
  };
  for (const t of VALUE_TABLES) for (const r of rows[t]) { leaf.set(at(r.item, r.field, r.ord, r.path || ""), { t, v: r.v }); underParent(r); }
  for (const c of rows.composite) { composite.set(at(c.item, c.field, c.ord, c.path || ""), c); underParent(c); }
  const read = (r) => (r.v === null ? null : r.t === "number" ? Number(r.v) : r.v);
  /* a free value, from its path down */
  const freeAt = (item, field, ord, path) => {
    const c = composite.get(at(item, field, ord, path));
    if (!c) { const r = leaf.get(at(item, field, ord, path)); return r ? read(r) : undefined; }
    if (c.kind === "array") return Array.from({ length: c.length }, (_x, i) => { const v = freeAt(item, field, ord, path + "/" + i); return v === undefined ? null : v; });
    const o = {};
    for (const p of [...(freeKids.get(at(item, field, ord, path)) || [])].sort()) o[unesc(p.slice(path.length + 1))] = freeAt(item, field, ord, p);
    return o;
  };
  /* a field's value on an item at an ord, undefined when it has none */
  const valueAt = (item, f, ord) => {
    const id = fid(f), c = composite.get(at(item, id, ord)), children = kids(f);
    if (f.type === "object") {
      if (!c) return undefined;
      return children.length ? objectOf(item, children, ord) : freeAt(item, id, ord, "");
    }
    if (f.type === "array") {
      if (!c) return undefined;
      if (!children.length && freeKids.has(at(item, id, ord, ""))) return freeAt(item, id, ord, "");
      return Array.from({ length: c.length }, (_x, i) => {
        if (children.length) return objectOf(item, children, i);
        const r = leaf.get(at(item, id, i));
        return r ? read(r) : null;
      });
    }
    const r = leaf.get(at(item, id, ord));
    return r ? read(r) : undefined;
  };
  const objectOf = (item, fields, ord) => {
    const o = {};
    for (const f of fields) { const v = valueAt(item, f, ord); if (v !== undefined) o[f.key] = v; }
    return o;
  };

  const levels = [...rows.levels].sort((a, b) => a.level_no - b.level_no).map((l) => ({ key: l.key, name: l.name, type: l.form, fields: list("level", l.level_no).map(fieldOut) }));
  const groups = new Map(rows.groups.map((g) => [g.item, g]));
  const pathOf = (g) => { const p = []; for (let x = g; x; x = x.parent === null ? null : groups.get(x.parent)) p.unshift(x.name); return p; };
  /* a kind's layout: only what it says */
  const layoutRows = (no, part) => (rows.kindLayout || []).filter((x) => x.kind_no === no && x.part === part).sort((a, b) => a.ord - b.ord).map((x) => x.key);
  const layoutFrom = (k) => {
    const l = {};
    if (k.card_set) l.card = layoutRows(k.kind_no, "card");
    if (k.label !== null && k.label !== undefined) l.label = k.label;
    if (k.page_set) l.page = layoutRows(k.kind_no, "page");
    return Object.keys(l).length ? l : null;
  };
  const kinds = [...(rows.kinds || [])].sort((a, b) => a.kind_no - b.kind_no).map((k) => ({ no: k.kind_no, key: k.key, name: k.name, at: k.level_no ?? -1, fields: list("term", null, k.kind_no), layout: layoutFrom(k) }));
  const kindByNo = new Map(kinds.map((k) => [k.no, k]));
  const records = [...rows.terms].sort((a, b) => a.position - b.position).map((t) => {
    const path = t.group === null ? [] : pathOf(groups.get(t.group)), kind = kindByNo.get(t.kind_no ?? 0) || kinds[0];
    return { id: Number(t.record_no), kind: kind.key, path, name: t.name, values: objectOf(t.item, kind.fields, 0) };
  });
  const attrGroups = rows.groups.filter((g) => g.attrs_position !== null && g.attrs_position !== undefined).sort((a, b) => a.attrs_position - b.attrs_position)
    .map((g) => ({ level: levels[g.level_no].key, at: pathOf(g), values: objectOf(g.item, list("level", g.level_no), 0) }));
  const dismissed = {};
  for (const r of [...rows.dismissed].sort((a, b) => a.position - b.position)) {
    if (!dismissed[r.record_key]) dismissed[r.record_key] = [];
    dismissed[r.record_key].push(r.form);
  }
  const byOf = (no) => (rows.viewBy || []).filter((b) => b.view_no === no).sort((a, b) => a.ord - b.ord).map((b) => b.source);
  const views = [...(rows.views || [])].sort((a, b) => a.view_no - b.view_no).map((v) => ({ key: v.key, name: v.name, by: byOf(v.view_no) }));
  const dict = {
    id: d.page_key, name: d.name, version: 4, views, levels, top: list("top", null).map(fieldOut),
    kinds: kinds.map((k) => ({ key: k.key, name: k.name, at: k.at, fields: k.fields.map(fieldOut), ...(k.layout ? { layout: k.layout } : {}) })), records, groups: attrGroups, created: Number(d.created_ms), changed: Number(d.changed_ms),
  };
  if (d.readme !== null && d.readme !== undefined) dict.readme = d.readme;
  if (Object.keys(dismissed).length) dict.dismissed = dismissed;
  return dict;
}
