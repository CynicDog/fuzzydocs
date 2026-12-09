// SPDX-License-Identifier: Apache-2.0
// The repository's tables, as migrations: each a version and its SQL, run once, in order, in one transaction, under
// an advisory lock so that several replicas starting together run each once. `{S}` is the schema (FUZZYDOCS_DB_SCHEMA).
// No jsonb: the shape is rows (shape_level, shape_field), the instances are rows (item, group_node, term), and each
// value is a row in the table of its primitive type (docs/11-repository.md).
// A field's role is text the server checks against the page's roles (FIELD_ROLES), so a role added to the page
// needs no migration; its type is checked here, since the tables a value can go in follow from it.
// A text value is indexed by its first 200 characters (a btree entry has a size limit, and a prefix is what a search
// by beginning needs); no lower() index, which costs a save of the Enterprise dictionary a second.

export const MIGRATIONS = [
  {
    version: 1,
    name: "dictionaries, their shapes and typed values; the registries",
    sql: `
create table {S}.dictionary (
  id uuid primary key default gen_random_uuid(),
  page_key text not null unique,
  name text not null,
  term_label text not null,
  term_at smallint not null check (term_at >= -1),
  readme text,
  view_schema text unique,
  created_at timestamptz not null,
  changed_at timestamptz not null,
  revision bigint not null default 1
);
create table {S}.shape_level (
  dictionary_id uuid not null references {S}.dictionary on delete cascade,
  level_no smallint not null check (level_no >= 0),
  key text not null,
  name text not null,
  form text not null check (form in ('object', 'array')),
  primary key (dictionary_id, level_no),
  unique (dictionary_id, key)
);
create sequence {S}.shape_field_id_seq;
create table {S}.shape_field (
  id bigint primary key default nextval('{S}.shape_field_id_seq'),
  dictionary_id uuid not null references {S}.dictionary on delete cascade,
  owner_kind text not null check (owner_kind in ('top', 'level', 'term')),
  level_no smallint,
  parent_id bigint references {S}.shape_field on delete cascade,
  key text not null,
  name text not null,
  type text not null check (type in ('string', 'number', 'boolean', 'date', 'array', 'object')),
  item_type text check (item_type in ('string', 'number', 'boolean', 'date', 'object')),
  role text,
  position integer not null,
  check ((owner_kind = 'level') = (level_no is not null)),
  check ((type = 'array') = (item_type is not null)),
  foreign key (dictionary_id, level_no) references {S}.shape_level on delete cascade,
  unique nulls not distinct (dictionary_id, owner_kind, level_no, parent_id, key)
);
create sequence {S}.item_id_seq;
create table {S}.item (
  id bigint primary key default nextval('{S}.item_id_seq'),
  dictionary_id uuid not null references {S}.dictionary on delete cascade,
  kind text not null check (kind in ('dictionary', 'group', 'term'))
);
create index on {S}.item (dictionary_id);
create table {S}.group_node (
  item_id bigint primary key references {S}.item on delete cascade,
  dictionary_id uuid not null references {S}.dictionary on delete cascade,
  level_no smallint not null,
  parent_id bigint references {S}.group_node on delete cascade,
  name text not null,
  attrs_position integer,
  foreign key (dictionary_id, level_no) references {S}.shape_level on delete cascade,
  unique nulls not distinct (dictionary_id, parent_id, name)
);
create table {S}.term (
  item_id bigint primary key references {S}.item on delete cascade,
  dictionary_id uuid not null references {S}.dictionary on delete cascade,
  group_id bigint references {S}.group_node on delete cascade,
  record_no bigint not null,
  name text not null,
  position integer not null,
  unique (dictionary_id, record_no)
);
create index on {S}.term (group_id);
create index on {S}.term (dictionary_id, name text_pattern_ops);
create table {S}.value_text (
  item_id bigint not null references {S}.item on delete cascade,
  field_id bigint not null references {S}.shape_field on delete cascade,
  ord integer not null default 0,
  path text not null default '',
  v text,
  primary key (item_id, field_id, ord, path)
);
create index on {S}.value_text (field_id, left(v, 200) text_pattern_ops);
create table {S}.value_number (
  item_id bigint not null references {S}.item on delete cascade,
  field_id bigint not null references {S}.shape_field on delete cascade,
  ord integer not null default 0,
  path text not null default '',
  v numeric,
  primary key (item_id, field_id, ord, path)
);
create index on {S}.value_number (field_id, v);
create table {S}.value_boolean (
  item_id bigint not null references {S}.item on delete cascade,
  field_id bigint not null references {S}.shape_field on delete cascade,
  ord integer not null default 0,
  path text not null default '',
  v boolean,
  primary key (item_id, field_id, ord, path)
);
create index on {S}.value_boolean (field_id, v);
create table {S}.value_date (
  item_id bigint not null references {S}.item on delete cascade,
  field_id bigint not null references {S}.shape_field on delete cascade,
  ord integer not null default 0,
  path text not null default '',
  v date,
  primary key (item_id, field_id, ord, path)
);
create index on {S}.value_date (field_id, v);
create table {S}.value_composite (
  item_id bigint not null references {S}.item on delete cascade,
  field_id bigint not null references {S}.shape_field on delete cascade,
  ord integer not null default 0,
  path text not null default '',
  kind text not null check (kind in ('object', 'array')),
  length integer check ((kind = 'array') = (length is not null)),
  primary key (item_id, field_id, ord, path)
);
create index on {S}.value_composite (field_id);
create table {S}.dismissed_form (
  dictionary_id uuid not null references {S}.dictionary on delete cascade,
  record_key text not null,
  position integer not null,
  form text not null,
  primary key (dictionary_id, record_key, position)
);
create table {S}.registry_file (
  kind text primary key check (kind in ('schema', 'sensitive', 'ui-sensitive')),
  name text not null,
  at timestamptz not null,
  skipped integer not null default 0,
  default_catalog text not null default '',
  default_schema text not null default ''
);
create table {S}.schema_table (
  id bigserial primary key,
  position integer not null unique,
  server text not null,
  catalog text not null,
  schema_name text not null,
  table_name text not null,
  description text
);
create table {S}.schema_column (
  table_id bigint not null references {S}.schema_table on delete cascade,
  position integer not null,
  name text not null,
  type text not null,
  length numeric,
  scale numeric,
  remarks text,
  keyseq integer,
  primary key (table_id, position)
);
create index on {S}.schema_column (name);
create table {S}.sensitive_entry (
  kind text not null check (kind in ('sensitive', 'ui-sensitive')),
  position integer not null,
  server text not null,
  catalog text not null,
  schema_name text not null,
  table_name text not null,
  column_name text not null,
  enc_type text not null,
  rule text not null,
  primary key (kind, position)
);
create index on {S}.sensitive_entry (column_name);
`,
  },
  {
    version: 2,
    name: "kinds of entries, each on a level or the top with fields of its own; a field's look and size",
    sql: `
create table {S}.shape_kind (
  dictionary_id uuid not null references {S}.dictionary on delete cascade,
  kind_no smallint not null check (kind_no >= 0),
  key text not null,
  name text not null,
  level_no smallint,
  primary key (dictionary_id, kind_no),
  unique (dictionary_id, key),
  foreign key (dictionary_id, level_no) references {S}.shape_level on delete cascade
);
insert into {S}.shape_kind (dictionary_id, kind_no, key, name, level_no)
  select id, 0, 'term', term_label, case when term_at >= 0 then term_at end from {S}.dictionary;
alter table {S}.shape_field add column kind_no smallint, add column look text, add column size text;
update {S}.shape_field set kind_no = 0 where owner_kind = 'term';
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = '{S}.shape_field'::regclass and contype = 'u' loop
    execute format('alter table {S}.shape_field drop constraint %I', c);
  end loop;
end $$;
alter table {S}.shape_field
  add check ((owner_kind = 'term') = (kind_no is not null)),
  add foreign key (dictionary_id, kind_no) references {S}.shape_kind on delete cascade,
  add unique nulls not distinct (dictionary_id, owner_kind, level_no, kind_no, parent_id, key);
alter table {S}.term add column kind_no smallint not null default 0;
alter table {S}.term alter column kind_no drop default;
alter table {S}.term add foreign key (dictionary_id, kind_no) references {S}.shape_kind on delete cascade;
create index on {S}.term (dictionary_id, kind_no);
alter table {S}.dictionary drop column term_label, drop column term_at;
`,
  },
  {
    version: 3,
    name: "a dictionary's views: its entries grouped other ways than by their places",
    sql: `
create table {S}.shape_view (
  dictionary_id uuid not null references {S}.dictionary on delete cascade,
  view_no smallint not null check (view_no >= 0),
  key text not null,
  name text not null,
  primary key (dictionary_id, view_no),
  unique (dictionary_id, key)
);
create table {S}.shape_view_by (
  dictionary_id uuid not null,
  view_no smallint not null,
  ord smallint not null check (ord >= 0),
  source text not null check (source = 'kind' or source ~ '^(level|field):.' or source in ('use:folder', 'use:family')),
  primary key (dictionary_id, view_no, ord),
  foreign key (dictionary_id, view_no) references {S}.shape_view on delete cascade
);
`,
  },
  {
    version: 4,
    name: "a kind's layout: the field beside its entries' names, its cards' fields, its page's sections",
    sql: `
alter table {S}.shape_kind
  add column label text,
  add column card_set boolean not null default false,
  add column page_set boolean not null default false;
create table {S}.shape_kind_layout (
  dictionary_id uuid not null,
  kind_no smallint not null,
  part text not null check (part in ('card', 'page')),
  ord smallint not null check (ord >= 0),
  key text not null,
  primary key (dictionary_id, kind_no, part, ord),
  foreign key (dictionary_id, kind_no) references {S}.shape_kind on delete cascade
);
`,
  },
];
