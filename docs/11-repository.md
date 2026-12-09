# The repository (PostgreSQL)

When fuzzydocs's own server serves the page, the dictionaries and the registry files are kept in the server's
PostgreSQL repository instead of the browser, so that a team works from one copy. This document is how they are kept:
a dictionary's shape is the person's own, yet every value is a column of a primitive type in a table, with no jsonb
anywhere. How the server is run, from a process on a laptop to a cluster, is the deploying document (docs/12).

Previous: [Keeping](10-keeping.md). Back to the [Overview](01-overview.md).

The code: `src/server` (the server: its domain, the use of the repository, the PostgreSQL client and the repository's
tables, the HTTP, the start), and `src/page/infrastructure/store/server.js` (the page's side).

## What is kept where

| What | Served by fuzzydocs's server | Opened from a file, or served by anything else |
|---|---|---|
| Dictionaries (shape, terms, groups' attributes, README, dismissed inferred forms) | the server's repository | this browser ([Keeping](10-keeping.md)) |
| Registry files (schema, sensitive columns, the columns marked in the page) | the server's repository | this browser |
| The folder read, its documents, their text and index | this browser | this browser |
| Settings, the AI's configuration, the embedding model | this browser | this browser |

The documents are never sent: they are read, indexed and searched in the browser whichever keeps the dictionaries.
What goes to the server is what the person writes into the dictionaries and opens as registry files.

The page decides once, when it starts: served over http(s), it asks the address it came from for `readyz` and
`api/v1/info`; when both answer as fuzzydocs's server does, the dictionaries and registry files are the server's, else
the browser's, exactly as before (a page on GitHub Pages, or opened from disk, keeps them in the browser). It talks to
no address but its own origin; an architecture test holds the page to two gates of the network, the AI's and this one.
The panel does not say where the dictionaries are kept; its list carries it as `data-where` (`server`, `indexeddb`,
`local` or `memory`), which the server suite checks.

## Why the shape is rows, not tables or jsonb

A dictionary's shape is the person's: as many levels as they want, each named, fields of six types, objects holding
fields of their own. Two common ways to keep that are both refused here:
- **A jsonb column** holds anything, but its values are not typed columns: a number is whatever the JSON says, a date
  is text, and the database cannot index or check a field it does not know.
- **A table per dictionary**, its columns the shape's fields, is typed, but every edit of a shape is an `ALTER TABLE`:
  a lock on the data, a migration per edit, a type change that rewrites a table, and as many tables as dictionaries.

Instead, the shape is data (a metamodel): the levels and fields are rows, the groups and terms are rows, and each value
is a row in the table of its primitive type. A shape's edit is then ordinary DML in one transaction, the tables never
change, any number of dictionaries share them, and every value is typed (`numeric`, `boolean`, `date`, `text`). For
people and tools that want a dictionary as columns, it has views of its own, made from its shape (below).

## The tables

All in one schema, `fuzzydocs` by default (FUZZYDOCS_DB_SCHEMA), made by the migrations
(`src/server/infrastructure/repository/schema.js`), run at start under an advisory lock, so that replicas starting
together run each once.

**The shape.**
- `dictionary`: its id (uuid), the page's key (`page_key`), name, README, when it was made and changed, and its
  `revision`.
- `shape_level`: a level a row, in order (`level_no`), its key, name and form (`object` keyed by its groups' names, or
  `array` of groups naming themselves).
- `shape_kind`: a kind of entry a row (`kind_no`): its key, what its entries are called, and the level they are on
  (`level_no`, null for the top). Migration 2 made each dictionary's one term (its `term_label` and `term_at`) its
  kind 0.
- `shape_kind_layout`: a kind's layout's lists (`part`: `card` or `page`, in order); the field beside its entries'
  names is `shape_kind.label`, and `card_set`, `page_set` say whether it gives each list (one of none is one said).
- `shape_view`, `shape_view_by`: a view a row (`view_no`, its key and name), and its ways to group by in order (`ord`,
  `source`: `kind`, `level:<key>`, `field:<key>`, `use:folder`, `use:family`).
- `shape_field`: a field a row: whose it is (`owner_kind`: the top, a level's group attributes, or a kind of entry,
  `kind_no`), its parent (an object's, or a list of objects' fields under it), key, name, `type` (string, number,
  boolean, date, array, object), a list's `item_type`, its `role` (synonyms, Korean name, formula, definition, …), how
  the page shows it (`look`, `size`) and its position.
  The type is checked by the table, since the tables a value can go in follow from it; the role is checked by the
  server against the page's roles, so a role the page adds needs no migration.

**The instances.**
- `item`: anything that holds values (a group or a term), so that the value tables have one key.
- `group_node`: a group of a level (대분류 › 중분류 › …), under its parent group, unique by name under its parent;
  `attrs_position` when it has attributes of its own (the order the page keeps them in).
- `term`: an entry, of its kind (`kind_no`), under the group of its kind's level, its record number and its place in
  the list.

**The values**, a row a value, in the table of its type:

| Table | `v` | Holds |
|---|---|---|
| `value_text` | text | strings, a list's elements, and a value of any field that is not of the field's type (a date field holding 2025년 상반기) |
| `value_number` | numeric | numbers, exactly as written |
| `value_boolean` | boolean | booleans |
| `value_date` | date | a date field's YYYY-MM-DD |
| `value_composite` | (kind, length) | that an object or a list is there, and a list's length |

Each is keyed by `(item_id, field_id, ord, path)`: `ord` is a list's element (0 for one value), `path` is empty for
everything the shape names. A value the shape says nothing of, an object field given no fields of its own (the page
takes it as JSON) or a list holding lists or objects, is kept to its last part all the same, each part a row with its
`path` as a JSON pointer (`/limits/0`); its objects and lists are composites. So whatever the page keeps comes back
as it was, typed, with no JSON text kept anywhere. (Such a value's keys come back in the order of their paths.)

`dismissed_form` keeps the inferred forms dismissed for a term, by record, in order.

The Enterprise Business Dictionary, for scale, is 2 levels and 14 fields; 121 groups and 758 terms; 9,816 text values
and 2,444 composites (its lists and 공통표준 objects). Its first term, Party, is a `term` row under the group Party ›
Party and role, with a `value_text` row for its definition, one for each of its two synonyms (ord 0 and 1), one for
its Korean name, one for each source, and one for each of the 공통표준 object's four parts, beside a composite for each
of its lists and one for its object.

**Registry files** have shapes of their own that never change, so they are plain tables: `registry_file` (its kind,
name, when, how many rows were skipped, the schema's defaults), `schema_table` and `schema_column` (the server,
catalog, schema and table, a table's description; a column's name, type, length, scale, remarks and key position),
and `sensitive_entry` (the sensitive file's entries and the page's own marks: server, catalog, schema, table, column,
enc_type, rule). A file is read as the page reads it (JSON in any of its forms, or CSV) and given back as JSON the page
reads to the same tables and entries (`src/server/domain/registry/registry.js`).

Indexes: each value table on `(field_id, v)`, text by its first 200 characters (`text_pattern_ops`, for a search by
beginning; a btree entry has a size limit). A `lower(v)` index was measured to cost a save of the Enterprise
dictionary a second and is not made.

## A dictionary's views

Saved, a dictionary gets a schema of views of its own, `dict_` and its name in ASCII (its key when its name has
none: `dict_enterprise_business_dictionary`), made again in the same transaction as every save
(`src/server/infrastructure/repository/views.js`):
- `terms`: a row a term (the kind keyed `term`, else the first): `term_id`, `record_no`, a column per level of its
  place (named as the level is), its name (named as the kind calls its entries), and a typed column per single-valued
  field, an object's fields as `object.field`;
- `term_<field>`: a row per element of each list (`term_id`, `ord`, `value`; a list of objects, a column per field);
- another kind's the same, named as it is: `code_value`, `code_value_<field>`, its place running to its own level.

```sql
select "Term", "Korean name", "Public data standard.abbreviation"
from dict_enterprise_business_dictionary.terms
where "Subject area" = 'Claims';

select t."Term", s.value
from dict_enterprise_business_dictionary.terms t
join dict_enterprise_business_dictionary."term_Synonyms" s using (term_id);
```

They are views only: the data stays in the tables above, which a shape's edit never alters. A database role without
the right to create a schema still saves dictionaries: the views are left out and the save says so. Free values (an
object the shape gives no fields) are not in the views.

## Writing, and two people at once

The page writes a dictionary whole, as it keeps it, at the revision it read it at (`PUT api/v1/dictionaries/:key`):
in one transaction the dictionary's row is locked, its revision checked, its old rows deleted, its new rows put in a
table at a time (`insert … select * from unnest($1::bigint[], …)`, a parameter per column), its views made again and
its revision raised. A revision that is no longer the current one (someone saved first) is refused with 409; the page
reads the dictionary again, shows it as the repository has it, and says so, so that the change is made again on the
latest copy.

The API also takes a new shape for a kept dictionary (`PUT api/v1/dictionaries/:key/shape`), for callers other than
the page (which reshapes in the browser and saves the whole): levels kept by key, a field taken away taking its
values, and a field whose type changes has its values cast, only where nothing is lost (`src/server/domain/dictionary/shape.js`):

| From → to | Cast |
|---|---|
| anything → string | as written (`true`, `100`) |
| string → number | a number as written (`2.5e3`), an empty one as nothing |
| string → boolean | true/t/yes/y/1/예/네, false/f/no/n/0/아니오 |
| string → date | YYYY-MM-DD, or 2025.1.2, 2025년 1월 2일 when it is a real day |
| one value ↔ list | a value is a list of one; a list of one or none is its value |
| number ↔ boolean | 1 and 0 |
| to or from an object | only when the field has no values |

Any value that cannot be cast is listed in the 409 (`rejected`: the term, the field, the types, the value), and
nothing is written.

Measured on PostgreSQL 18 in a container on a laptop, the median of five: the Enterprise dictionary is saved in about
130 ms (all 12,000 value rows), read in about 20 ms, and given a new shape whose type change casts every note (a
text to a list) in about 170 ms; its views are made in a few milliseconds.

## The API

| Method and path | Does |
|---|---|
| `GET /healthz` | the process is up (the database not asked) |
| `GET /readyz` | the repository is reachable and migrated: 200, else 503 |
| `GET /api/v1/info` | what keeps the data, and whether a write needs a token |
| `GET /api/v1/dictionaries` | every dictionary, each `{ dictionary, revision }` |
| `GET /api/v1/dictionaries/:key` | one, with its revision and its views' schema |
| `PUT /api/v1/dictionaries/:key` | `{ dictionary, revision }`, kept whole: `{ revision, view, warning }` |
| `PUT /api/v1/dictionaries/:key/shape` | `{ shape, revision }`: a new shape, cast strictly; 409 with what it would lose |
| `DELETE /api/v1/dictionaries/:key` | the dictionary and its views |
| `GET`, `PUT`, `DELETE /api/v1/registry/:kind` | a registry file (schema, sensitive, ui-sensitive), `{ name, text }` |

With FUZZYDOCS_TOKEN set, a write (PUT, DELETE) carries `Authorization: Bearer <token>`, else 401; the page asks for
the token once and keeps it for the tab's session. Reads are open to whoever reaches the server, so it belongs behind
the network's own controls. Each request is logged as a line of JSON (method, path, status, time); never a body, a
token or a header.

## The client

The server is Node's standard library alone, and so is its PostgreSQL client (`src/server/infrastructure/postgres`):
the protocol's version 3, SCRAM-SHA-256 (PostgreSQL's default), md5, a password in cleartext only over TLS, TLS by
libpq's sslmode (disable, allow, prefer, require, verify-ca, verify-full), parameters as text, and a small pool.
DATABASE_URL, or the PG* variables, say where the database is. It needs PostgreSQL 15 or later (`unique nulls not
distinct`).

## Testing it

`npm run test:server` runs the repository and the server against the PostgreSQL that DATABASE_URL names, each run in a
schema of its own, dropped after (`tests/server`): the client, the migrations started twice at once, the Enterprise
dictionary and a dictionary of one's own shape read back as they were, revisions, the views' columns and types, the
registry files, the API with a type change cast and one refused, the token, and a stop that finishes what is under
way. Without DATABASE_URL it says so and skips. `npm test` holds the parts that need no database (`tests/unit/server`):
SCRAM against RFC 7677's example, the protocol's framing, the round trip of rows, the casts, the registry files, the
views' statements. The browser suite `tests/browser/suites/server.mjs` opens the page from the server and finds a
dictionary of its own shape again in a fresh browser.
