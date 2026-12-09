// SPDX-License-Identifier: Apache-2.0
// A dictionary's views: the same entries grouped another way than by their places, as a view of its file says
// (`views`, docs/05-business-terms.md). Each of a view's `by` gives an entry the names of its groups at one depth:
// - `kind`: its kind's name;
// - `level:<key>`: its group at that level (none, when its kind is above it);
// - `field:<key>`: its value of the field of that key, a list's each value (so an entry may be in several groups), an
//   object's none;
// - `use:folder`, `use:family`: the top folders, or the kinds of file, of the documents of the folder open that name it
//   in a column or in their text (termUses), each once.
// An entry's places are every way of taking one name a depth, outermost first, at most MAX_PLACES of them. An entry with
// no name at a depth is under `none` there, so that every entry is somewhere.

/** The most places a view gives one entry: a list field of many values under another of many stops there. */
export const MAX_PLACES = 64;

const usedFolder = (path) => (path.includes("/") ? path.slice(0, path.indexOf("/")) : "");

/* a value's names as a group: text as written, a number or a date as it is, yes and no, a list's each; an object none */
const groupNamesOf = (v, yesNo) => {
  if (v === undefined || v === null || v === "") return [];
  if (Array.isArray(v)) return [...new Set(v.flatMap((x) => groupNamesOf(x, yesNo)))];
  if (typeof v === "boolean") return [yesNo[v ? 0 : 1]];
  if (typeof v === "object") return [];
  const s = String(v).trim();
  return s ? [s] : [];
};

/**
 * Every entry's places in a view.
 * @param {import("../../domain/glossary/dictionary.js").View} view
 * @param {import("../../domain/glossary/dictionary.js").Dictionary} dict
 * @param {{ id: number, record: number, kind?: string, path: string[] }[]} terms the dictionary's terms (dictionaryTerms)
 * @param {{ uses?: Map<number, { columns: Map<number, number>, mentions: Set<number> }> | null, docs?: { path: string, family: string }[],
 *   none?: string, root?: string, yesNo?: [string, string] }} [o] `uses` and `docs` for a view by use (else every entry
 *   under `none` there); `root` names the folder open itself
 * @returns {Map<number, string[][]>} by a term's id
 */
export function viewPlaces(view, dict, terms, o = {}) {
  const none = o.none || "—", root = o.root || "/", yesNo = o.yesNo || ["yes", "no"];
  const records = new Map(dict.records.map((r) => [r.id, r]));
  const levelAt = new Map(dict.levels.map((l, i) => [l.key, i]));
  const kindName = new Map(dict.kinds.map((k) => [k.key, k.name]));
  /* the documents an entry is used in, each once */
  const docsOf = (t) => {
    const u = o.uses && o.uses.get(t.id);
    return u ? [...new Set([...u.columns.keys(), ...u.mentions])] : [];
  };
  const at = (t, by) => {
    if (by === "kind") return [kindName.get(t.kind) || ""].filter(Boolean);
    if (by.startsWith("level:")) { const i = levelAt.get(by.slice(6)); return i === undefined || !t.path[i] ? [] : [t.path[i]]; }
    if (by.startsWith("field:")) { const r = records.get(t.record); return r ? groupNamesOf(r.values[by.slice(6)], yesNo) : []; }
    if (by === "use:folder" && o.docs) return [...new Set(docsOf(t).map((d) => usedFolder(o.docs[d].path) || root))].sort();
    if (by === "use:family" && o.docs) return [...new Set(docsOf(t).map((d) => o.docs[d].family || none))].sort();
    return [];
  };
  const out = new Map();
  for (const t of terms) {
    let places = [[]];
    for (const by of view.by) {
      const names = at(t, by);
      const here = names.length ? names : [none];
      const next = [];
      for (const p of places) for (const n of here) { if (next.length >= MAX_PLACES) break; next.push([...p, n]); }
      places = next;
    }
    out.set(t.id, places);
  }
  return out;
}

/** Whether a view needs the folder open: one of its ways is by use. */
export const viewNeedsFolder = (view) => view.by.some((b) => b.startsWith("use:"));
