# Corporate data governance: sensitive columns, permissions, the schema

fuzzydocs reads the same registry files the company's SQL masking (metchurial) does, so what is hidden in a database
query is hidden in the page too, and by the same rules. Each is opened in Settings › Personal data, read as JSON (text
opening with `[` or `{`) or as CSV with a header row, and kept in this browser (IndexedDB, `fuzzydocs-registry`),
never sent anywhere.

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
- **A near name**, one letter off a sensitive name of four letters or more (`rrmo` for `rrno`), is masked too, as
  fail-safe defaults ask: what is meant to be hidden is not shown because of a typo.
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
dictionary marks 개인정보 is masked the same way, all but its first letter.

## permission

Who may see a sensitive column unmasked: `employee_id, server, catalog, schema, table, column`.

```csv
employee_id,server,schema,table,column
20120206,BRONZE,MYSCHEMA,TBACCT,EMAIL
77009999,BRONZE,MYSCHEMA,TBACCT,
```

The employee id set in Settings is whose permissions apply. A permission grants the column it names, or every
sensitive column of its table when its `column` is empty, where its table is the column's table exactly (case and
backticks aside), and its schema the query's where a query names one. A `*` grants nothing. The folder's files have no
servers or catalogs, so those are not compared for a file's table; for a query's table they are what the query says.

## schema

The company's database tables and columns (#125, coming): what ties the folder's sheets and queries to real tables.
