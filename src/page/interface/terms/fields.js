// SPDX-License-Identifier: Apache-2.0
// A term's fields shown as its dictionary's shape says (FIELD_LOOKS, set in 설정): each field in the shape's order, under
// its own name, as written, in a quote, as chips, as a list, fixed-width, as a code block, bold or muted, small,
// normal or large; a field set to be
// hidden is left off the page and the cards. Fields quoted one after another make one quote, titled by the first: an example with its
// translations. Nothing here knows a field by its name: the dictionary's JSON is what is shown and how.

import { entryFields, entryKind } from "../../domain/glossary/index.js";
import { esc } from "../app/index.js";

const byRecord = new WeakMap();
/** A term's record in its dictionary, by the record's id. */
const recordOf = (d, id) => {
  let m = byRecord.get(d);
  if (!m) { m = new Map(d.records.map((r) => [r.id, r])); byRecord.set(d, m); }
  return m.get(id);
};

/**
 * How a field is shown: as its shape says, else by its role (a formula as a code block, sources as a list), else by
 * its type (a list as chips, a number fixed-width).
 * @param {{ type: string, look?: string }} f
 */
export const lookOf = (f) => f.look || ROLE_LOOK[f.role] || (f.type === "array" ? "chips" : f.type === "number" ? "code" : "plain");
/* a role's look when its field has none: a formula as a code block, sources as a list */
const ROLE_LOOK = { formula: "codeblock", sources: "bullets", sourcesKo: "bullets", synonyms: "chips" };

/**
 * A field set to be hidden (숨김): left off the entry's page, a group's page and its cards (a card's layout may still
 * list it); kept in the dictionary and filled in 입력.
 * @param {{ look?: string } | null | undefined} f
 */
export const isHidden = (f) => !!f && f.look === "hidden";
/**
 * The key of the field shown beside an entry's name (besideOf): its kind's layout's `label`, else its 한글명's.
 * @param {any} d
 * @param {any} t
 */
export function labelKeyOf(d, t) {
  const r = recordOf(d, t.record) || t, kind = entryKind(d, r);
  if (kind && kind.layout && kind.layout.label) return kind.layout.label;
  const f = entryFields(d, r).find((x) => x.role === "korean");
  return f ? f.key : "";
}

/* a value there: an object, when any of its parts is */
const valueFilled = (v) => !(v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length) || (typeof v === "object" && !Array.isArray(v) && !Object.values(v).some(valueFilled)));

/**
 * Fields as rows of a page (a term's, a group's): each in the order given, under its name, as its look shows it at its
 * size; an object as its own fields' rows, nested; a hidden one left off; one with no value a dash. Nothing here knows
 * a field by its name or role.
 * @param {any[]} fields
 * @param {Record<string, any> | undefined} values
 */
export function fieldRowsHtml(fields, values) {
  return fields.filter((f) => !isHidden(f)).map((f) => {
    const v = values ? values[f.key] : undefined;
    const body = !valueFilled(v) ? "—"
      : f.type === "object" ? (f.children && f.children.length ? `<dl class="tdef tsubdef">${fieldRowsHtml(f.children, v)}</dl>` : `<code class="tlk-code">${esc(JSON.stringify(v))}</code>`)
      : pageValueHtml(f, v);
    return `<dt>${esc(f.name)}</dt><dd>${body}</dd>`;
  }).join("");
}

/**
 * An entry's fields as rows of its page (fieldRowsHtml), in its kind's order; the one beside its name not again.
 * @param {any} d
 * @param {any} t
 * @param {string[]} [omit] roles the page works out itself (the IT meta's data type and personal data)
 */
export function entryRowsHtml(d, t, omit = []) {
  const r = recordOf(d, t.record);
  if (!r) return "";
  const beside = besideOf(t) ? labelKeyOf(d, t) : "";
  return fieldRowsHtml(entryFields(d, r).filter((f) => !omit.includes(f.role) && f.key !== beside), r.values);
}

/**
 * The words beside an entry's name, in the tree, on its page and its cards: its `label` (its kind's layout says which
 * field) when the dictionary gave one, else its Korean name.
 * @param {{ korean?: string, label?: string }} t
 */
export const besideOf = (t) => (t.label !== undefined ? t.label : t.korean || "");

const hasValue = (v) => !(v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length) || (typeof v === "object" && !Array.isArray(v)));

/**
 * A term's fields that have a value, in the shape's order: its kind's, those in `skip` (by key) left out.
 * @param {any} d the dictionary
 * @param {{ record: number }} t
 * @param {string[]} [skip] fields shown elsewhere, by key (the one beside the name)
 */
export function shownFields(d, t, skip = []) {
  const r = recordOf(d, t.record);
  if (!r) return [];
  return entryFields(d, r).filter((f) => f.type !== "object" && !skip.includes(f.key)).map((f) => ({ f, v: r.values[f.key] })).filter((x) => hasValue(x.v));
}

const valueText = (v) => (Array.isArray(v) ? v.join(", ") : typeof v === "boolean" ? (v ? "✓" : "—") : String(v));

/**
 * A value as its look shows it (a quote's is its text: the quote is around it).
 * @param {string} look
 * @param {any} v
 */
export function valueHtml(look, v) {
  if (look === "chips") {
    const items = Array.isArray(v) ? v.map(String) : String(v).split(/\s*[;,]\s*/).filter(Boolean);
    return `<span class="tchips">${items.map((x) => `<span class="tchip">${esc(x)}</span>`).join("")}</span>`;
  }
  if (look === "bullets") {
    const items = Array.isArray(v) ? v.map(String) : String(v).split(/\s*;\s*/).filter(Boolean);
    return `<ul class="tlk-bullets">${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  }
  if (look === "codeblock") return `<pre class="tlk-block"><code>${esc(Array.isArray(v) ? v.join("\n") : valueText(v))}</code></pre>`;
  if (look === "code") return `<code class="tlk-code">${esc(valueText(v))}</code>`;
  if (look === "bold") return `<b>${esc(valueText(v))}</b>`;
  if (look === "muted") return `<span class="tlk-muted">${esc(valueText(v))}</span>`;
  return esc(valueText(v));
}

const sizeClass = (f) => (f.size === "small" || f.size === "large" ? ` tlk-${f.size}` : "");

/**
 * The fields a card of an entry shows, with their values: its kind's layout's `card` ones, in its order, when it says
 * (a field so listed is shown, whatever its look); else every one but those set to be left off the cards.
 * @param {any} d
 * @param {any} t
 * @param {string[]} skip fields the card shows elsewhere, by key
 */
export function cardFields(d, t, skip = []) {
  const kind = entryKind(d, recordOf(d, t.record) || t), card = kind && kind.layout && kind.layout.card;
  if (!card) return shownFields(d, t, skip).filter((x) => !isHidden(x.f));
  /* a card's list is said outright: what it names is shown, the field beside the name too */
  const all = shownFields(d, t);
  return card.map((k) => all.find((x) => x.f.key === k)).filter(Boolean);
}

/**
 * A term's fields as a card shows them (cardFields): a row a field (its name, its value as its look shows it), fields
 * quoted one after another as one quote titled by the first.
 * @param {any} d
 * @param {any} t
 * @param {{ skip?: string[] }} [o]
 */
export function cardFieldsHtml(d, t, o = {}) {
  let out = "", quote = [];
  const flush = () => {
    if (!quote.length) return;
    out += `<blockquote class="tlk-quote${sizeClass(quote[0].f)}"><p class="tlk-qtitle">${esc(quote[0].f.name)}</p>${quote.map(({ f, v }, i) => `<p class="${i ? "" : "tlk-qfirst"}${sizeClass(f)}">${esc(valueText(v))}</p>`).join("")}</blockquote>`;
    quote = [];
  };
  for (const x of cardFields(d, t, o.skip || [])) {
    const look = lookOf(x.f) === "hidden" ? "plain" : lookOf(x.f);
    if (look === "quote") { quote.push(x); continue; }
    flush();
    out += `<div class="tlk-row${sizeClass(x.f)}"><span class="tlk-k">${esc(x.f.name)}</span><span class="tlk-v">${valueHtml(look, x.v)}</span></div>`;
  }
  flush();
  return out ? `<div class="tlk-card">${out}</div>` : "";
}

/**
 * A field's value on the term's page, as its look shows it, at its size (a quote as one, its text at the size; a hidden
 * field is not on the page: its callers leave it off).
 * @param {any} f
 * @param {any} v
 */
export function pageValueHtml(f, v) {
  const look = lookOf(f), size = sizeClass(f);
  if (look === "quote") return `<blockquote class="tlk-quote tlk-inpage"><p class="tlk-qfirst${size}">${esc(valueText(v))}</p></blockquote>`;
  const inner = valueHtml(look === "hidden" ? "plain" : look, v);
  return size ? `<div class="${size.trim()}">${inner}</div>` : inner;
}
