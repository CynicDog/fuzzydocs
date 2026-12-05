# Corporate data governance: sensitive columns, permissions, the schema

fuzzydocs reads the same registry files the company's SQL masking (metchurial) does, so what is hidden in a database
query is hidden in the page too, and by the same rules. Each is opened in Settings › Personal data, read as JSON (text
opening with `[` or `{`) or as CSV with a header row, and kept in this browser (IndexedDB, `fuzzydocs-registry`),
never sent anywhere.

## IT meta

The company's centralized standard columns (`src/page/domain/meta/`), one a row, read from JSON or CSV with the
headings meta exports use, Korean or English: 표준컬럼명 (physical name), 논리명 (logical name), 데이터타입, 길이,
소수점, 도메인, 개인정보여부 (Y, 예, true), 암호화유형 (the enc_type), 마스킹규칙 (the rule), 설명. The standard words
(표준단어, 영문약어: 고객 = CUST, 번호 = NO) are a file of their own.

Personal data and masking come from the meta as from the sensitive file: each sensitive standard column is an entry by
its physical name and by its logical name, so `MBL_TEL_NO` in an extract and 휴대전화번호 in a sheet are both masked by
the meta's rule.

**Marked in the page.** A column can also be marked as personal data in the 거버넌스 page; the mark is an entry of the
same kind, kept in this browser beside the files, and takes effect at once.

## sensitive

The sensitive columns: `server, catalog, schema, table, column, enc_type, rule`.

```json
[
  {"server": "bronze", "schema": "MYSCHEMA", "table": "TBACCT", "column": "RRNO", "enc_type": "주민번호", "rule": "BACK7"},
  {"column": "MYSCHEMA.TBACCT.EMAIL", "enc_type": "이메일"},
  {"column": "ADDR", "enc_type": "주소"},
  {"table": "TBSECRET", "column": "*", "enc_type": "기밀"}
]
```

- `column` is required; `*` is every column of its table; a dotted column fills the empty parts, from the table back.
- **A column is sensitive wherever it is read**, matched by its name alone, case, `_` and `-` aside: in a sheet, a CSV,
  a Word or PowerPoint table, or a table a SQL file reads. The entry that agrees best with the column's table (its
  file's name, its sheet, its title; a query's table and schema) gives its `enc_type` and `rule`.
- **A near name**, one letter off a sensitive name of four Latin letters or digits or more (`rrmo` for `rrno`), is
  masked too, as fail-safe defaults ask: what is meant to be hidden is not shown because of a typo. A Hangul syllable
  apart is another word, not a typo (`주문번호` is not `주민번호`).
- **Strictly** (Settings › Matching), an entry naming a table matches only in that table; one naming none, anywhere.

## How a value is masked

The page masks as the UDF is told to (`udf(col, enc_type, rule)`), each masked letter or digit a dot, the value's
length and separators kept:

| given | masked |
|---|---|
| `rule` `BACK<n>` / `FRONT<n>` / `ALL` | the last n letters and digits / the first n / all |
| 주민번호, 외국인번호 | the last 7: `900101-•••••••` |
| 계좌번호, 운전자번호 | the last 6 |
| 여권번호, 전화번호 | the last 4 |
| 이메일 | the local part but its first letter: `k••.•••••@corp.com` |
| 이름 | all but the first letter: `김••` |
| 주소 | all after its first two words: `서울시 강남구 •••• •••` |
| any other type | all but the first letter |

Every value in a sensitive column is a sensitive value, masked by its column's rule wherever it appears: in its
column, in running text, in search and Ask snippets, in the passages export and in anything sent to an AI. A term the
dictionary marks 개인정보 is masked the same way: by the type its column's name says (이메일, 연락처, 주민번호), else
all but its first letter.

## Values known by their form

For each type the sensitive file lists, its values are also found by their form wherever text is shown or exported,
and masked by their type (`src/page/domain/privacy/forms.js`): a 주민번호 in a Word paragraph is as sensitive as one
in its column. The types are recognised by the names companies give them:

| kind | names | form |
|---|---|---|
| 주민번호 | 주민번호, 주민등록번호, RRN, RRNO | a date of birth, then 1 to 4 and six digits |
| 외국인번호 | 외국인번호, 외국인등록번호 | the same, then 5 to 8 |
| 이메일 | 이메일, 메일, EMAIL, E-MAIL | `local@domain.tld` |
| 전화번호 | 전화번호, 휴대폰번호, 연락처, PHONE, MOBILE, TEL | `010-1234-5678`, `02-123-4567` |
| 여권번호 | 여권번호, PASSPORT | `M12345678`, `M123A4567` |
| 운전자번호 | 운전자번호, 운전면허번호 | `11-22-333333-44` |
| SSN | SSN | `123-45-6789` |

An account number, a name or an address has no form of its own; it is masked through its column only. Dates and
amounts are never taken for one.

**Suspects.** A column no entry names, whose values mostly have one of these forms (three values at least, four in
five of them), is a suspect: what the sensitive file may be missing. Suspects are proposed as entries to add, each by
its table (its database table when the sheet is an extract of one) and its kind.

## permission

Who may see a sensitive column unmasked: `employee_id, server, catalog, schema, table, column`.

```csv
employee_id,server,schema,table,column
20120206,BRONZE,MYSCHEMA,TBACCT,EMAIL
77009999,BRONZE,MYSCHEMA,TBACCT,
```

The employee id set in Settings is whose permissions apply, to the sensitive file's columns and to the dictionary's
개인정보 alike; a column granted is shown as it is, its values' forms included. A permission grants the column it names, or every
sensitive column of its table when its `column` is empty, where its table is the column's table exactly (case and
backticks aside), and its schema the query's where a query names one. A `*` grants nothing. The folder's files have no
servers or catalogs, so those are not compared for a file's table; for a query's table they are what the query says.

## schema

The company's database tables and columns, in every form metchurial reads (`src/page/domain/schema/`):
`{"SCHEMA.TABLE": {"server", "columns": [name | {"name"} | {NAME: {type, length, scale}}]}}` (the key may be
`CATALOG.SCHEMA.TABLE`), a list of such objects, table objects (`{server, catalog, schema, table, columns}`) with
`{tables, defaults}`, and the managed CSV or TSV (`SERVER,SCHEMA,TABLE,COLNAME,TYPENAME,LENGTH,SCALE`) or its rows as
JSON (SYSCAT's `TABSCHEMA`, `TABNAME` too).

It ties the folder to the company's data (`src/page/application/schema/`):

- **Extracts.** A table found in a sheet, a CSV or a document is an extract of the database table holding most of its
  columns (names compared with case, `_` and `-` aside; two columns at least, and three in five of the table's).
- **Ossie.** An extract's dataset has its database table as its `source` (the file stays its provenance), and its
  fields carry the database's types (`database_type`).
- **Queries.** A column a query names without its table is the one table it reads whose schema has it
  (`?.amount` becomes `sales.orders.amount`); a `*` in the output is its table's columns, each its own lineage.
- **Sensitive columns.** An extract goes by its database table's name and schema too, so an entry naming `TBCUST`
  masks `TBCUST`'s columns in a sheet extracted from it, strictly as well.
- **The dictionary.** A term's page lists the database columns its names head, with their types, flagging a type that
  disagrees with the one declared.
- **The Schema view** (Terms, beside Ossie): the tables, how many the folder uses, how many columns a term names and
  how many are masked; for a table, its columns with their types, terms and masking, the sheets that are extracts of
  it and the queries that read or write it.

## The governance view

Terms › Governance shows the registry files and what they mean for the folder open; the files can be opened or
replaced there as in Settings:

- **The sensitive columns in the folder**: each with its file, its table (its database table when it is an extract
  of one), its type and rule, how it was matched (by name, a near name, its table's `*`, the dictionary's 개인정보),
  and how its values are shown; those the employee's permissions unmask, marked so.
- **Near names, to check**: columns masked for being one letter off a sensitive name. A column that only looks like
  one can be given an entry of its own.
- **Suspects**: columns no entry names whose values look sensitive, with the share and a masked sample; *Save as
  sensitive.json entries* gives them as entries to add to the file.
- **What the folder's queries expose**: each output column whose lineage (resolved through the schema where one is
  open) comes from a sensitive column. This is the final projection a query returns, which the masking of that query
  must cover.
- **Entries the schema does not know**: entries naming a column their table does not have in the schema; stale, or
  misspelt.

## In what leaves the page

- **Ossie**: a sensitive field's COMMON extension carries `sensitive: { enc_type, rule, from }` (from the sensitive
  file or the dictionary), beside its term and database type, and its `ai_context` says its values are masked. This
  holds whether or not masking is on for the session: it describes the data, it does not show it. The model holds no
  values.
- **The passages export** and **anything sent to an AI** are masked as the page shows text: each sensitive value by
  its column's type and rule, and the values of the listed types by their form.
