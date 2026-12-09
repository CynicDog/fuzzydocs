// SPDX-License-Identifier: Apache-2.0
// A dictionary of the company's terms: each term under a 대분류 (major), 중분류 (middle) and 소분류 (minor) category,
// with its 유사어 (synonyms), 계산식 (formula), 한글명 (Korean name) and 데이터타입 (data type). It is read from JSON in
// any of the shapes such a dictionary is kept in:
// - nested objects keyed by name: { "영업": { "매출": { "실적": { "매출액": { "유사어": [...], ... } } } } };
// - levels as arrays: [{ "대분류": "영업", "중분류": [{ "중분류": "매출", "소분류": [{ "소분류": "실적", "용어": [...] }] }] }];
// - a flat list, as a sheet exports it: [{ "대분류": "영업", "중분류": "매출", "소분류": "실적", "용어": "매출액", ... }];
// and with English keys alike (category, synonyms, formula, koreanName, dataType). Synonyms may be a list or a string
// split by commas, semicolons or slashes.
//
// A name is matched as it is written in data: case, spaces, underscores, hyphens, dots and brackets aside, so
// "매출 액", "매출_액" and "매출액" are one.

const LEVELS = ["대분류", "중분류", "소분류"];
const LEVEL_KEYS = [["대분류", "major", "category1", "level1"], ["중분류", "middle", "category2", "level2"], ["소분류", "minor", "category3", "level3"]];
const FIELDS = {
  name: ["용어", "용어명", "term", "name", "이름"],
  synonyms: ["유사어", "동의어", "synonyms", "aliases"],
  formula: ["계산식", "산식", "formula"],
  korean: ["한글명", "koreanName", "korean", "nameKo"],
  type: ["데이터타입", "데이터 타입", "타입", "dataType", "type"],
  about: ["설명", "정의", "description", "definition"],
  sensitive: ["개인정보", "민감정보", "민감", "sensitive", "pii"],
};
/* a sensitivity marked as true, Y, 예, yes or 1 */
const truthy = (v) => v === true || v === 1 || /^(true|y|yes|예|o|1)$/i.test(String(v ?? "").trim());
const TERM_SIGNS = [...FIELDS.synonyms, ...FIELDS.formula, ...FIELDS.korean, ...FIELDS.type, ...FIELDS.about];
const CHILD_KEYS = ["중분류", "소분류", "용어", "terms", "children", "items", "middle", "minor"];

/**
 * @typedef {{ id: number, path: string[], name: string, synonyms: string[], formula: string, korean: string, type: string,
 *   about: string, sensitive?: boolean, note?: string, aboutKo?: string, noteKo?: string, sources?: string[], sourcesKo?: string[],
 *   commonStd?: { term: string, abbr: string, domain: string, basis: string } | null, kind?: string, label?: string }} Term
 *   `label`: the words beside its name (its kind's layout says which field; else its Korean name)
 */

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const first = (o, keys) => { for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k]; return undefined; };
const text = (v) => (v === undefined || v === null ? "" : String(v).trim());
const listOf = (v) => (Array.isArray(v) ? v.map(text) : text(v).split(/[,;/、·]|\s{2,}/).map((s) => s.trim())).filter(Boolean);
const looksTerm = (o) => isObject(o) && TERM_SIGNS.some((k) => o[k] !== undefined);

/**
 * Reads a dictionary from its JSON (text or parsed). Throws, by name, when it holds no term.
 * @param {string | unknown} json
 * @returns {{ terms: Term[], categories: number }}
 */
export function parseGlossary(json) {
  const root = typeof json === "string" ? JSON.parse(json) : json;
  const terms = [];
  const add = (o, name, path) => {
    const n = text(name);
    if (!n) return;
    terms.push({
      id: terms.length, path: path.filter(Boolean).slice(0, 3), name: n, synonyms: [...new Set(listOf(first(o, FIELDS.synonyms)))].filter((s) => s !== n),
      formula: text(first(o, FIELDS.formula)), korean: text(first(o, FIELDS.korean)), type: text(first(o, FIELDS.type)), about: text(first(o, FIELDS.about)),
      sensitive: truthy(first(o, FIELDS.sensitive)),
    });
  };
  /* an item of a list: a term (with its categories, in a flat list), or a level naming itself and holding the next */
  const item = (o, path) => {
    if (!isObject(o)) return;
    const own = LEVEL_KEYS.map((keys) => first(o, keys)).map((v) => (typeof v === "string" || typeof v === "number" ? text(v) : ""));
    const name = first(o, FIELDS.name);
    if (looksTerm(o) || (typeof name === "string" && own.some(Boolean))) {
      const p = [0, 1, 2].map((k) => own[k] || path[k] || "");
      add(o, typeof name === "string" || typeof name === "number" ? name : "", p);
      return;
    }
    /* a level: its name under its level's key (or "name"), its children under the next */
    const level = own.findIndex(Boolean);
    const label = level >= 0 ? own[level] : text(o.name ?? o.이름);
    const depth = level >= 0 ? level : path.length;
    const next = [...path.slice(0, depth), label];
    for (const k of CHILD_KEYS) if (o[k] !== undefined && typeof o[k] !== "string") walk(o[k], next);
  };
  /* a value: a list of items, or an object keyed by names (a category, or a term when what it holds says so) */
  const walk = (v, path) => {
    if (Array.isArray(v)) { for (const o of v) item(o, path); return; }
    if (!isObject(v)) return;
    if (CHILD_KEYS.some((k) => v[k] !== undefined && typeof v[k] !== "string") || LEVEL_KEYS.some((keys) => keys.some((k) => typeof v[k] === "string"))) { item(v, path); return; }
    for (const [k, child] of Object.entries(v)) {
      if (looksTerm(child)) add(child, first(child, FIELDS.name) ?? k, path);
      else walk(child, [...path, k]);
    }
  };
  walk(root, []);
  if (!terms.length) throw new Error("no-terms");
  return { terms, categories: new Set(terms.map((t) => t.path.join("\u0000"))).size };
}

/** A name as data writes it, compared: lower case, without spaces, underscores, hyphens, dots and brackets. */
export function normalName(s) {
  return String(s).normalize("NFC").toLowerCase().replace(/[\s_\-.()[\]{}·]+/g, "");
}

/** A term's own names (its name, Korean name, synonyms), not those of the standard columns it was given (IT meta). */
export function ownNames(term) {
  return termNames(term.standard && term.standard.length ? { ...term, standard: [] } : term);
}

/** Every name a term is written as: its own, its Korean name, its synonyms; each once, as written. */
export function termNames(term) {
  const out = [], seen = new Set();
  /* the names of the standard column the term defines (IT meta), where it has one: a column named CUST_NO is 고객번호 */
  for (const n of [term.name, term.korean, ...term.synonyms, ...(term.standard || [])]) {
    const k = normalName(n);
    if (k && !seen.has(k)) { seen.add(k); out.push(n); }
  }
  return out;
}

/**
 * The kind of value a declared data type holds, in the page's column types: "number", "date", "bool" or "text"; ""
 * when it says none the page knows.
 * @param {string} type as the dictionary writes it: NUMBER(18,2), DECIMAL, INT, 금액, DATE, 일자, VARCHAR(50), 문자, Y/N...
 */
export function typeKind(type) {
  const t = String(type || "").toLowerCase();
  if (!t) return "";
  if (/bool|y\/n|yn|여부|flag/.test(t)) return "bool";
  if (/date|time|일자|일시|날짜|년월|timestamp/.test(t)) return "date";
  if (/num|int|dec|float|double|real|money|금액|수치|숫자|정수|실수|비율|율|수량/.test(t)) return "number";
  if (/char|text|string|clob|문자|코드|명/.test(t)) return "text";
  return "";
}

/**
 * How many edits (a letter put in, taken out or changed, or two side by side swapped) make one string the other; more
 * than `max` is reported as max + 1, found early. Compared by code point.
 * @param {string} a
 * @param {string} b
 * @param {number} [max]
 */
export function editDistance(a, b, max = Infinity) {
  const s = [...a], t = [...b];
  if (Math.abs(s.length - t.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: t.length + 1 }, (_v, j) => j);
  for (let i = 1; i <= s.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (prev2 && i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      low = Math.min(low, v);
    }
    if (low > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return Math.min(prev[t.length], max + 1);
}

/** A name as edits are counted on it: as compared (normalName), Hangul split into its letters (jamo). */
export function spelled(s) {
  return normalName(s).normalize("NFD");
}

/** How many edits a name of this spelled length may be from another and still be near: none for three letters or
 * fewer, then one, two, three as it grows. */
export function editsAllowed(spelledLength) {
  return spelledLength <= 3 ? 0 : spelledLength <= 6 ? 1 : spelledLength <= 11 ? 2 : 3;
}

export { LEVELS };
