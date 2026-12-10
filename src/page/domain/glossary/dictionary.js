// SPDX-License-Identifier: Apache-2.0
// A dictionary made in the page: a shape, then records filled into it.
//
// The shape:
// - **Levels:** the groups a term sits under, outermost first (대분류 → 중분류 → 소분류 → …), as many as the person
//   wants, each named by them. A level is written in JSON as an object keyed by its groups' names, or as an array of
//   groups each naming itself (`type`). A level can carry its own **attributes** (fields of the group itself: a 소분류's
//   owner, its description), beside the level under it.
// - **Kinds of entries:** each an object field (named as its entries are called: 용어, Term, Code value) keyed by
//   its entries' names, put on the layer its entries belong to, or at the top; its **fields** are its entries'. A
//   dictionary has one or more, each on any layer (`kinds`: key, name, `at` the layer, -1 the top, fields). In the file
//   (version 5, `definitionJson`) the shape is one tree of fields: each level a field of role `group` holding the level
//   under it, each kind a field of role `term`, each where it is put.
// - **Fields** anywhere (at the top, on a layer, in a term) may be objects holding fields of their own, as deep as
//   wanted.
//
// A field has a JSON **type** (string, number, boolean, date, array, object) and may have a **role** that tells the
// page what it means: synonyms, Korean name, formula, data type, definition, owner, sensitive; a note beside the
// definition; the sources the definition follows (standards, laws, regulators, textbooks: international ones, and those
// of any country but Korea); the definition, note and sources in Korean, which the page shows first when it speaks Korean; and the
// 공공데이터 공통표준 the term maps to (its standard term, abbreviation, domain, and whether the term is registered or
// composed of standard words). A field with no role is the person's own (a custom field): kept, shown and exported,
// but not read for meaning.
//
// A record is one entry: its kind, its place under the levels down to its kind's (a name a level, "" where it has none),
// its name, and its kind's fields' values. A group's attributes are kept apart, by the level and the names above it (`groups`). The rest of the page
// (usage, Ask, the space of meaning, the pivot, Ossie) reads a dictionary as terms (`dictionaryTerms`), each role
// saying which value is the synonyms, the formula, and so on.

/** What a field can mean to the page. */
export const FIELD_ROLES = Object.freeze(["synonyms", "korean", "formula", "type", "about", "owner", "sensitive", "note", "sources", "aboutKo", "noteKo", "sourcesKo", "commonStd"]);
/** The JSON types of a field's values. */
export const FIELD_TYPES = Object.freeze(["string", "number", "boolean", "date", "array", "object"]);
/**
 * How a field's value is shown on a term's card (랜덤, the term of the day) and page: as written, in a quote (the
 * theme's, as a note), as chips, as a list, in a fixed-width font, as a code block, in bold, muted, or left off the
 * cards; and its size. Set in
 * the shape (설정), kept with the field; a field without one is shown by its type (a list as chips, a number fixed).
 */
export const FIELD_LOOKS = Object.freeze(["plain", "quote", "chips", "bullets", "code", "codeblock", "bold", "muted", "hidden"]);
export const FIELD_SIZES = Object.freeze(["small", "normal", "large"]);
/** The type a role's values have. */
export const ROLE_TYPE = Object.freeze({ synonyms: "array", korean: "string", formula: "string", type: "string", about: "string", owner: "string", sensitive: "boolean", note: "string", sources: "array", aboutKo: "string", noteKo: "string", sourcesKo: "array", commonStd: "object" });
/** The parts of a 공통표준 field (role commonStd): the standard term, its abbreviation, its domain, and the basis. */
export const COMMON_STD_FIELDS = Object.freeze([
  { key: "term", name: "term", type: "string", role: "" },
  { key: "abbr", name: "abbreviation", type: "string", role: "" },
  { key: "domain", name: "domain", type: "string", role: "" },
  { key: "basis", name: "basis", type: "string", role: "" },
]);
/* the kinds of the first version, as role and type */
const V1_KIND = { synonyms: ["synonyms", "array"], korean: ["korean", "string"], formula: ["formula", "string"], type: ["type", "string"], about: ["about", "string"], owner: ["owner", "string"], sensitive: ["sensitive", "boolean"], text: ["", "string"], list: ["", "array"] };

/**
 * @typedef {{ key: string, name: string, type: string, role: string, children?: Field[] }} Field
 * @typedef {{ key: string, name: string, type: "object" | "array", fields: Field[] }} Level
 * @typedef {{ card?: string[], label?: string, page?: string[] }} Layout how a kind's entries are shown, when it says:
 *   the fields its cards show (`card`, by key, in order), the field beside its name in the tree and on its page
 *   (`label`), its page's sections (`page`, PAGE_SECTIONS, in order; one not listed left off)
 * @typedef {{ key: string, name: string, at: number, fields: Field[], layout?: Layout }} Kind a kind of entry: named as
 *   its entries are called, on the layer they belong to (`at`, -1 the top), with their fields, and its layout
 * @typedef {{ id: number, kind: string, path: string[], name: string, values: Record<string, any> }} DictRecord
 * @typedef {{ level: string, at: string[], values: Record<string, any> }} Group
 * @typedef {{ key: string, name: string, by: string[] }} View a grouping of the same entries, another way than their
 *   places: by each of `by` in turn, outermost first: `kind` (their kind), `level:<key>` (their group at a level),
 *   `field:<key>` (a field's value; a list's each value), `use:folder` or `use:family` (the top folders, or the kinds
 *   of file, of the documents of the folder open that use them)
 * @typedef {{ levels: any[], top?: any[], kinds?: any[], views?: any[], termAt?: number, termLabel?: string, fields?: any[] }} ShapeIn a
 *   shape: its kinds, or (as earlier versions wrote it) its one term's place, name and fields; its views, when given
 * @typedef {{ id: string, name: string, version: 4, levels: Level[], top: Field[], kinds: Kind[], views: View[],
 *   records: DictRecord[], groups: Group[], created: number, changed: number, readme?: string,
 *   dismissed?: Record<string, string[]> }} Dictionary dismissed: by a record's id, the inferred forms (as normalName
 *   compares them) dismissed for its term
 */

let keySeq = 0;
/** A key for a new level or field, unique within the page's run. */
export const newKey = (prefix) => prefix + Date.now().toString(36) + (keySeq++).toString(36);

/** A field as this version keeps it: one of the first version (a `kind`) given its role and type. */
export function fieldOf(f) {
  let out;
  if (f.type && FIELD_TYPES.includes(f.type)) out = { key: f.key, name: f.name, type: f.type, role: FIELD_ROLES.includes(f.role) ? f.role : "" };
  else { const [role, type] = V1_KIND[f.kind] || ["", "string"]; out = { key: f.key, name: f.name, type, role }; }
  /* an object holds fields of its own */
  if (out.type === "object" && Array.isArray(f.children) && f.children.length) out.children = f.children.map(fieldOf);
  /* how it is shown, when set */
  if (FIELD_LOOKS.includes(f.look)) out.look = f.look;
  if (f.size === "small" || f.size === "large") out.size = f.size;
  return out;
}
/** A level as this version keeps it. */
export function levelOf(l) {
  return { key: l.key, name: l.name, type: l.type === "array" ? "array" : "object", fields: (l.fields || []).map(fieldOf) };
}

/** The sections of an entry's page, in the order shown when its kind's layout does not say: its fields, its standard
 * column, its formula run on the folder, its columns in the company's database, its use (by name, folder, kind of file,
 * values), columns named near it, the documents mentioning it, the forms inferred, its columns, the words near it. */
export const PAGE_SECTIONS = ["fields", "standard", "formula", "database", "use", "near", "mentions", "inferred", "columns", "related"];
/**
 * A kind's layout as this version keeps it: only what it says, each part as it can be read; nothing when it says
 * nothing.
 * @param {any} l
 * @returns {Layout | undefined}
 */
export function layoutOf(l) {
  if (!l || typeof l !== "object") return undefined;
  const keys = (xs) => [...new Set((Array.isArray(xs) ? xs : []).filter((x) => typeof x === "string" && x))];
  const out = {};
  if (Array.isArray(l.card)) out.card = keys(l.card);
  if (typeof l.label === "string" && l.label) out.label = l.label;
  if (Array.isArray(l.page)) out.page = keys(l.page).filter((s) => PAGE_SECTIONS.includes(s));
  return Object.keys(out).length ? out : undefined;
}
/** Where a view can take an entry's group from in the folder open: its documents' top folders, their kinds of file. */
export const VIEW_USES = ["folder", "family"];
/* a view's `by` that can be read: a kind, a level's or a field's key, a use */
const viewBy = (s) => s === "kind" || /^(level|field):./.test(s) || VIEW_USES.some((u) => s === "use:" + u);
/**
 * Views as this version keeps them: each with a key of its own, a name, and the ways it groups by that it can read.
 * @param {any[]} list
 * @returns {View[]}
 */
export function viewsOf(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).filter((v) => v && typeof v === "object").map((v, i) => {
    const base = String(v.key || "v" + (i + 1));
    let key = base;
    for (let n = 2; seen.has(key); n++) key = base + n;
    seen.add(key);
    return { key, name: String(v.name || key), by: (Array.isArray(v.by) ? v.by : []).map(String).filter(viewBy) };
  });
}

/** The shape a company's dictionary of terms usually has, to start from. */
export function defaultShape() {
  const lv = (key, name) => ({ key, name, type: "object", fields: [] });
  return {
    levels: [lv("l1", "대분류"), lv("l2", "중분류"), lv("l3", "소분류")],
    top: [],
    termAt: 2,
    termLabel: "용어",
    fields: [
      { key: "synonyms", name: "유사어", type: "array", role: "synonyms" },
      { key: "formula", name: "계산식", type: "string", role: "formula" },
      { key: "korean", name: "한글명", type: "string", role: "korean" },
      { key: "about", name: "정의", type: "string", role: "about" },
    ],
  };
}

/**
 * A new, empty dictionary.
 * @param {string} name
 * @param {ShapeIn} [shape]
 * @returns {Dictionary}
 */
export function newDictionary(name, shape = defaultShape(), now = Date.now()) {
  return { id: newKey("d"), name: String(name || "").trim() || "사전", version: 4, views: [], ...shapeOf(shape), records: [], groups: [], created: now, changed: now };
}
/**
 * A shape as this version keeps it: its kinds, each on a layer that is there; one of an earlier version (one term, on
 * the layer `termAt`, after the last layer when it says none, none at all at -2) as its one kind, keyed `term`.
 * @param {ShapeIn} shape
 * @returns {{ levels: Level[], top: Field[], kinds: Kind[], views?: View[] }}
 */
export function shapeOf(shape) {
  const levels = (shape.levels || []).map(levelOf);
  const fit = (at) => (Number.isInteger(at) ? Math.max(-1, Math.min(at, levels.length - 1)) : levels.length - 1);
  const given = Array.isArray(shape.kinds) ? shape.kinds
    : Number.isInteger(shape.termAt) && shape.termAt < -1 ? []
    : [{ key: "term", name: shape.termLabel, at: shape.termAt, fields: shape.fields }];
  /* each kind's key its own: a second of the same key given a number */
  const seen = new Set();
  const kinds = given.filter(Boolean).map((k) => {
    const base = String(k.key || "term");
    let key = base;
    for (let n = 2; seen.has(key); n++) key = base + n;
    seen.add(key);
    const layout = layoutOf(k.layout);
    return { key, name: String(k.name || "용어"), at: fit(k.at), fields: (k.fields || []).map(fieldOf), ...(layout ? { layout } : {}) };
  });
  return { levels, top: (shape.top || []).map(fieldOf), kinds, ...(Array.isArray(shape.views) ? { views: viewsOf(shape.views) } : {}) };
}

/** A dictionary kept by an earlier version, as this one keeps it: its one term its one kind, its records of it. */
export function upgrade(dict) {
  if (dict.version === 4) return Array.isArray(dict.views) ? dict : { ...dict, views: [] };
  const { termAt: _a, termLabel: _l, fields: _f, ...rest } = dict;
  const s = shapeOf(dict), first = s.kinds[0] ? s.kinds[0].key : "term";
  return { ...rest, version: 4, views: [], ...s, groups: dict.groups || [], records: (dict.records || []).map((r) => (r.kind ? r : { ...r, kind: first })) };
}
/**
 * A kind of entry of a dictionary: by its key, or a record's (its `kind`); the first when it names none there is.
 * @param {Dictionary} dict
 * @param {string | { kind?: string }} [k]
 * @returns {Kind | undefined}
 */
export function entryKind(dict, k) {
  const key = typeof k === "string" ? k : k && k.kind;
  return dict.kinds.find((x) => x.key === key) || dict.kinds[0];
}
/** The fields of a record's kind (or of a kind, by its key): none when the dictionary has no kind. */
export const entryFields = (dict, k) => { const kind = entryKind(dict, k); return kind ? kind.fields : []; };
/**
 * The layers an entry's place runs through: those down to the one its kind is on (a kind, its key, or a record).
 * Without one, down to the deepest any kind is on: the layers the dictionary's tree has groups at.
 * @param {Dictionary} dict
 * @param {string | Kind | { kind?: string }} [k]
 */
export const termLevels = (dict, k) => {
  const at = k === undefined ? Math.max(-1, ...dict.kinds.map((x) => x.at)) : k && typeof k === "object" && Number.isInteger(k.at) ? k.at : (entryKind(dict, k) || { at: -1 }).at;
  return dict.levels.slice(0, at + 1);
};

/**
 * A value as a field of `type` keeps it: a list for arrays, true or false for booleans, a number or null for numbers,
 * YYYY-MM-DD for a date it can read, an object for objects (read from JSON when it is text), else text.
 * @param {any} v
 * @param {string} type
 */
export function valueAs(v, type) {
  if (type === "array") return (Array.isArray(v) ? v : String(v ?? "").split(/[,;/、·\n]/)).map((s) => String(s).trim()).filter(Boolean);
  if (type === "boolean") return v === true || /^(y|yes|true|1|o|예|네|민감|있음)$/i.test(String(v ?? "").trim());
  if (type === "number") {
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    const t = String(v ?? "").replace(/[,\s₩$]/g, "");
    return t === "" || Number.isNaN(Number(t)) ? null : Number(t);
  }
  if (type === "date") {
    const t = String(v ?? "").trim(), m = /^(\d{4})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})/.exec(t);
    return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : t;
  }
  if (type === "object") {
    if (v && typeof v === "object" && !Array.isArray(v)) return v;
    try { const o = JSON.parse(String(v ?? "")); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (_e) { return {}; }
  }
  return Array.isArray(v) ? v.join(", ") : String(v ?? "").trim();
}
/* values kept as their fields say, an object with fields of its own by them in turn */
const valuesFor = (fields, values) => {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  return Object.fromEntries(Object.entries(values || {}).filter(([k]) => byKey.has(k)).map(([k, v]) => {
    const f = byKey.get(k);
    return [k, f.children ? valuesFor(f.children, valueAs(v, "object")) : valueAs(v, f.type)];
  }));
};

/**
 * A dictionary with a new shape, its records and groups kept: each record keeps its place at the levels that stay (by
 * key), a new level is empty, a field taken away takes its values with it, a kind taken away its records, and a value
 * whose field changed type is read again as the new type.
 * @param {Dictionary} dict
 * @param {ShapeIn} shape
 * @returns {Dictionary}
 */
export function reshape(dict, shape, now = Date.now()) {
  dict = upgrade(dict);
  const next = shapeOf(shape), levels = next.levels;
  const kindNext = new Map(next.kinds.map((k) => [k.key, k]));
  /* each record's group at every level it had, by the level's key: above its kind in its path, and those now below it
     kept with it (held), so a level moved below the kind and back again has its values still; a level removed takes
     its values with it */
  const hadOf = new Map(dict.records.map((r) => {
    const had = { ...(r.held || {}) };
    dict.levels.forEach((l, i) => { if (i < r.path.length && r.path[i]) had[l.key] = r.path[i]; });
    return [r.id, had];
  }));
  /* a field moved between a kind and a level (or from one level or kind to another) fitted to its new place as well
     as it can be: each entry's value is its own, or its group's where the field was the group's; a group's value is
     the one most of its entries have. A field gone takes its values with it. Places are "k:" a kind, "l:" a level: two
     kinds may each have a field of one key. */
  const placesOf = (sh) => {
    const m = new Map();
    const add = (k, at) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(at); };
    for (const k of sh.kinds) for (const f of k.fields) add(f.key, "k:" + k.key);
    for (const l of sh.levels) for (const f of l.fields) add(f.key, "l:" + l.key);
    return m;
  };
  const oldPlaces = placesOf(dict), newPlaces = placesOf(next);
  /* [key, from, to]: where a key is now that it was not, from where it was and is no longer */
  const moved = [];
  for (const [k, now_] of newPlaces) {
    const was = oldPlaces.get(k);
    if (!was) continue;
    const from = [...was].find((x) => !now_.has(x));
    if (from) for (const to of now_) if (!was.has(to)) moved.push([k, from, to]);
  }
  const groupKey = (lk, at) => lk + "\u0001" + at.join("\u0000");
  const oldGroups = new Map(dict.groups.map((g) => [groupKey(g.level, g.at), g.values]));
  const atOf = (lks, had, lk) => lks.slice(0, lks.indexOf(lk) + 1).map((k) => had[k] || "");
  const oldKeys = dict.levels.map((l) => l.key), newKeys = levels.map((l) => l.key);
  const oldValue = (r, k, from) => {
    if (from.startsWith("k:")) return r.kind === from.slice(2) ? r.values[k] : undefined;
    const lk = from.slice(2), v = oldGroups.get(groupKey(lk, atOf(oldKeys, hadOf.get(r.id), lk)));
    return v ? v[k] : undefined;
  };
  const filled = (v) => !(v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length));
  const records = [];
  for (const { held, ...r } of dict.records) {
    const kind = kindNext.get(r.kind);
    if (!kind) continue;
    const had = hadOf.get(r.id);
    const values = { ...r.values };
    for (const [k, from, to] of moved) if (to === "k:" + kind.key) { const v = oldValue(r, k, from); if (filled(v)) values[k] = v; }
    const below = levels.slice(kind.at + 1).filter((l) => had[l.key]);
    records.push({ ...r, path: levels.slice(0, kind.at + 1).map((l) => had[l.key] || ""), values: valuesFor(kind.fields, values), ...(below.length ? { held: Object.fromEntries(below.map((l) => [l.key, had[l.key]])) } : {}) });
  }
  const byKey = new Map(levels.map((l) => [l.key, l]));
  const groupsBy = new Map();
  for (const g of dict.groups.filter((x) => byKey.has(x.level))) {
    const old = new Map(dict.levels.map((l, i) => [l.key, g.at[i] || ""]));
    const depth = levels.findIndex((l) => l.key === g.level);
    const at = levels.slice(0, depth + 1).map((l) => old.get(l.key) || "");
    groupsBy.set(groupKey(g.level, at), { level: g.level, at, values: { ...g.values } });
  }
  /* a field moved onto a level: each of its groups given the value most of its entries have, where it has none */
  const deepest = Math.max(-1, ...next.kinds.map((k) => k.at));
  for (const [k, from, to] of moved) {
    if (!to.startsWith("l:")) continue;
    const lk = to.slice(2);
    if (newKeys.indexOf(lk) > deepest) continue;
    const counts = new Map();
    for (const r of dict.records) {
      const v = oldValue(r, k, from);
      if (!filled(v)) continue;
      const gk = groupKey(lk, atOf(newKeys, hadOf.get(r.id), lk)), s = JSON.stringify(v);
      if (!counts.has(gk)) counts.set(gk, new Map());
      const c = counts.get(gk);
      c.set(s, (c.get(s) || 0) + 1);
    }
    for (const [gk, c] of counts) {
      const [best] = [...c].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
      const [, path] = gk.split("\u0001"), at = path.split("\u0000");
      const g = groupsBy.get(gk) || { level: lk, at, values: {} };
      if (!filled(g.values[k])) g.values[k] = JSON.parse(best);
      groupsBy.set(gk, g);
    }
  }
  const groups = [...groupsBy.values()].map((g) => ({ ...g, values: valuesFor(byKey.get(g.level).fields, g.values) }));
  return { ...dict, ...next, records, groups, changed: now };
}

/**
 * Adds or replaces a record (by id; a new one when its id is missing or negative), of its kind (the one it was, else
 * the dictionary's first, when it names none there is).
 * @param {Dictionary} dict
 * @param {{ id?: number, kind?: string, path: string[], name: string, values?: Record<string, any>, held?: Record<string, string> }} rec
 * @returns {Dictionary}
 */
export function putRecord(dict, rec, now = Date.now()) {
  dict = upgrade(dict);
  const id = rec.id !== undefined && rec.id >= 0 ? rec.id : dict.records.reduce((m, r) => Math.max(m, r.id + 1), 0);
  const was = dict.records.find((r) => r.id === id);
  const kind = entryKind(dict, rec.kind && dict.kinds.some((k) => k.key === rec.kind) ? rec.kind : was ? was.kind : undefined);
  if (!kind) throw new Error("no-kind");
  const clean = {
    id, kind: kind.key,
    path: termLevels(dict, kind).map((_l, i) => String((rec.path || [])[i] || "").trim()),
    name: String(rec.name || "").trim(),
    values: valuesFor(kind.fields, rec.values),
  };
  /* its groups at the levels below its kind (reshape), kept: given, or as the record had them */
  const held = rec.held || (was && was.held);
  if (held && typeof held === "object" && Object.keys(held).length) clean.held = Object.fromEntries(Object.entries(held).map(([k, v]) => [k, String(v)]));
  if (!clean.name) throw new Error("no-name");
  const records = dict.records.some((r) => r.id === clean.id) ? dict.records.map((r) => (r.id === clean.id ? clean : r)) : [...dict.records, clean];
  return { ...dict, records, changed: now };
}

/** The dictionary without a record. */
export function removeRecord(dict, id, now = Date.now()) {
  return { ...upgrade(dict), records: dict.records.filter((r) => r.id !== id), changed: now };
}

/**
 * Sets a group's attributes: the group of `level` named by `at` (its name and those above it, outermost first).
 * @param {Dictionary} dict
 * @param {string} level a level's key
 * @param {string[]} at
 * @param {Record<string, any>} values
 */
export function putGroup(dict, level, at, values, now = Date.now()) {
  dict = upgrade(dict);
  const l = dict.levels.find((x) => x.key === level);
  if (!l) throw new Error("no-level");
  const key = at.join("\u0000"), clean = { level, at: at.map((s) => String(s || "").trim()), values: valuesFor(l.fields, values) };
  const groups = dict.groups.filter((g) => !(g.level === level && g.at.join("\u0000") === key)).concat([clean]);
  return { ...dict, groups, changed: now };
}
/** A group's attributes, or {}. */
export function groupValues(dict, level, at) {
  const key = at.join("\u0000"), g = (dict.groups || []).find((x) => x.level === level && x.at.join("\u0000") === key);
  return g ? g.values : {};
}

/* the words beside an entry's name: its kind's layout's label field's value (a list's first), else its Korean name */
const labelOf = (dict, r) => {
  const kind = entryKind(dict, r), key = kind && kind.layout && kind.layout.label;
  /* without a label said, the 한글명, unless it is set hidden (a label said is shown whatever its look) */
  if (!key) { const f = entryFields(dict, r).find((x) => x.role === "korean"); return f && f.look !== "hidden" ? String(r.values[f.key] || "") : ""; }
  const v = r.values[key];
  return Array.isArray(v) ? String(v[0] ?? "") : v === undefined || v === null || typeof v === "object" ? "" : String(v);
};

/**
 * The dictionary's records as the page's terms (domain/glossary's Term), each of every kind: the first field of each
 * role of its kind gives the term's synonyms, 한글명, formula, type, definition and note, their Korean definition, note
 * and sources, and the 공통표준 it maps to; the record's path is the term's categories; its kind's custom fields ride
 * along as `extra`; `kind` is its kind's key; `label` the words beside its name (labelOf).
 * @param {Dictionary} dict
 * @returns {import("./glossary.js").Term[]}
 */
export function dictionaryTerms(dict) {
  dict = upgrade(dict);
  if (!dict.kinds.length) return [];
  const get = (r, role) => { const f = entryFields(dict, r).find((x) => x.role === role); return f ? r.values[f.key] : undefined; };
  return dict.records.map((r, i) => {
    const syn = get(r, "synonyms"), custom = entryFields(dict, r).filter((f) => !f.role);
    return {
      id: i, kind: r.kind, path: r.path.filter(Boolean), name: r.name,
      synonyms: [...new Set(Array.isArray(syn) ? syn : [])].filter((s) => s !== r.name),
      formula: String(get(r, "formula") || ""), korean: String(get(r, "korean") || ""), label: labelOf(dict, r), type: String(get(r, "type") || ""), about: String(get(r, "about") || ""),
      owner: String(get(r, "owner") || ""), sensitive: get(r, "sensitive") === true, record: r.id,
      note: String(get(r, "note") || ""), aboutKo: String(get(r, "aboutKo") || ""), noteKo: String(get(r, "noteKo") || ""),
      sources: sourcesOf(get(r, "sources")), sourcesKo: sourcesOf(get(r, "sourcesKo")), commonStd: commonStdOf(get(r, "commonStd")),
      extra: Object.fromEntries(custom.filter((f) => r.values[f.key] !== undefined).map((f) => [f.name, r.values[f.key]])),
    };
  });
}

/**
 * A line of sources as a list: split at its semicolons, a part that goes on the source before it (written in lower case:
 * "IFRS 9 Appendix A; paragraph 5.5.5") kept with that one.
 * @param {string} line
 */
export function splitSources(line) {
  const out = [];
  for (const p of String(line || "").split(/;\s*/).map((x) => x.trim()).filter(Boolean)) {
    if (out.length && /^[a-z0-9(§]/.test(p)) out[out.length - 1] += "; " + p;
    else out.push(p);
  }
  return out;
}
/* a list of sources as a term carries it: a list, or a line of them */
const sourcesOf = (v) => (Array.isArray(v) ? v.map(String).filter((x) => x.trim()) : typeof v === "string" ? splitSources(v) : []);

/* a 공통표준 value as a term carries it: its term and abbreviation, or none */
const commonStdOf = (v) => (v && typeof v === "object" && (v.term || v.abbr) ? { term: String(v.term || ""), abbr: String(v.abbr || ""), domain: String(v.domain || ""), basis: String(v.basis || "") } : null);

/**
 * A dictionary made from terms read out of a file (domain/glossary's `parseGlossary`), in the usual shape.
 * @param {string} name
 * @param {import("./glossary.js").Term[]} terms
 */
export function dictionaryFromTerms(name, terms, now = Date.now()) {
  let dict = newDictionary(name, defaultShape(), now);
  for (const t of terms) dict = putRecord(dict, { path: t.path, name: t.name, values: { synonyms: t.synonyms, formula: t.formula, korean: t.korean, type: t.type, about: t.about, ...(t.sensitive ? { sensitive: true } : {}) } }, now);
  return dict;
}

/**
 * Records of a kind (the first, when none is named) from rows pasted from a sheet: the first row names the columns; a
 * column is a level, the entry, or one of the kind's fields when its name is one (as written, spaces and case aside).
 * Rows with no entry are skipped.
 * @param {Dictionary} dict
 * @param {string} pasted tab- or comma-separated
 * @param {string} [kindKey]
 * @returns {{ dict: Dictionary, added: number, unknown: string[] }}
 */
export function recordsFromPaste(dict, pasted, now = Date.now(), kindKey) {
  dict = upgrade(dict);
  const kind = entryKind(dict, kindKey);
  if (!kind) return { dict, added: 0, unknown: [] };
  const layers = termLevels(dict, kind);
  const lines = String(pasted || "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { dict, added: 0, unknown: [] };
  const sep = lines[0].includes("\t") ? "\t" : ",";
  const cells = (l) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, "$1"));
  const norm = (s) => String(s).replace(/[\s_\-()[\]]/g, "").toLowerCase();
  const head = cells(lines[0]);
  const role = head.map((h) => {
    const n = norm(h);
    const li = layers.findIndex((l) => norm(l.name) === n);
    if (li >= 0) return { level: li };
    if (n === norm(kind.name) || n === "용어" || n === "term" || n === "name") return { term: true };
    const f = kind.fields.find((x) => norm(x.name) === n || norm(x.key) === n);
    return f ? { field: f.key } : null;
  });
  const unknown = head.filter((_h, i) => !role[i]);
  let added = 0;
  for (const line of lines.slice(1)) {
    const row = cells(line);
    const rec = { kind: kind.key, path: layers.map(() => ""), name: "", values: {} };
    role.forEach((r, i) => {
      if (!r) return;
      if (r.level !== undefined) rec.path[r.level] = row[i] || "";
      else if (r.term) rec.name = row[i] || "";
      else rec.values[r.field] = row[i] || "";
    });
    if (!rec.name) continue;
    dict = putRecord(dict, rec, now);
    added++;
  }
  return { dict, added, unknown };
}

/** A sample value of a field, for previews: an object with fields of its own shows them. */
export function sampleOf(type, children) {
  if (type === "object" && children && children.length) return Object.fromEntries(children.map((c) => [c.name || "…", sampleOf(c.type, c.children)]));
  return { string: "…", number: 0, boolean: false, date: "2025-01-01", array: ["…"], object: {} }[type] ?? "…";
}

/**
 * The JSON a dictionary's shape makes, nested by its levels (an object level keyed by its groups' names, an array level
 * a list of groups naming themselves), each group with its attributes beside the level under it.
 * @param {ShapeIn} shape
 */
export function shapeJson(shape) {
  const s = shapeOf(shape);
  const fields = (fs) => Object.fromEntries(fs.map((f) => [f.name || "…", sampleOf(f.type, f.children)]));
  const kindsAt = (at) => Object.fromEntries(s.kinds.filter((k) => k.at === at).map((k) => [k.name || "…", fields(k.fields)]));
  let inner = {};
  for (let i = s.levels.length - 1; i >= 0; i--) {
    const l = s.levels[i], body = { ...fields(l.fields), ...kindsAt(i), ...inner };
    inner = l.type === "array" ? { [l.name || "…"]: [{ name: "…", ...body }] } : { [l.name || "…"]: body };
  }
  return { ...fields(s.top), ...kindsAt(-1), ...inner };
}

/**
 * The dictionary as JSON to save or move: the shape, the records and the groups. Read back by `dictionaryFromJson`,
 * which also reads any file `parseGlossary` reads.
 * @param {Dictionary} dict
 */
export function dictionaryJson(dict) {
  dict = upgrade(dict);
  /* its README, Markdown, when it has one; the inferred forms dismissed for its terms, by record, when any */
  const dismissed = Object.fromEntries(Object.entries(dict.dismissed || {}).filter(([, v]) => Array.isArray(v) && v.length));
  return { ...definitionJson(dict.name, dict), ...(dict.readme ? { readme: dict.readme } : {}), records: dict.records, groups: dict.groups, ...(Object.keys(dismissed).length ? { dismissed } : {}) };
}

/** The role of the field that is the term, in a definition's file: an object keyed by the terms' names. */
export const TERM_ROLE = "term";
/** The role of the field that is a level, in a definition's file: an object keyed by its groups' names (or an array of
 * groups naming themselves), holding the groups' own fields and the level under it. */
export const GROUP_ROLE = "group";
/** A file whose shape the page cannot keep, by why: a group holding two groups. */
export class ShapeRefusal extends Error {
  /** @param {"branch"} why */
  constructor(why) { super("shape:" + why); this.why = why; }
}
/* a field as the file writes it: an object's own fields under "fields", as a level's are */
const fileField = (f) => { const { children, ...rest } = f; return children && children.length ? { ...rest, fields: children.map(fileField) } : rest; };
/* a field of the file as the page keeps it: its own fields (under "fields", or "children" as version 3 wrote them) */
const fromFileField = (f) => {
  const { fields, children, ...rest } = f || {}, kids = Array.isArray(fields) ? fields : children;
  return Array.isArray(kids) && kids.length ? { ...rest, children: kids.map(fromFileField) } : rest;
};

/**
 * A dictionary's definition as its file writes it (version 5): what it is, its version, its name, and its fields, as a
 * tree. A level is a field (role `group`, an object keyed by its groups' names or an array of groups naming
 * themselves) holding its groups' own fields and the level under it, outermost first; a group holds one level under
 * it at most. Each kind of entry is a field too (role `term`, named as its entries are called), holding its entries'
 * fields, on the level its entries belong to, or among the dictionary's own; there may be several, on one level or
 * on several. An object's fields are under `fields`, at any depth. Nothing says where a level or a kind is but where
 * it is. Without its records. The 설정 view shows this, so what is configured is what is saved, to the letter.
 * @param {string} name
 * @param {ShapeIn} shape
 */
export function definitionJson(name, shape) {
  const s = shapeOf(shape);
  const kindsAt = (at) => s.kinds.filter((k) => k.at === at).map((k) => ({ key: k.key, name: k.name, type: "object", role: TERM_ROLE, fields: k.fields.map(fileField), ...(k.layout ? { layout: k.layout } : {}) }));
  /* from the innermost level out: each its own fields, the kinds on it, the level under it */
  let inner = null;
  for (let i = s.levels.length - 1; i >= 0; i--) {
    const l = s.levels[i];
    inner = { key: l.key, name: l.name, type: l.type, role: GROUP_ROLE, fields: [...l.fields.map(fileField), ...kindsAt(i), ...(inner ? [inner] : [])] };
  }
  const views = s.views || [];
  return { fuzzydocs: "dictionary", version: 5, name: String(name || ""), fields: [...s.top.map(fileField), ...kindsAt(-1), ...(inner ? [inner] : [])], ...(views.length ? { views } : {}) };
}

/**
 * The shape a definition's file gives: of version 5, its levels and its kinds found where they are put, nested; of
 * version 4, its kinds found where they are put on its listed levels; of version 3, as it says (`top`, `termAt`,
 * `termLabel`, the term's `fields`: one kind). A group holding two groups is refused (ShapeRefusal).
 * @param {any} json
 * @returns {ShapeIn}
 */
function shapeFromFile(json) {
  if (!(json.version >= 4)) return { levels: json.levels, top: json.top, termAt: json.termAt, termLabel: json.termLabel, fields: json.fields };
  const kinds = [];
  const kindFrom = (f, at) => ({ key: f.key, name: f.name, at, fields: (Array.isArray(f.fields) ? f.fields : f.children || []).map(fromFileField), layout: f.layout });
  if (json.version >= 5) {
    const levels = [];
    /* a list's own fields; its kinds and its level taken out, the level read in turn */
    const read = (fs, at) => {
      const own = [];
      let group = null;
      for (const f of Array.isArray(fs) ? fs : []) {
        if (!f) continue;
        if (f.role === TERM_ROLE) kinds.push(kindFrom(f, at));
        else if (f.role === GROUP_ROLE) { if (group) throw new ShapeRefusal("branch"); group = f; }
        else own.push(fromFileField(f));
      }
      if (group) {
        const level = { key: group.key, name: group.name, type: group.type === "array" ? "array" : "object", fields: [] };
        levels.push(level);
        level.fields = read(group.fields, levels.length - 1);
      }
      return own;
    };
    const top = read(json.fields, -1);
    return { levels, top, kinds, views: json.views || [] };
  }
  /* a list's fields but its kinds, taken out with their places */
  const own = (fs, at) => (Array.isArray(fs) ? fs : []).filter((f) => {
    if (f && f.role === TERM_ROLE) { kinds.push(kindFrom(f, at)); return false; }
    return !!f;
  }).map(fromFileField);
  const top = own(json.fields, -1);
  const levels = json.levels.map((l, i) => ({ ...l, fields: own(l && l.fields, i) }));
  return { levels, top, kinds };
}

/**
 * @param {any} json parsed
 * @returns {Dictionary | null} null when it is not a dictionary written by `dictionaryJson`
 */
export function dictionaryFromJson(json, now = Date.now()) {
  if (!json || json.fuzzydocs !== "dictionary") return null;
  if (json.version >= 5 ? !Array.isArray(json.fields) : !Array.isArray(json.levels) || (!(json.version >= 4) && !Array.isArray(json.fields))) return null;
  let dict = newDictionary(json.name, shapeFromFile(json), now);
  if (typeof json.readme === "string" && json.readme.trim()) dict = { ...dict, readme: json.readme };
  for (const r of json.records || []) dict = putRecord(dict, { id: r.id, kind: r.kind, path: r.path, name: r.name, values: r.values, held: r.held }, now);
  for (const g of json.groups || []) if (dict.levels.some((l) => l.key === g.level)) dict = putGroup(dict, g.level, g.at, g.values, now);
  if (json.dismissed && typeof json.dismissed === "object") {
    const dismissed = Object.fromEntries(Object.entries(json.dismissed).filter(([id, v]) => dict.records.some((r) => String(r.id) === id) && Array.isArray(v)).map(([id, v]) => [id, v.map(String)]));
    if (Object.keys(dismissed).length) dict = { ...dict, dismissed };
  }
  return dict;
}

const leadingNumber = (s) => { const m = /^\d+/.exec(s); return m ? Number(m[0]) : Number.NaN; };

/**
 * Two groups' paths in the order a tree lists them: a level at a time, a group before its own subgroups, and two
 * names that start with numbers by those numbers ("1–500", "501–1000", "1001–1500"), others as written.
 * @param {string[]} a
 * @param {string[]} b
 */
export function comparePaths(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] === b[i]) continue;
    const x = leadingNumber(a[i]), y = leadingNumber(b[i]);
    if (!Number.isNaN(x) && !Number.isNaN(y) && x !== y) return x - y;
    return a[i] < b[i] ? -1 : 1;
  }
  return a.length - b.length;
}
