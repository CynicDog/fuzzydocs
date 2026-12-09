// SPDX-License-Identifier: Apache-2.0
// A dictionary's views, for people and BI tools that want columns: in a schema of its own (dict_<name>), made again
// whenever the dictionary is saved, in the same transaction:
// - `terms` (the first kind of entry; another kind's named as it is): a row an entry, its id and record number, a
//   column per level of its place (named as the level is), its name (named as the kind calls its entries), and a
//   typed column per single-valued field (an object's fields as "object.field"): text, numeric, boolean or date, as
//   the field's type is;
// - `term_<field>` (another kind's `<kind>_<field>`): a row per element of a list field: the entry's id, the
//   element's place, its value (a list of objects: a column per field of the objects).
// Views only: the data stays in the repository's own tables, which a shape's edit never alters (docs/11-repository.md).
// Free values (an object the shape gives no fields of its own) are not in the views.

/** An identifier, quoted, at most PostgreSQL's 63 bytes. */
export function ident(name) {
  let s = String(name);
  while (Buffer.byteLength(s, "utf8") > 63) s = s.slice(0, -1);
  return '"' + s.replace(/"/g, '""') + '"';
}
/** A text literal. */
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";

/** The view schema's name for a dictionary: dict_ and its name in ASCII, else its key. */
export function viewSchemaName(name, key) {
  const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
  return "dict_" + (slug(name) || slug(key) || "dictionary");
}

/* names made unique: a repeat gets _2, _3, … */
function unique() {
  const seen = new Set();
  return (name) => {
    let n = name, i = 2;
    while (seen.has(n.toLowerCase())) n = `${name}_${i++}`;
    seen.add(n.toLowerCase());
    return n;
  };
}

const TABLE = { string: "value_text", number: "value_number", boolean: "value_boolean", date: "value_date" };

/**
 * The statements that make a dictionary's views: for each kind of entry, a view of its entries and one per list field
 * of theirs. The kind keyed `term` (else the first) has `terms` and `term_<field>`, as they were when a dictionary had
 * one; another kind's are named as it is (`code_value`, `code_value_<field>`).
 * @param {string} S the repository's schema, quoted
 * @param {string} view the view schema's name
 * @param {string} dictId the dictionary's uuid
 * @param {{ levels: { level_no: number, name: string }[], kinds: { kind_no: number, key?: string, name: string, level_no: number | null }[], fields: { id: number, owner_kind: string, kind_no: number | null, parent_id: number | null, key: string, name: string, type: string, item_type: string | null, position: number }[] }} d
 */
export function viewStatements(S, view, dictId, d) {
  if (!/^[0-9a-f-]{36}$/.test(dictId)) throw new Error("not a uuid: " + dictId);
  const V = ident(view), out = [`drop schema if exists ${V} cascade`, `create schema ${V}`];
  const views = unique();
  const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
  const main0 = d.kinds.find((x) => x.key === "term") || [...d.kinds].sort((a, b) => a.kind_no - b.kind_no)[0];
  /* the main kind's views first, so its names are `terms` and `term_…` whatever the others are called */
  for (const k of [...d.kinds].sort((a, b) => (a === main0 ? -1 : b === main0 ? 1 : a.kind_no - b.kind_no))) {
    const first = k === main0;
    const main = views(first ? "terms" : slug(k.name) || `kind_${k.kind_no + 1}`), listPrefix = first ? "term_" : main + "_";
    const term = d.fields.filter((f) => f.owner_kind === "term" && f.kind_no === k.kind_no);
    const kids = (id) => term.filter((f) => f.parent_id === id).sort((a, b) => a.position - b.position);
    const name = unique();
    const cols = [`t.item_id as ${ident(name("term_id"))}`, `t.record_no as ${ident(name("record_no"))}`];
    /* the place: the group of each level, up from the entry's */
    const depth = (k.level_no ?? -1) + 1, joins = [];
    for (let i = depth - 1; i >= 0; i--) {
      joins.push(i === depth - 1 ? `left join ${S}.group_node g${i} on g${i}.item_id = t.group_id` : `left join ${S}.group_node g${i} on g${i}.item_id = g${i + 1}.parent_id`);
    }
    for (let i = 0; i < depth; i++) cols.push(`g${i}.name as ${ident(name(d.levels[i] ? d.levels[i].name || `level_${i + 1}` : `level_${i + 1}`))}`);
    cols.push(`t.name as ${ident(name(k.name || "term"))}`);
    const lists = [];
    /* a single value's column; an object's fields under its name */
    const walk = (fields, prefix) => {
      for (const f of fields) {
        if (f.type === "object") { walk(kids(f.id), prefix + (f.name || f.key) + "."); continue; }
        if (f.type === "array") { lists.push({ f, prefix }); continue; }
        cols.push(`(select v.v from ${S}.${TABLE[f.type]} v where v.item_id = t.item_id and v.field_id = ${Number(f.id)} and v.ord = 0 and v.path = '') as ${ident(name(prefix + (f.name || f.key)))}`);
      }
    };
    walk(kids(null), "");
    out.push(`create view ${V}.${ident(main)} as select ${cols.join(", ")} from ${S}.term t ${joins.join(" ")} where t.dictionary_id = ${lit(dictId)}::uuid and t.kind_no = ${Number(k.kind_no)} order by t.position`);
    out.push(`comment on view ${V}.${ident(main)} is ${lit("Generated by fuzzydocs from the dictionary's shape; made again on every save. Do not edit.")}`);
    for (const { f, prefix } of lists) {
      const vn = views(listPrefix + (prefix + (f.name || f.key)).replace(/\./g, "_"));
      const children = kids(f.id);
      const vcols = [`c.item_id as term_id`, `i.ord`];
      const from = `${S}.value_composite c cross join lateral generate_series(0, c.length - 1) as i(ord)`;
      if (children.length) {
        const n = unique(); n("term_id"); n("ord");
        for (const c of children.filter((x) => TABLE[x.type])) vcols.push(`(select v.v from ${S}.${TABLE[c.type]} v where v.item_id = c.item_id and v.field_id = ${Number(c.id)} and v.ord = i.ord and v.path = '') as ${ident(n(c.name || c.key))}`);
      } else {
        vcols.push(`(select v.v from ${S}.${TABLE[f.item_type] || "value_text"} v where v.item_id = c.item_id and v.field_id = ${Number(f.id)} and v.ord = i.ord and v.path = '') as value`);
      }
      out.push(`create view ${V}.${ident(vn)} as select ${vcols.join(", ")} from ${from} join ${S}.term t on t.item_id = c.item_id where c.field_id = ${Number(f.id)} and c.ord = 0 and c.path = '' and c.kind = 'array' order by t.position, i.ord`);
    }
  }
  return out;
}
