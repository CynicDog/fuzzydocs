// SPDX-License-Identifier: Apache-2.0
// A dictionary made in the page: a shape, then records filled into it.
//
// The shape:
// - **Levels:** the groups a term sits under, outermost first (대분류 → 중분류 → 소분류), as many as the person
//   wants, each named by them.
// - **Term label:** what a term itself is called (용어).
// - **Fields:** what a term carries, each with a kind that says what it means to the page.
//
// A record is one term: its place under the levels (a name a level, "" where it has none), its name, and its fields'
// values. The rest of the page (usage, Ask, the space of meaning, the pivot) reads a dictionary as terms
// (`dictionaryTerms`), the field kinds saying which value is the synonyms, the formula, and so on.

/** The kinds of field, and what the page takes each for. */
export const FIELD_KINDS = Object.freeze(["synonyms", "korean", "formula", "type", "about", "owner", "sensitive", "text", "list"]);
const LIST_KINDS = new Set(["synonyms", "list"]);

/**
 * @typedef {{ key: string, name: string }} Level
 * @typedef {{ key: string, name: string, kind: string }} Field
 * @typedef {{ id: number, path: string[], name: string, values: Record<string, string | string[] | boolean> }} DictRecord
 * @typedef {{ id: string, name: string, version: 1, levels: Level[], termLabel: string, fields: Field[], records: DictRecord[],
 *   created: number, changed: number }} Dictionary
 */

let keySeq = 0;
/** A key for a new level or field, unique within the page's run. */
export const newKey = (prefix) => prefix + Date.now().toString(36) + (keySeq++).toString(36);

/** The shape a company's dictionary of terms usually has, to start from. */
export function defaultShape() {
  return {
    levels: [{ key: "l1", name: "대분류" }, { key: "l2", name: "중분류" }, { key: "l3", name: "소분류" }],
    termLabel: "용어",
    fields: [
      { key: "synonyms", name: "유사어", kind: "synonyms" },
      { key: "formula", name: "계산식", kind: "formula" },
      { key: "korean", name: "한글명", kind: "korean" },
      { key: "type", name: "데이터타입", kind: "type" },
      { key: "about", name: "정의", kind: "about" },
    ],
  };
}

/**
 * A new, empty dictionary.
 * @param {string} name
 * @param {{ levels: Level[], termLabel: string, fields: Field[] }} [shape]
 * @returns {Dictionary}
 */
export function newDictionary(name, shape = defaultShape(), now = Date.now()) {
  return { id: newKey("d"), name: String(name || "").trim() || "사전", version: 1, levels: shape.levels.map((l) => ({ ...l })), termLabel: shape.termLabel || "용어", fields: shape.fields.map((f) => ({ ...f })), records: [], created: now, changed: now };
}

/**
 * A dictionary with a new shape, its records kept: each record keeps its place at the levels that stay (by key), a
 * new level is empty, and a field taken away takes its values with it.
 * @param {Dictionary} dict
 * @param {{ levels: Level[], termLabel: string, fields: Field[] }} shape
 * @returns {Dictionary}
 */
export function reshape(dict, shape, now = Date.now()) {
  const at = new Map(dict.levels.map((l, i) => [l.key, i]));
  const keep = new Set(shape.fields.map((f) => f.key));
  const kindOf = new Map(shape.fields.map((f) => [f.key, f.kind]));
  const records = dict.records.map((r) => ({
    ...r,
    path: shape.levels.map((l) => (at.has(l.key) ? r.path[at.get(l.key)] || "" : "")),
    values: Object.fromEntries(Object.entries(r.values).filter(([k]) => keep.has(k)).map(([k, v]) => [k, valueAs(v, kindOf.get(k))])),
  }));
  return { ...dict, levels: shape.levels.map((l) => ({ ...l })), termLabel: shape.termLabel || dict.termLabel, fields: shape.fields.map((f) => ({ ...f })), records, changed: now };
}

/** A value as a field of `kind` keeps it: a list for synonyms and lists, true or false for sensitive, else text. */
export function valueAs(v, kind) {
  if (LIST_KINDS.has(kind)) return (Array.isArray(v) ? v : String(v ?? "").split(/[,;/、·\n]/)).map((s) => String(s).trim()).filter(Boolean);
  if (kind === "sensitive") return v === true || /^(y|yes|true|1|o|예|네|민감)$/i.test(String(v ?? "").trim());
  return Array.isArray(v) ? v.join(", ") : String(v ?? "").trim();
}

/**
 * Adds or replaces a record (by id; a new one when its id is missing or negative).
 * @param {Dictionary} dict
 * @param {{ id?: number, path: string[], name: string, values?: Record<string, any> }} rec
 * @returns {Dictionary}
 */
export function putRecord(dict, rec, now = Date.now()) {
  const kindOf = new Map(dict.fields.map((f) => [f.key, f.kind]));
  const clean = {
    id: rec.id !== undefined && rec.id >= 0 ? rec.id : dict.records.reduce((m, r) => Math.max(m, r.id + 1), 0),
    path: dict.levels.map((_l, i) => String((rec.path || [])[i] || "").trim()),
    name: String(rec.name || "").trim(),
    values: Object.fromEntries(Object.entries(rec.values || {}).filter(([k]) => kindOf.has(k)).map(([k, v]) => [k, valueAs(v, kindOf.get(k))])),
  };
  if (!clean.name) throw new Error("no-name");
  const records = dict.records.some((r) => r.id === clean.id) ? dict.records.map((r) => (r.id === clean.id ? clean : r)) : [...dict.records, clean];
  return { ...dict, records, changed: now };
}

/** The dictionary without a record. */
export function removeRecord(dict, id, now = Date.now()) {
  return { ...dict, records: dict.records.filter((r) => r.id !== id), changed: now };
}

/**
 * The dictionary's records as the page's terms (domain/glossary's Term): the first field of each kind gives the term's
 * synonyms, 한글명, formula, type and definition; the record's path is the term's categories.
 * @param {Dictionary} dict
 * @returns {import("./glossary.js").Term[]}
 */
export function dictionaryTerms(dict) {
  const byKind = (kind) => dict.fields.find((f) => f.kind === kind);
  const get = (r, kind) => { const f = byKind(kind); return f ? r.values[f.key] : undefined; };
  return dict.records.map((r, i) => {
    const syn = get(r, "synonyms");
    return {
      id: i, path: r.path.filter(Boolean), name: r.name,
      synonyms: [...new Set(Array.isArray(syn) ? syn : [])].filter((s) => s !== r.name),
      formula: String(get(r, "formula") || ""), korean: String(get(r, "korean") || ""), type: String(get(r, "type") || ""), about: String(get(r, "about") || ""),
      owner: String(get(r, "owner") || ""), sensitive: get(r, "sensitive") === true, record: r.id,
    };
  });
}

/**
 * A dictionary made from terms read out of a file (domain/glossary's `parseGlossary`), in the usual shape.
 * @param {string} name
 * @param {import("./glossary.js").Term[]} terms
 */
export function dictionaryFromTerms(name, terms, now = Date.now()) {
  let dict = newDictionary(name, defaultShape(), now);
  for (const t of terms) dict = putRecord(dict, { path: t.path, name: t.name, values: { synonyms: t.synonyms, formula: t.formula, korean: t.korean, type: t.type, about: t.about } }, now);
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
  const lines = String(pasted || "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { dict, added: 0, unknown: [] };
  const sep = lines[0].includes("\t") ? "\t" : ",";
  const cells = (l) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, "$1"));
  const norm = (s) => String(s).replace(/[\s_\-()[\]]/g, "").toLowerCase();
  const head = cells(lines[0]);
  const role = head.map((h) => {
    const n = norm(h);
    const li = dict.levels.findIndex((l) => norm(l.name) === n);
    if (li >= 0) return { level: li };
    if (n === norm(dict.termLabel) || n === "용어" || n === "term" || n === "name") return { term: true };
    const f = dict.fields.find((x) => norm(x.name) === n || norm(x.key) === n);
    return f ? { field: f.key } : null;
  });
  const unknown = head.filter((_h, i) => !role[i]);
  let added = 0;
  for (const line of lines.slice(1)) {
    const row = cells(line);
    const rec = { path: dict.levels.map(() => ""), name: "", values: {} };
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

/**
 * The dictionary as JSON to save or move: the shape and the records. Read back by `dictionaryFromJson`, which also
 * reads any file `parseGlossary` reads.
 * @param {Dictionary} dict
 */
export function dictionaryJson(dict) {
  return { fuzzydocs: "dictionary", version: 1, name: dict.name, levels: dict.levels, termLabel: dict.termLabel, fields: dict.fields, records: dict.records };
}

/**
 * @param {any} json parsed
 * @returns {Dictionary | null} null when it is not a dictionary written by `dictionaryJson`
 */
export function dictionaryFromJson(json, now = Date.now()) {
  if (!json || json.fuzzydocs !== "dictionary" || !Array.isArray(json.levels) || !Array.isArray(json.fields)) return null;
  let dict = newDictionary(json.name, { levels: json.levels, termLabel: json.termLabel, fields: json.fields.filter((f) => FIELD_KINDS.includes(f.kind)) }, now);
  for (const r of json.records || []) dict = putRecord(dict, { id: r.id, path: r.path, name: r.name, values: r.values }, now);
  return dict;
}
