// SPDX-License-Identifier: Apache-2.0
// A dictionary given a new shape by the repository's API, strictly: what the page's reshape does (levels by key, a
// field taken away taking its values, a new one empty), except that a value whose field changes type is cast only
// where nothing is lost, and every value that cannot be is listed instead (the API answers 409 with them, and nothing
// is written). The page itself reshapes in the browser and saves the whole dictionary; this is for the API's callers.

import { entryFields, reshape, shapeOf, upgrade } from "../../../page/domain/glossary/index.js";
import { isIsoDate } from "./rows.js";

const NUMBER = /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;
const TRUE = /^(true|t|yes|y|1|예|네)$/i, FALSE = /^(false|f|no|n|0|아니오|아니요)$/i;
const NO = Symbol("no");

/** A value of type `from` as type `to`, or NO when it cannot be without losing something. */
export function castValue(v, from, to) {
  if (v === undefined || v === null || from === to) return v;
  if (from === "object" || to === "object") return NO;
  if (from === "array") {
    if (!Array.isArray(v) || v.length > 1) return NO;
    return v.length ? castValue(v[0], "string", to) : to === "string" ? "" : null;
  }
  if (to === "array") { const one = castValue(v, from, "string"); return one === NO ? NO : one === "" ? [] : [one]; }
  if (to === "string") return String(v);
  const t = String(v).trim();
  if (to === "number") {
    if (typeof v === "number") return v;
    if (typeof v === "boolean") return NO;
    if (t === "") return null;
    return NUMBER.test(t) ? Number(t) : NO;
  }
  if (to === "boolean") {
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return v === 1 ? true : v === 0 ? false : NO;
    return TRUE.test(t) ? true : FALSE.test(t) ? false : NO;
  }
  if (to === "date") {
    if (typeof v !== "string") return NO;
    if (isIsoDate(t)) return t;
    const m = /^(\d{4})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})일?$/.exec(t), iso = m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
    return iso && isIsoDate(iso) ? iso : NO;
  }
  return NO;
}

/* the values of `fields` cast to the fields of the same key in `next`, the ones that cannot be listed */
function castAll(values, fields, next, where, rejected) {
  const out = { ...values }, to = new Map((next || []).map((f) => [f.key, f]));
  for (const f of fields || []) {
    const n = to.get(f.key), v = values ? values[f.key] : undefined;
    if (!n || v === undefined) continue;
    if (f.type === "object" && n.type === "object" && f.children && n.children && v && typeof v === "object") { out[f.key] = castAll(v, f.children, n.children, where, rejected); continue; }
    if (f.type === n.type) continue;
    const c = castValue(v, f.type, n.type);
    if (c === NO) rejected.push({ ...where, field: f.key, from: f.type, to: n.type, value: v });
    else out[f.key] = c;
  }
  return out;
}

/**
 * The dictionary in its new shape, or the values that stop it.
 * @param {any} dict
 * @param {import("../../../page/domain/glossary/dictionary.js").ShapeIn} shape its kinds, or (as earlier) its one term
 * @returns {{ dict: any, rejected: { record?: number, term?: string, level?: string, at?: string[], field: string, from: string, to: string, value: any }[] }}
 */
export function reshapeStrict(dict, shape, now = Date.now()) {
  dict = upgrade(dict);
  const next = shapeOf(shape), rejected = [];
  /* an entry's values cast to its kind's fields in the new shape (a kind taken away takes its entries: nothing cast) */
  const nextKind = new Map(next.kinds.map((k) => [k.key, k]));
  const records = dict.records.map((r) => ({ ...r, values: castAll(r.values, entryFields(dict, r), (nextKind.get(r.kind) || { fields: [] }).fields, { record: r.id, term: r.name }, rejected) }));
  const levelsByKey = new Map(next.levels.map((l) => [l.key, l]));
  const groups = dict.groups.map((g) => {
    const old = dict.levels.find((l) => l.key === g.level), next = levelsByKey.get(g.level);
    return next && old ? { ...g, values: castAll(g.values, old.fields, next.fields, { level: g.level, at: g.at }, rejected) } : g;
  });
  if (rejected.length) return { dict, rejected };
  return { dict: reshape({ ...dict, records, groups }, next, now), rejected };
}
