// SPDX-License-Identifier: Apache-2.0
// The repository in PostgreSQL: the migrations, and the dictionaries and registry files read and written as the
// rows of src/server/domain. A dictionary is written whole in one transaction: its revision checked (optimistic: the
// revision the writer read must still be the current one), its old rows deleted, its new rows put in a table at a
// time (`unnest` of a parameter per column), its views made again. Ids come from the sequences, a call for all of a
// kind. A view that cannot be made (no right to create a schema) leaves the dictionary saved and says so.

import { dictionaryFromRows, dictionaryRows, VALUE_TABLES } from "../../domain/dictionary/index.js";
import { ConflictError } from "../../domain/errors/index.js";
import { registryFileRows, registryFileText } from "../../domain/registry/index.js";
import { MIGRATIONS } from "./schema.js";
import { ident, viewSchemaName, viewStatements } from "./views.js";

const COLUMNS = { text: "text", number: "numeric", boolean: "boolean", date: "date" };

/**
 * @param {{ query: Function, simple: Function, transaction: Function, session: Function }} db
 * @param {{ schema?: string, log?: (o: object) => void }} [o]
 */
export function postgresRepository(db, o = {}) {
  const schemaName = o.schema || "fuzzydocs", S = ident(schemaName), log = o.log || (() => {});
  const sql = (text) => text.replace(/\{S\}/g, S);

  /** The migrations not yet run, run, one at a time, under an advisory lock. */
  async function migrate() {
    return db.session(async (c) => {
      await c.query("select pg_advisory_lock(hashtext($1))", ["fuzzydocs.migrate." + schemaName]);
      try {
        await c.simple(`create schema if not exists ${S}; create table if not exists ${S}.schema_migration (version integer primary key, name text not null, applied_at timestamptz not null default now())`);
        const done = new Set((await c.query(`select version from ${S}.schema_migration`)).rows.map((r) => r.version));
        const ran = [];
        for (const m of MIGRATIONS) {
          if (done.has(m.version)) continue;
          await c.simple(`begin; ${sql(m.sql)}; insert into ${S}.schema_migration (version, name) values (${Number(m.version)}, '${m.name.replace(/'/g, "''")}'); commit;`).catch(async (e) => { await c.simple("rollback").catch(() => {}); throw e; });
          ran.push(m.version);
        }
        return ran;
      } finally {
        await c.query("select pg_advisory_unlock(hashtext($1))", ["fuzzydocs.migrate." + schemaName]);
      }
    });
  }

  /** Whether the repository is reachable and its migrations are all run. */
  async function ready() {
    const r = await db.query(`select coalesce(max(version), 0) as v from ${S}.schema_migration`);
    return r.rows[0].v >= MIGRATIONS[MIGRATIONS.length - 1].version;
  }

  /* a dictionary's rows, read in one snapshot */
  async function readRows(tx, id) {
    const q = (text, params = [id]) => tx.query(sql(text), params).then((r) => r.rows);
    const [dictionary] = await q(`select id, page_key, name, readme, view_schema, revision, (extract(epoch from created_at) * 1000)::bigint as created_ms, (extract(epoch from changed_at) * 1000)::bigint as changed_ms from {S}.dictionary where id = $1`);
    const rows = {
      dictionary,
      levels: await q(`select level_no, key, name, form from {S}.shape_level where dictionary_id = $1`),
      kinds: await q(`select kind_no, key, name, level_no, label, card_set, page_set from {S}.shape_kind where dictionary_id = $1`),
      kindLayout: await q(`select kind_no, part, ord, key from {S}.shape_kind_layout where dictionary_id = $1`),
      views: await q(`select view_no, key, name from {S}.shape_view where dictionary_id = $1`),
      viewBy: await q(`select view_no, ord, source from {S}.shape_view_by where dictionary_id = $1`),
      fields: await q(`select id, owner_kind, level_no, kind_no, parent_id as parent, key, name, type, item_type, role, look, size, position from {S}.shape_field where dictionary_id = $1`),
      groups: await q(`select item_id as item, level_no, parent_id as parent, name, attrs_position from {S}.group_node where dictionary_id = $1`),
      terms: await q(`select item_id as item, group_id as "group", kind_no, record_no, name, position from {S}.term where dictionary_id = $1`),
      composite: await q(`select c.item_id as item, c.field_id as field, c.ord, c.path, c.kind, c.length from {S}.value_composite c join {S}.item i on i.id = c.item_id where i.dictionary_id = $1`),
      dismissed: await q(`select record_key, position, form from {S}.dismissed_form where dictionary_id = $1`),
    };
    for (const t of VALUE_TABLES) rows[t] = await q(`select v.item_id as item, v.field_id as field, v.ord, v.path, v.v${t === "date" ? "::text" : ""} as v from {S}.value_${t} v join {S}.item i on i.id = v.item_id where i.dictionary_id = $1`);
    return rows;
  }

  /** Every dictionary, as the page keeps it, each with its revision. */
  async function listDictionaries() {
    return db.transaction(async (tx) => {
      await tx.query("set transaction isolation level repeatable read, read only");
      const ids = (await tx.query(sql(`select id from {S}.dictionary order by created_at, name`))).rows;
      const out = [];
      for (const { id } of ids) { const rows = await readRows(tx, id); out.push({ dictionary: dictionaryFromRows(rows), revision: Number(rows.dictionary.revision) }); }
      return out;
    });
  }

  /** One dictionary by the page's key, or null. */
  async function getDictionary(key) {
    return db.transaction(async (tx) => {
      await tx.query("set transaction isolation level repeatable read, read only");
      const r = (await tx.query(sql(`select id from {S}.dictionary where page_key = $1`), [key])).rows[0];
      if (!r) return null;
      const rows = await readRows(tx, r.id);
      return { dictionary: dictionaryFromRows(rows), revision: Number(rows.dictionary.revision), view: rows.dictionary.view_schema };
    });
  }

  /* ids from a sequence, n of them */
  const ids = async (tx, seq, n) => (n ? (await tx.query("select nextval($2::regclass) as id from generate_series(1, $1)", [n, `${S}.${seq}`])).rows.map((r) => r.id) : []);
  /* rows put in a table at once: a parameter per column, unnested */
  const insert = (tx, table, columns, types, rows) => {
    if (!rows.length) return Promise.resolve();
    const params = columns.map((c) => rows.map((r) => r[c]));
    return tx.query(`insert into ${S}.${table} (${columns.join(", ")}) select * from unnest(${types.map((t, i) => `$${i + 1}::${t}[]`).join(", ")})`, params);
  };

  /* the view schema's name, not another dictionary's */
  async function freeViewName(tx, id, name, key) {
    const base = viewSchemaName(name, key);
    for (let i = 1; ; i++) {
      const n = i === 1 ? base : `${base}_${i}`;
      const taken = (await tx.query(sql(`select 1 from {S}.dictionary where view_schema = $1 and id <> $2`), [n, id])).rows.length;
      if (!taken && n !== schemaName) return n;
    }
  }

  /* the dictionary's views made again, inside a savepoint: a failure leaves the rest of the save standing */
  async function remakeViews(tx, id, old, name, key, dict, kinds, fieldRows) {
    const view = await freeViewName(tx, id, name, key);
    await tx.query("savepoint views");
    try {
      if (old && old !== view) await tx.query(`drop schema if exists ${ident(old)} cascade`);
      for (const st of viewStatements(S, view, id, { levels: dict.levels.map((l, i) => ({ level_no: i, name: l.name })), kinds, fields: fieldRows })) await tx.query(st);
      await tx.query(sql(`update {S}.dictionary set view_schema = $2 where id = $1`), [id, view]);
      await tx.query("release savepoint views");
      return { view, warning: null };
    } catch (e) {
      await tx.query("rollback to savepoint views");
      log({ level: "warn", msg: "views not made", code: e.code, error: e.message });
      return { view: null, warning: "views: " + e.message };
    }
  }

  /**
   * A dictionary written whole: created, or replaced when `revision` is the current one.
   * @param {any} dict
   * @param {number | null} revision the revision read before; null for a new dictionary
   */
  async function putDictionary(dict, revision) {
    const rows = dictionaryRows(dict);
    return db.transaction(async (tx) => {
      const cur = (await tx.query(sql(`select id, revision, view_schema from {S}.dictionary where page_key = $1 for update`), [dict.id])).rows[0];
      if (cur && Number(cur.revision) !== Number(revision)) throw new ConflictError("the dictionary was changed since it was read", { revision: Number(cur.revision) });
      if (!cur && revision !== null && revision !== undefined) throw new ConflictError("the dictionary is no longer kept", { revision: null });
      const d = rows.dictionary;
      let id;
      if (cur) {
        id = cur.id;
        await tx.query(sql(`delete from {S}.item where dictionary_id = $1`), [id]);
        await tx.query(sql(`delete from {S}.shape_field where dictionary_id = $1`), [id]);
        await tx.query(sql(`delete from {S}.shape_kind where dictionary_id = $1`), [id]);
        await tx.query(sql(`delete from {S}.shape_view where dictionary_id = $1`), [id]);
        await tx.query(sql(`delete from {S}.shape_level where dictionary_id = $1`), [id]);
        await tx.query(sql(`delete from {S}.dismissed_form where dictionary_id = $1`), [id]);
        await tx.query(sql(`update {S}.dictionary set name = $2, readme = $3, created_at = to_timestamp($4::double precision / 1000), changed_at = to_timestamp($5::double precision / 1000), revision = revision + 1 where id = $1`), [id, d.name, d.readme, d.created_ms, d.changed_ms]);
      } else {
        id = (await tx.query(sql(`insert into {S}.dictionary (page_key, name, readme, created_at, changed_at) values ($1, $2, $3, to_timestamp($4::double precision / 1000), to_timestamp($5::double precision / 1000)) returning id`), [d.page_key, d.name, d.readme, d.created_ms, d.changed_ms])).rows[0].id;
      }
      const fieldIds = await ids(tx, "shape_field_id_seq", rows.fields.length), itemIds = await ids(tx, "item_id_seq", rows.items.length);
      const F = (local) => (local === null ? null : fieldIds[local]), I = (local) => (local === null ? null : itemIds[local]);
      await insert(tx, "shape_level", ["dictionary_id", "level_no", "key", "name", "form"], ["uuid", "smallint", "text", "text", "text"], rows.levels.map((l) => ({ ...l, dictionary_id: id })));
      await insert(tx, "shape_kind", ["dictionary_id", "kind_no", "key", "name", "level_no", "label", "card_set", "page_set"], ["uuid", "smallint", "text", "text", "smallint", "text", "boolean", "boolean"], rows.kinds.map((k) => ({ ...k, dictionary_id: id })));
      await insert(tx, "shape_kind_layout", ["dictionary_id", "kind_no", "part", "ord", "key"], ["uuid", "smallint", "text", "smallint", "text"], rows.kindLayout.map((x) => ({ ...x, dictionary_id: id })));
      await insert(tx, "shape_view", ["dictionary_id", "view_no", "key", "name"], ["uuid", "smallint", "text", "text"], rows.views.map((v) => ({ ...v, dictionary_id: id })));
      await insert(tx, "shape_view_by", ["dictionary_id", "view_no", "ord", "source"], ["uuid", "smallint", "smallint", "text"], rows.viewBy.map((b) => ({ ...b, dictionary_id: id })));
      const fieldRows = rows.fields.map((f) => ({ ...f, id: F(f.local), parent_id: F(f.parent), dictionary_id: id }));
      await insert(tx, "shape_field", ["id", "dictionary_id", "owner_kind", "level_no", "kind_no", "parent_id", "key", "name", "type", "item_type", "role", "look", "size", "position"], ["bigint", "uuid", "text", "smallint", "smallint", "bigint", "text", "text", "text", "text", "text", "text", "text", "integer"], fieldRows);
      await insert(tx, "item", ["id", "dictionary_id", "kind"], ["bigint", "uuid", "text"], rows.items.map((x) => ({ id: I(x.local), dictionary_id: id, kind: x.kind })));
      /* groups parent first: a parent's row is in before its children's, so one statement, ordered by level */
      await insert(tx, "group_node", ["item_id", "dictionary_id", "level_no", "parent_id", "name", "attrs_position"], ["bigint", "uuid", "smallint", "bigint", "text", "integer"], [...rows.groups].sort((a, b) => a.level_no - b.level_no).map((g) => ({ item_id: I(g.item), dictionary_id: id, level_no: g.level_no, parent_id: I(g.parent), name: g.name, attrs_position: g.attrs_position })));
      await insert(tx, "term", ["item_id", "dictionary_id", "group_id", "kind_no", "record_no", "name", "position"], ["bigint", "uuid", "bigint", "smallint", "bigint", "text", "integer"], rows.terms.map((t) => ({ item_id: I(t.item), dictionary_id: id, group_id: I(t.group), kind_no: t.kind_no, record_no: t.record_no, name: t.name, position: t.position })));
      for (const t of VALUE_TABLES) await insert(tx, "value_" + t, ["item_id", "field_id", "ord", "path", "v"], ["bigint", "bigint", "integer", "text", COLUMNS[t]], rows[t].map((r) => ({ item_id: I(r.item), field_id: F(r.field), ord: r.ord, path: r.path, v: r.v })));
      await insert(tx, "value_composite", ["item_id", "field_id", "ord", "path", "kind", "length"], ["bigint", "bigint", "integer", "text", "text", "integer"], rows.composite.map((c) => ({ item_id: I(c.item), field_id: F(c.field), ord: c.ord, path: c.path, kind: c.kind, length: c.length })));
      await insert(tx, "dismissed_form", ["dictionary_id", "record_key", "position", "form"], ["uuid", "text", "integer", "text"], rows.dismissed.map((x) => ({ ...x, dictionary_id: id })));
      const views = await remakeViews(tx, id, cur ? cur.view_schema : null, d.name, d.page_key, dict, rows.kinds, fieldRows);
      const after = (await tx.query(sql(`select revision from {S}.dictionary where id = $1`), [id])).rows[0];
      return { revision: Number(after.revision), view: views.view, warning: views.warning };
    });
  }

  /** A dictionary taken away, with its views; false when it was not kept. */
  async function deleteDictionary(key) {
    return db.transaction(async (tx) => {
      const cur = (await tx.query(sql(`select id, view_schema from {S}.dictionary where page_key = $1 for update`), [key])).rows[0];
      if (!cur) return false;
      if (cur.view_schema) {
        await tx.query("savepoint views");
        try { await tx.query(`drop schema if exists ${ident(cur.view_schema)} cascade`); await tx.query("release savepoint views"); } catch (_e) { await tx.query("rollback to savepoint views"); }
      }
      await tx.query(sql(`delete from {S}.dictionary where id = $1`), [cur.id]);
      return true;
    });
  }

  /** A registry file as the page keeps it ({ kind, name, text, at, skipped }), or null. */
  async function getRegistry(kind) {
    return db.transaction(async (tx) => {
      await tx.query("set transaction isolation level repeatable read, read only");
      const f = (await tx.query(sql(`select kind, name, (extract(epoch from at) * 1000)::bigint as at, skipped, default_catalog, default_schema from {S}.registry_file where kind = $1`), [kind])).rows[0];
      if (!f) return null;
      let rows;
      if (kind === "schema") {
        const tables = (await tx.query(sql(`select id, server, catalog, schema_name, table_name, description from {S}.schema_table order by position`))).rows;
        const cols = (await tx.query(sql(`select table_id, name, type, length::text as length, scale::text as scale, remarks, keyseq from {S}.schema_column order by table_id, position`))).rows;
        const byTable = new Map(tables.map((t) => [t.id, []]));
        for (const c of cols) byTable.get(c.table_id).push({ name: c.name, type: c.type, length: c.length === null ? null : Number(c.length), scale: c.scale === null ? null : Number(c.scale), ...(c.remarks ? { remarks: c.remarks } : {}), ...(c.keyseq ? { key: c.keyseq } : {}) });
        rows = { defaults: { catalog: f.default_catalog, schema: f.default_schema }, tables: tables.map((t) => ({ server: t.server, catalog: t.catalog, schema: t.schema_name, table: t.table_name, description: t.description, columns: byTable.get(t.id) })) };
      } else {
        rows = { entries: (await tx.query(sql(`select server, catalog, schema_name as schema, table_name as table, column_name as column, enc_type as "encType", rule from {S}.sensitive_entry where kind = $1 order by position`), [kind])).rows };
      }
      return { kind, name: f.name, text: registryFileText(kind, rows), at: Number(f.at), skipped: f.skipped };
    });
  }

  /** A registry file kept as rows, in place of the one before; its record as getRegistry gives it. */
  async function putRegistry(kind, name, text) {
    const rows = registryFileRows(kind, text);
    await db.transaction(async (tx) => {
      await tx.query(sql(`delete from {S}.registry_file where kind = $1`), [kind]);
      await tx.query(sql(`insert into {S}.registry_file (kind, name, at, skipped, default_catalog, default_schema) values ($1, $2, now(), $3, $4, $5)`), [kind, String(name || kind), rows.skipped || 0, (rows.defaults && rows.defaults.catalog) || "", (rows.defaults && rows.defaults.schema) || ""]);
      if (kind === "schema") {
        await tx.query(sql(`delete from {S}.schema_table`));
        const tableIds = (await ids(tx, "schema_table_id_seq", rows.tables.length));
        await insert(tx, "schema_table", ["id", "position", "server", "catalog", "schema_name", "table_name", "description"], ["bigint", "integer", "text", "text", "text", "text", "text"], rows.tables.map((t, i) => ({ id: tableIds[i], position: i, server: t.server, catalog: t.catalog, schema_name: t.schema, table_name: t.table, description: t.description })));
        const cols = rows.tables.flatMap((t, i) => t.columns.map((c, j) => ({ table_id: tableIds[i], position: j, name: c.name, type: c.type || "", length: c.length, scale: c.scale, remarks: c.remarks ?? null, keyseq: c.key ?? null })));
        await insert(tx, "schema_column", ["table_id", "position", "name", "type", "length", "scale", "remarks", "keyseq"], ["bigint", "integer", "text", "text", "numeric", "numeric", "text", "integer"], cols);
      } else {
        await tx.query(sql(`delete from {S}.sensitive_entry where kind = $1`), [kind]);
        await insert(tx, "sensitive_entry", ["kind", "position", "server", "catalog", "schema_name", "table_name", "column_name", "enc_type", "rule"], ["text", "integer", "text", "text", "text", "text", "text", "text", "text"], rows.entries.map((e, i) => ({ kind, position: i, server: e.server, catalog: e.catalog, schema_name: e.schema, table_name: e.table, column_name: e.column, enc_type: e.encType, rule: e.rule })));
      }
    });
    return getRegistry(kind);
  }

  /** A registry file taken away. */
  async function deleteRegistry(kind) {
    await db.transaction(async (tx) => {
      await tx.query(sql(`delete from {S}.registry_file where kind = $1`), [kind]);
      if (kind === "schema") await tx.query(sql(`delete from {S}.schema_table`));
      else await tx.query(sql(`delete from {S}.sensitive_entry where kind = $1`), [kind]);
    });
  }

  return { migrate, ready, listDictionaries, getDictionary, putDictionary, deleteDictionary, getRegistry, putRegistry, deleteRegistry, schema: schemaName };
}
