// SPDX-License-Identifier: Apache-2.0
// A dictionary made in the page: a shape, then records filled into it.
//
// The shape:
// - **Levels:** the groups a term sits under, outermost first (대분류 → 중분류 → 소분류 → …), as many as the person
//   wants, each named by them. A level is written in JSON as an object keyed by its groups' names, or as an array of
//   groups each naming itself (`type`). A level can carry its own **attributes** (fields of the group itself: a 소분류's
//   owner, its description), beside the level under it.
// - **The term:** an object field (named as a term is called, 용어) keyed by the terms' names, put on the layer the
//   terms belong to, not necessarily the last, or at the top; its **fields** are the term's. The page keeps where it is
//   as `termAt` (-1 for the top) and its name as `termLabel`; the file (version 5, `definitionJson`) has neither: there
//   the shape is one tree of fields, each level a field of role `group` holding the level under it, the term a field
//   of role `term`, each where it is put.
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
// A record is one term: its place under the levels (a name a level, "" where it has none), its name, and its fields'
// values. A group's attributes are kept apart, by the level and the names above it (`groups`). The rest of the page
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
 * @typedef {{ id: number, path: string[], name: string, values: Record<string, any> }} DictRecord
 * @typedef {{ level: string, at: string[], values: Record<string, any> }} Group
 * @typedef {{ id: string, name: string, version: 3, levels: Level[], top: Field[], termAt: number, termLabel: string, fields: Field[],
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
 * @param {{ levels: any[], termLabel: string, fields: any[] }} [shape]
 * @returns {Dictionary}
 */
export function newDictionary(name, shape = defaultShape(), now = Date.now()) {
  return { id: newKey("d"), name: String(name || "").trim() || "사전", version: 3, ...shapeOf(shape), records: [], groups: [], created: now, changed: now };
}
/** A shape as this version keeps it: one of an earlier version (the term after the last layer) given its place. */
function shapeOf(shape) {
  const levels = (shape.levels || []).map(levelOf);
  const termAt = Number.isInteger(shape.termAt) ? Math.min(shape.termAt, levels.length - 1) : levels.length - 1;
  return { levels, top: (shape.top || []).map(fieldOf), termAt, termLabel: shape.termLabel || "용어", fields: (shape.fields || []).map(fieldOf) };
}

/** A dictionary kept by an earlier version, as this one keeps it. */
export function upgrade(dict) {
  if (dict.version === 3) return dict;
  return { ...dict, version: 3, ...shapeOf(dict), groups: dict.groups || [] };
}
/** The layers a term's place runs through: those down to the one its term object is on. */
export const termLevels = (dict) => dict.levels.slice(0, dict.termAt + 1);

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
 * key), a new level is empty, a field taken away takes its values with it, and a value whose field changed type is
 * read again as the new type.
 * @param {Dictionary} dict
 * @param {{ levels: any[], termLabel: string, fields: any[] }} shape
 * @returns {Dictionary}
 */
export function reshape(dict, shape, now = Date.now()) {
  dict = upgrade(dict);
  const next = shapeOf(shape), levels = next.levels, fields = next.fields;
  /* each record's group at every level it had, by the level's key: above the term in its path, and those now below the
     term kept with it (held), so a level moved below the term and back again has its values still; a level removed
     takes its values with it */
  const hadOf = new Map(dict.records.map((r) => {
    const had = { ...(r.held || {}) };
    dict.levels.forEach((l, i) => { if (i < r.path.length && r.path[i]) had[l.key] = r.path[i]; });
    return [r.id, had];
  }));
  /* a field moved between the term and a level (or from one level to another) fitted to its new place as well as it
     can be: each term's value is its own, or its group's where the field was the group's; a group's value is the one
     most of its terms have. A field gone takes its values with it. */
  const oldPlace = new Map([...dict.fields.map((f) => [f.key, ""]), ...dict.levels.flatMap((l) => l.fields.map((f) => [f.key, l.key]))]);
  const newPlace = new Map([...fields.map((f) => [f.key, ""]), ...levels.flatMap((l) => l.fields.map((f) => [f.key, l.key]))]);
  const moved = [...newPlace].filter(([k, at]) => oldPlace.has(k) && oldPlace.get(k) !== at);
  const groupKey = (lk, at) => lk + "\u0001" + at.join("\u0000");
  const oldGroups = new Map(dict.groups.map((g) => [groupKey(g.level, g.at), g.values]));
  const atOf = (lks, had, lk) => lks.slice(0, lks.indexOf(lk) + 1).map((k) => had[k] || "");
  const oldKeys = dict.levels.map((l) => l.key), newKeys = levels.map((l) => l.key);
  const oldValue = (r, k) => { const from = oldPlace.get(k); if (!from) return r.values[k]; const v = oldGroups.get(groupKey(from, atOf(oldKeys, hadOf.get(r.id), from))); return v ? v[k] : undefined; };
  const filled = (v) => !(v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length));
  const records = dict.records.map(({ held, ...r }) => {
    const had = hadOf.get(r.id);
    const values = { ...r.values };
    for (const [k, to] of moved) if (!to) { const v = oldValue(r, k); if (filled(v)) values[k] = v; }
    const below = levels.slice(next.termAt + 1).filter((l) => had[l.key]);
    return { ...r, path: levels.slice(0, next.termAt + 1).map((l) => had[l.key] || ""), values: valuesFor(fields, values), ...(below.length ? { held: Object.fromEntries(below.map((l) => [l.key, had[l.key]])) } : {}) };
  });
  const byKey = new Map(levels.map((l) => [l.key, l]));
  const groupsBy = new Map();
  for (const g of dict.groups.filter((x) => byKey.has(x.level))) {
    const old = new Map(dict.levels.map((l, i) => [l.key, g.at[i] || ""]));
    const depth = levels.findIndex((l) => l.key === g.level);
    const at = levels.slice(0, depth + 1).map((l) => old.get(l.key) || "");
    groupsBy.set(groupKey(g.level, at), { level: g.level, at, values: { ...g.values } });
  }
  /* a field moved onto a level: each of its groups given the value most of its terms have, where it has none */
  for (const [k, to] of moved) {
    if (!to || newKeys.indexOf(to) > next.termAt) continue;
    const counts = new Map();
    for (const r of dict.records) {
      const v = oldValue(r, k);
      if (!filled(v)) continue;
      const gk = groupKey(to, atOf(newKeys, hadOf.get(r.id), to)), s = JSON.stringify(v);
      if (!counts.has(gk)) counts.set(gk, new Map());
      const c = counts.get(gk);
      c.set(s, (c.get(s) || 0) + 1);
    }
    for (const [gk, c] of counts) {
      const [best] = [...c].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
      const [lk, path] = gk.split("\u0001"), at = path.split("\u0000");
      const g = groupsBy.get(gk) || { level: lk, at, values: {} };
      if (!filled(g.values[k])) g.values[k] = JSON.parse(best);
      groupsBy.set(gk, g);
    }
  }
  const groups = [...groupsBy.values()].map((g) => ({ ...g, values: valuesFor(byKey.get(g.level).fields, g.values) }));
  return { ...dict, ...next, records, groups, changed: now };
}

/**
 * Adds or replaces a record (by id; a new one when its id is missing or negative).
 * @param {Dictionary} dict
 * @param {{ id?: number, path: string[], name: string, values?: Record<string, any>, held?: Record<string, string> }} rec
 * @returns {Dictionary}
 */
export function putRecord(dict, rec, now = Date.now()) {
  dict = upgrade(dict);
  const clean = {
    id: rec.id !== undefined && rec.id >= 0 ? rec.id : dict.records.reduce((m, r) => Math.max(m, r.id + 1), 0),
    path: termLevels(dict).map((_l, i) => String((rec.path || [])[i] || "").trim()),
    name: String(rec.name || "").trim(),
    values: valuesFor(dict.fields, rec.values),
  };
  /* its groups at the levels below the term (reshape), kept: given, or as the record had them */
  const was = dict.records.find((r) => r.id === clean.id), held = rec.held || (was && was.held);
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

/**
 * The dictionary's records as the page's terms (domain/glossary's Term): the first field of each role gives the term's
 * synonyms, 한글명, formula, type, definition and note, their Korean definition, note and sources, and the 공통표준
 * it maps to; the record's path is the term's categories; its custom fields ride along as `extra`.
 * @param {Dictionary} dict
 * @returns {import("./glossary.js").Term[]}
 */
export function dictionaryTerms(dict) {
  dict = upgrade(dict);
  if (dict.termAt < -1 || !dict.fields) return [];
  const byRole = (role) => dict.fields.find((f) => f.role === role);
  const get = (r, role) => { const f = byRole(role); return f ? r.values[f.key] : undefined; };
  const custom = dict.fields.filter((f) => !f.role);
  return dict.records.map((r, i) => {
    const syn = get(r, "synonyms");
    return {
      id: i, path: r.path.filter(Boolean), name: r.name,
      synonyms: [...new Set(Array.isArray(syn) ? syn : [])].filter((s) => s !== r.name),
      formula: String(get(r, "formula") || ""), korean: String(get(r, "korean") || ""), type: String(get(r, "type") || ""), about: String(get(r, "about") || ""),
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
 * Records from rows pasted from a sheet: the first row names the columns; a column is a level, the term, or a field
 * when its name is one (as written, spaces and case aside). Rows with no term are skipped.
 * @param {Dictionary} dict
 * @param {string} pasted tab- or comma-separated
 * @returns {{ dict: Dictionary, added: number, unknown: string[] }}
 */
export function recordsFromPaste(dict, pasted, now = Date.now()) {
  dict = upgrade(dict);
  const lines = String(pasted || "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { dict, added: 0, unknown: [] };
  const sep = lines[0].includes("\t") ? "\t" : ",";
  const cells = (l) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, "$1"));
  const norm = (s) => String(s).replace(/[\s_\-()[\]]/g, "").toLowerCase();
  const head = cells(lines[0]);
  const role = head.map((h) => {
    const n = norm(h);
    const li = termLevels(dict).findIndex((l) => norm(l.name) === n);
    if (li >= 0) return { level: li };
    if (n === norm(dict.termLabel) || n === "용어" || n === "term" || n === "name") return { term: true };
    const f = dict.fields.find((x) => norm(x.name) === n || norm(x.key) === n);
    return f ? { field: f.key } : null;
  });
  const unknown = head.filter((_h, i) => !role[i]);
  let added = 0;
  for (const line of lines.slice(1)) {
    const row = cells(line);
    const rec = { path: termLevels(dict).map(() => ""), name: "", values: {} };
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
 * @param {{ levels: any[], termLabel: string, fields: any[] }} shape
 */
export function shapeJson(shape) {
  const s = shapeOf(shape);
  const fields = (fs) => Object.fromEntries(fs.map((f) => [f.name || "…", sampleOf(f.type, f.children)]));
  const term = { [s.termLabel || "용어"]: fields(s.fields) };
  let inner = {};
  for (let i = s.levels.length - 1; i >= 0; i--) {
    const l = s.levels[i], body = { ...fields(l.fields), ...(i === s.termAt ? term : {}), ...inner };
    inner = l.type === "array" ? { [l.name || "…"]: [{ name: "…", ...body }] } : { [l.name || "…"]: body };
  }
  return { ...fields(s.top), ...(s.termAt < 0 ? term : {}), ...inner };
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
/** A file whose shape the page cannot keep, by why: a group holding two groups, two terms. */
export class ShapeRefusal extends Error {
  /** @param {"branch" | "twoTerms"} why */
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
 * it at most. The term is a field too (role `term`, named as a term is called), holding the term's fields, on the level
 * the terms belong to, or among the dictionary's own. An object's fields are under `fields`, at any depth. Nothing
 * says where a level or the term is but where it is. Without its records. The 설정 view shows this, so what is
 * configured is what is saved, to the letter.
 * @param {string} name
 * @param {{ levels: any[], top?: any[], termAt?: number, termLabel?: string, fields?: any[] }} shape
 */
export function definitionJson(name, shape) {
  const s = shapeOf(shape);
  const term = { key: "term", name: s.termLabel, type: "object", role: TERM_ROLE, fields: s.fields.map(fileField) };
  /* from the innermost level out: each its own fields, the term if it is there, the level under it */
  let inner = null;
  for (let i = s.levels.length - 1; i >= 0; i--) {
    const l = s.levels[i];
    inner = { key: l.key, name: l.name, type: l.type, role: GROUP_ROLE, fields: [...l.fields.map(fileField), ...(i === s.termAt ? [term] : []), ...(inner ? [inner] : [])] };
  }
  return { fuzzydocs: "dictionary", version: 5, name: String(name || ""), fields: [...s.top.map(fileField), ...(s.termAt === -1 ? [term] : []), ...(inner ? [inner] : [])] };
}

/**
 * The shape a definition's file gives: of version 5, its levels and the term found where they are put, nested; of
 * version 4, the term found where it is put on its listed levels; of version 3, as it says (`top`, `termAt`,
 * `termLabel`, the term's `fields`). A group holding two groups, or a second term, is refused (ShapeRefusal).
 * @param {any} json
 */
function shapeFromFile(json) {
  if (json.version >= 5) {
    const levels = [];
    let term = null, termAt = -2;
    /* a list's own fields; its term and its level taken out, the level read in turn */
    const read = (fs, at) => {
      const own = [];
      let group = null;
      for (const f of Array.isArray(fs) ? fs : []) {
        if (!f) continue;
        if (f.role === TERM_ROLE) { if (term) throw new ShapeRefusal("twoTerms"); term = f; termAt = at; }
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
    return { levels, top, termAt: term ? termAt : undefined, termLabel: term ? term.name : undefined, fields: term ? (Array.isArray(term.fields) ? term.fields : []).map(fromFileField) : [] };
  }
  if (!(json.version >= 4)) return { levels: json.levels, top: json.top, termAt: json.termAt, termLabel: json.termLabel, fields: json.fields };
  let term = null, termAt = -2;
  /* a list's fields but the term, taken out and its place kept (the first, if there were more) */
  const own = (fs, at) => (Array.isArray(fs) ? fs : []).filter((f) => {
    if (!f || f.role !== TERM_ROLE || term) return !!f;
    term = f;
    termAt = at;
    return false;
  }).map(fromFileField);
  const top = own(json.fields, -1);
  const levels = json.levels.map((l, i) => ({ ...l, fields: own(l && l.fields, i) }));
  return { levels, top, termAt: term ? termAt : undefined, termLabel: term ? term.name : undefined, fields: term ? (Array.isArray(term.fields) ? term.fields : term.children || []).map(fromFileField) : [] };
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
  for (const r of json.records || []) dict = putRecord(dict, { id: r.id, path: r.path, name: r.name, values: r.values, held: r.held }, now);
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
