# Data governance

This document covers how the page ties the folder and the business dictionary to the company's data: the registry
files (the database schema and the sensitive columns), the IT meta derived from them, the bridge that gives each
standard column its business term, personal data and masking, the 스키마 pages (standard columns, catalog, personal
data overview), and the semantic model written as Apache Ossie. The business dictionary itself is in [Business
terms](05-business-terms.md); the meaning signal the bridge reads is in [The meaning space (LSA)](04-meaning-space.md).

Previous: [Term suggestions](07-term-suggestions.md). Next: [Ask and AI](09-ask-and-ai.md).

**The shape of it.** The business dictionary says what the company's terms mean. The **IT meta** defines the
company's standard columns: physical name, logical name, type and length, and which are personal data under which
masking rule. The **schema** of every database (each server's SYSCAT) shows the standard columns in use across the
servers. The IT meta is the source of truth; the business dictionary is left-joined to it: every standard column has
at most one business term, and a term may be several standards, each in a role. The **bridge** is that join
(`src/page/application/semantic/`).

- [The registry files](#the-registry-files)
- [The schema](#the-schema)
- [The IT meta](#the-it-meta)
- [Proposing terms: the bridge](#proposing-terms-the-bridge)
- [Assigning: one term a standard](#assigning-one-term-a-standard)
- [One example, run](#one-example-run)
- [Personal data and masking](#personal-data-and-masking)
- [The 스키마 pages](#the-스키마-pages)
- [The semantic model (Ossie)](#the-semantic-model-ossie)
- [What it does not do](#what-it-does-not-do)

## The registry files

fuzzydocs reads the same registry files the company's SQL masking (metchurial) does, so what is hidden in a database
query is hidden in the page too, and by the same rules. **Settings › Personal data** (개인정보) opens each: the
schema, and the sensitive columns. Each is read as JSON (text opening with `[` or `{`) or as CSV with a header row, and
kept in this browser (IndexedDB, `fuzzydocs-registry`), never sent anywhere; or, when fuzzydocs's server serves the
page, in its repository as tables of tables, columns and entries ([The repository](11-repository.md#the-tables)).
The IT meta has no file of its own.

**Built-in example** loads the registry of the fictional insurer Kestrelmoor (`src/page/interface/terms/kestrelmoor.js`,
written by `tools/fixtures/insurer/simulate.mjs` from the same data as
`fixtures/insurer/world/registry/schema.json` and `fixtures/insurer/world/registry/sensitive.json`): 78 tables, 677
columns and 275 standard columns. With the built-in dictionary, its columns, their standards, their business terms and
the insurer corpus's documents connect from the start ([fixtures/insurer](../fixtures/insurer/README.md)).

## The schema

The company's database tables and columns, in every form metchurial reads (`readSchema`,
`src/page/domain/schema/schema.js`):

- `{"SCHEMA.TABLE": {"server", "columns": [name | {"name"} | {NAME: {type, length, scale}}]}}` (the key may be
  `CATALOG.SCHEMA.TABLE`), or a list of such objects;
- table objects (`{server, catalog, schema, table, columns}`) with `{tables, defaults}`;
- the managed CSV or TSV, or its rows as JSON: SYSCAT's
  `SERVER, SCHEMA, TABLE, COLNAME, TYPENAME, LENGTH, SCALE, REMARKS, KEYSEQ` (`TABSCHEMA`, `TABNAME` too).

A column keeps its `remarks` (the DDL's description) and its `key` (its place in the primary key, from `KEYSEQ`).

### What the schema ties

`src/page/application/schema/apply.js` lays the schema over the folder:

- **Extracts.** A table found in a sheet, a CSV or a document is an extract of the database table holding most of its
  columns: names compared with case, `_` and `-` aside; two columns at least, and three in five of the table's.
- **Queries.** A column a query names without its table is the one table it reads whose schema has it (`?.amount`
  becomes `MYSCHEMA.TBACCT.amount`); a `*` in the output is its table's columns, each its own lineage.
- **Sensitive columns.** An extract goes by its database table's name and schema too, so an entry naming `TBCUST`
  masks `TBCUST`'s columns in a sheet extracted from it, strictly as well.
- **The dictionary.** A term with no standard lists the database columns its names head, with their types, flagging a
  type that disagrees with the one declared.

## The IT meta

`deriveMeta` (`src/page/domain/meta/derive.js`) makes the standard columns from the schema and the sensitive file:

- Each physical name, in upper case, used anywhere is a candidate standard. Its type, length and scale are the ones
  most of its columns have; the others deviate. Its **logical name is the REMARKS most of its columns carry**.
- Two names with the same logical name, or spelt the same but for `_` and case, are one: the more used stands, and on
  a tie the one spelt in more parts. The other is no standard; it is near the first (`CUST_EMAIL`, described
  이메일주소 as `EMAIL_ADDR` is; `MBL_TELNO` for `MBL_TEL_NO`).
- Its domain comes from its last part (`DOMAINS`): `_CD` 코드, `_NO` 번호, `_NM` 명, `_DT` 일자, `_DTM` 일시, `_YM`
  년월, `_AMT` 금액, `_QTY` 수량, `_CNT` 건수, `_PRC` 단가, `_RT` 율, `_YN` 여부, `_ADDR` 주소, `_ID` 아이디.
- It is personal data, with its `enc_type` and rule, when the sensitive file names a column of its physical name or of
  its logical name.

**Standard words.** `learnWords` learns the words the names are made of (고객 = `CUST`) from pairs of a name and its
logical name, for matching the business terms to the standards; they are not shown or edited. A last part whose domain
word ends the logical name is that word (`NO` = 번호 in `CUST_NO`, 고객번호). A name of one part gives its word at once
(`ADDR` = 주소). A name all of whose parts but one are known gives the last, again until nothing more is learned. The
domain words are Korean, so on a schema described in English few words are learned: 20 from the English Kestrelmoor
registry, 63 from the Korean one.

**Conformance.** `conformance` (`src/page/application/semantic/conformance.js`) measures each database column
against the standard its physical name is:

- **standard**: its type, length and scale as the standard says (a length given for a type the standard gives none,
  such as DATE, is no difference);
- **deviates**: named as a standard, but its type, length or scale differ (`DW.D_CUST.ADDR`: 200 → 100);
- **non-standard**: no standard is named so; one spelt the same but for `_` and case is given as near it.

Each standard column lists where it is used: the servers, schemas and tables.

## Proposing terms: the bridge

`proposeBridge` (`src/page/application/semantic/bridge.js`) compares every term of the dictionary in use with every
standard column. It uses the term's own names only (name, 한글명, synonyms), not names it was given by an earlier
assignment. Names are compared by `normalName` (lower case, without spaces, `_`, `-`, `.`, brackets and `·`). For each
pair it collects signals, each from 0 to 1:

| signal | when | score |
|---|---|---|
| name | a name of the term is the logical name | 1 |
| name | else, a name of two letters or more begins the logical name, which is at most two letters longer (고객등급 of 고객등급코드) | 0.6 |
| spelling | else, the name nearest the logical name by letters (jamo for Hangul), $s = 1 - \mathrm{distance}/\mathrm{longer\ length}$, when $s \ge 0.85$ | $\min(0.45, 3(s - 0.8))$ |
| words | a name cut wholly into standard words, their abbreviations joined by `_`, is the physical name (고객 + 번호 = `CUST_NO`) | 0.9 |
| words | is the physical name but for its last part (`CUST_GRD` of `CUST_GRD_CD`) | 0.75 |
| words | else the share of the physical name's parts it has, over the larger part count, when the score is 0.3 or more | share × 0.6 |
| meaning | the logical name's closeness to the term's names in the folder's space of meaning ([`closeness`](04-meaning-space.md#queries)), when the cosine is over 0.3 | $\min(0.5, 0.5\cos)$ |
| context | the values under the folder's columns the term's names head, against those under columns headed by the physical name (else the logical name): shared values over the smaller set, when 0.3 or more | $\min(0.8, \mathrm{overlap})$ |

The name signals exclude each other; in Hangul a syllable apart is another word (주민번호 is not 주문번호), so spelling
alone, 0.45 at most, never makes a link. Meaning and context need an open folder.

The signals are fused as independent evidence, $\mathrm{score} = 1 - \prod (1 - s)$. A pair under `MIN_LINK`, 0.5,
is dropped. Each term keeps its three best links, highest score first, ties by physical name. Each link says which
signals made it.

## Assigning: one term a standard

The decision is made per standard column, the IT meta being the source of truth. `assignStandards` gathers, for each
standard, the terms that kept it among their three links, best first. Then, in order:

1. **A person's choice of none** (""): no term; the column is marked declined.
2. **A person's choice of a term**: that term, `how: "chosen"`, whatever the scores say. A choice naming a term that
   no longer exists is skipped.
3. **Sure**: the best candidate scores `SURE_LINK`, 0.9, or more, and either the next is below it by more than 0.15,
   or the best names the standard exactly (the name signal at 1) and the next does not. That term is assigned,
   `how: "sure"`. The exact-name rule is for Korean, where a compound begun by another term's name is the rule: 부서명
   is the standard 부서명's, while 부서, which only begins it, is its neighbour.
4. **Ask**: there are candidates, but none is sure. No term is assigned; **IT 메타 › 표준 컬럼** marks the column **?**,
   and the filter *To choose* (고를 것) lists it.
5. **None**: no candidate.

Two exact names at the top are never sure. Among equal scores the candidates keep the dictionary's order.

`roleOf` gives each standard its role: **key** for names ending `_CD`, `_NO`, `_ID`, `_KEY`, `_SN`, `_SEQ` or a domain
of 코드, 번호, 식별; **label** for `_NM`, `_NAME` or a domain of 명, 이름, 명칭; else **value**. A term may be several
standards: its key (`DEPT_CD`) and its label (`DEPT_NM`).

### A person's choice

On the standard's card (in IT 메타 › 표준 컬럼, or on the term's page), **+ Map a business term** or **Change** opens a
picker (`termPicker`, `src/page/interface/terms/standard.js`): up to five suggested terms with their scores, any term
found by name, or a new term registered by the standard's logical name. The choice is kept with the dictionary in use,
as `standards: { PHYSICAL_NAME: termKey }`, the term's key being its record id (`assignStandard`,
`src/page/interface/terms/terms.js`). It survives reloads and new schemas, and it overrides every signal. **Unmap**
keeps "" for the column. Choices an earlier page kept by term (`bridge`) are read by physical name (`createSemantic`,
`src/page/interface/terms/semantic.js`).

### What the term then takes

`giveStandards` (`src/page/interface/terms/terms.js`) runs when a dictionary is put in use and when the meta changes.
For each assigned standard, the term:

- answers to the standard's physical and logical names, so a column headed `CLM_NO` in a sheet or a query is the term
  everywhere the page names columns by terms: in its usage, in the semantic model, in the catalog;
- is personal data when the standard is, with its `enc_type` and rule (`standardMask`): a sheet headed 휴대폰 번호, a
  synonym of 휴대전화번호, is masked as `MBL_TEL_NO` is;
- takes its type from its key standard, else a value's, else its label's; the dictionary's own type is not used.

A term's page then shows the standards it is, with what made each match; the standards it may be that have no term
yet; whether it is personal data as the IT meta says; and the tables of every server that have its standards (as
named, deviating, or under a near, non-standard name). A type that disagrees between a term and its standard is
flagged (`bridgeIssues`).

## One example, run

The example uses the built-in Kestrelmoor registry: 78 tables, 677 columns, 275 standard columns and 20 learned
words. It was run in Node with the page's own functions (`readSchema`, `deriveMeta`, `learnWords`, `metaIndex`,
`proposeBridge`, `assignStandards`).

**`KMCLM01 CLM.CLAIM.CLM_NO`, REMARKS "Claim Number".**

1. `deriveMeta`: `CLM_NO` is used in 11 tables. Ten are `CHAR(18)` and one, `KMMART01 claims_mart.claim.clm_no`, is
   `VARCHAR(20)`. The standard is `CHAR(18)`, logical name "Claim Number", domain 번호, not personal data.
   `conformance` marks the mart's column as deviating in type and length.
2. Role: key (`_NO`).
3. With the built-in dictionary in use, the term **Claim Number** (synonyms `clm_no`, `claim no`, …) has the name
   "Claim Number". `normalName` gives `claimnumber` on both sides: **name**, 1. No word is learned for `CLM`, so words
   does not fire.
4. Score 1. No other term proposes `CLM_NO`, so it is **sure**: `CLM_NO` → Claim Number.
5. With the insurer drive read too (without its images and SQL analysis; measured for #173), meaning adds 0.46 and
   context 0.80. The score stays 1. Context is 100% because the synonym `clm_no` heads the same columns as the physical name.

**`PAS.CUSTOMER.BRTH_DT`, REMARKS "Birth Date".** The standard is `DATE`, domain 일자, role value. The sensitive file
lists it, so it is personal data, `DOB`, rule `BACK4`. Birth Date is the built-in dictionary's (Party › Person): its
name equals the logical name, name 1, sure. Birth Date then becomes personal data under `DOB`, `BACK4`: a column
headed by any of its names (생년월일, `dob`, `birth_dt`…) is masked.

**`PAS.CUSTOMER.CUST_NO`, REMARKS "Customer Identifier", is not a standard.** `CUSTOMER_ID` carries the same REMARKS
in 4 tables, `CUST_NO` in 3. `CUSTOMER_ID` stands and `CUST_NO` is near it: the catalog shows it as non-standard,
described as `CUSTOMER_ID`. With the built-in dictionary in use, `CUSTOMER_ID` → Customer Identifier by name.

**The same column without REMARKS.** When `CLM_NO`'s REMARKS are removed, it has no logical name, and no signal fires,
although `clm_no` is a synonym of Claim Number. It has no term. Given a folder with a column headed `CLM_NO` and
another headed "Claim Number" holding the same values, context alone scores 0.80: a candidate, marked **?**.

**Over the whole registry**, in Node without a folder: 187 of the 275 standard columns get a sure term from the
built-in dictionary. When it was three dictionaries, the insurance one gave 119, the enterprise one 63 and the finance
and actuarial one 5. The Korean registry (`fixtures/insurer/ko/world/registry/schema.json`, the same physical names
described in Korean) has 274 standard columns and 63 learned words; 185 of its 274 standard columns get a sure term,
up from 93 before the dictionary was in Korean. On the corporate corpus (`npm run corpus`, 29 terms), 27 terms are
linked and 26 standards are sure; the two terms left are metrics (매출액, 객단가), which are calculations, not columns.

So the "magic" is mostly one rule: **the DDL's description is the logical name, and the logical name is a term's
name.** The other signals add evidence or raise a question.

## Personal data and masking

Masking is off when the page opens: values are shown as they are until it is turned on in Settings › Personal data ›
Mask, for the session (`app.privacy.on`). What is personal data, and how it would be masked, is shown either way.
What is sent to an AI is masked as the page masks what it shows, so only while masking is on ([Ask and
AI](09-ask-and-ai.md#network-off-unless-a-provider-is-turned-on)).

**Personal data is the IT meta's to say.** The business dictionary does not mark it
(`src/page/application/glossary/sensitive.js`). The sensitive columns come from four sources (`reindexSensitive`,
`src/page/bootstrap/main.js`):

- the sensitive file;
- the IT meta's sensitive standards, each by its physical and its logical name, so `MBL_TEL_NO` in an extract and
  휴대전화번호 in a sheet are both masked by the meta's rule;
- the names of the terms given a sensitive standard (`from: "bridge"`);
- columns marked in the page (in 개인정보 현황, *Mark as personal data*), kept in this browser beside the files and
  taking effect at once.

### The sensitive file

The sensitive columns: `server, catalog, schema, table, column, enc_type, rule`.

```json
[
  {
    "server": "bronze",
    "schema": "MYSCHEMA",
    "table": "TBACCT",
    "column": "RRNO",
    "enc_type": "주민번호",
    "rule": "BACK7"
  },
  {"column": "MYSCHEMA.TBACCT.EMAIL", "enc_type": "이메일"},
  {"column": "ADDR", "enc_type": "주소"},
  {"table": "TBSECRET", "column": "*", "enc_type": "기밀"}
]
```

- `column` is required; `*` is every column of its table; a dotted column fills the empty parts, from the table back.
- **A column is sensitive wherever it is read**, matched by its name alone, case, `_` and `-` aside: in a sheet, a CSV,
  a Word or PowerPoint table, or a table a SQL file reads (`sensitiveOf`). The entry that agrees best with the column's
  table (its file's name, its sheet, its title; a query's table and schema) gives its `enc_type` and `rule`.
- **A near name**, one letter off a sensitive name of four Latin letters or digits or more (`rrmo` for `rrno`), is
  masked too, as fail-safe defaults ask: what is meant to be hidden is not shown because of a typo. A Hangul syllable
  apart is another word, not a typo (`주문번호` is not `주민번호`). A name the IT meta knows as a standard column of its
  own is never a near name of another (`CUST_NO` is not a typo of `CUST_NM`).
- **Strictly** (Settings › Personal data › Matching), an entry naming a table matches only in that table; one naming
  none, anywhere.

### How a value is masked

The page masks as the UDF is told to (`udf(col, enc_type, rule)`, `src/page/domain/privacy/`), each masked letter or
digit a dot, the value's length and separators kept:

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
column, in running text, in search and Ask snippets, in a term's sample values, in the passages export and in anything
sent to an AI. A masked value keeps its length, so what a search marks in a snippet stays in place. A keyword that is a
sensitive value is left out of keyword lists rather than shown as dots. A value of one character is masked in its own
column only: in running text it would mask every such letter. The semantic model holds no values.

### Values known by their form

For each type the sensitive file lists, its values are also found by their form wherever text is shown or exported,
and masked by their type (`src/page/domain/privacy/forms.js`): a 주민번호 in a Word paragraph is as sensitive as one in
its column. The types are recognised by the names companies give them:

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

## The 스키마 pages

Voca › IT 메타, its sections listed under it in the side panel (`src/page/interface/terms/governance.js`), below 용어 사전. The arrow at the end of each of the two cards folds or opens its sections. IT 메타's start folded and 용어 사전's open, and the choice is remembered in the browser:

- **표준 컬럼** (Standard columns): every standard column in a list, filtered by *To choose*, *Personal data*, *No
  business term*, *Unused* and *Off-standard*, found by a box and picked with ↑ and ↓; the one picked in full: its
  business term and role, the choice of its term, its masking, and the tables of each server that use it. The standard
  words fold under the list.
- **카탈로그** (Catalog): every table by server, each with a square for each column (standard, off-standard, masked,
  no standard); the one picked with its columns' standards, terms and masking, its joins, and the folder's files that
  use it: the sheets that are extracts of it and the queries that read or write it.
- **개인정보 현황** (Personal data overview): a pivot of the folder's sensitive columns above a table of them, how each
  was matched and from where; the near names; the suspects, each to mark; what the folder's queries expose (output
  columns whose lineage comes from a sensitive column, `queryExposures`); and entries naming a column their table does
  not have in the schema (stale, or misspelt).
- **시맨틱 모델 (Ossie)**: the semantic model, below.
- **관리** (Manage): the dictionary in use and the registry files, opened or replaced, with their rows.

표준 컬럼 and 카탈로그 are master and detail in one workspace as tall as the window: the list scrolls on its own and
keeps its place when one is picked; the picked one's name stays at the top of its pane.

## The semantic model (Ossie)

### The problem it answers

What a company's data *means* is written down nowhere in one place. It is spread over things that do not know about
each other:

- **the files**: sheets, slides, Word tables, CSV exports and SQL scripts, each with its own column names (`매출`,
  `매출액`, `Revenue`, `sales_amt`);
- **the databases**: their tables and columns, described in the DDL;
- **the dictionary of terms**: what 매출 is, its synonyms, how it is calculated;
- **people's heads**: which tables join on 고객번호, which column is a copy.

Every consumer of the data rebuilds that mapping for itself. A dashboard author does it once, an analyst writing SQL
again, and an AI asked "what was Q3 revenue by region?" guesses it every time. Different consumers end up with
different answers to the same question. This is the gap a **semantic layer** fills: one description of the data in
business terms (datasets, fields, metrics, relationships), which every tool and every AI reads instead of guessing.

**Ossie** (Apache Ossie, formerly Open Semantic Interchange, core spec 0.1.1) is a vendor-neutral YAML format for such
a description. fuzzydocs reads the company's data as an Ossie model from the IT meta (`semanticModel`,
`src/page/application/semantic/model.js`; the YAML by `src/page/application/glossary/ossie.js`). Voca › IT 메타 ›
시맨틱 모델 (Ossie) shows a one-line summary, the relationships, and the YAML with Copy and Save
(`<folder>.ossie.yaml`).

### What is in it, and where each part comes from

| part of the model | what it says | where fuzzydocs gets it |
|---|---|---|
| `datasets` | one per table of the schema, by server, schema and name, with its primary key | the schema (SYSCAT.COLUMNS, KEYSEQ) |
| `fields` | each column; its label the DDL description (REMARKS) or the standard's logical name; a date a time dimension | the schema and the IT meta |
| a field's `ai_context` | the business term it is (through its standard, as named or near), the term's names as synonyms, its definition, its role (key, label, value), and personal data with its masking rule | the IT meta, and the business dictionary left-joined to it |
| a field's COMMON extension | its type, standard, conformance (standard, deviates, near), role, term, sensitivity | the same |
| `relationships` | a table holding a key standard points to the table whose primary key is that standard alone, on the same server (`CLM.CLAIMANT.CLM_NO` → `CLM.CLAIM.CLM_NO`); a join in the folder's SQL between two tables of the schema confirms one, or adds one | the IT meta's key standards, KEYSEQ, and the folder's SQL (metchurial-js) |
| `metrics` | the terms' formulas, and the aggregates the folder's SQL computes | the dictionary, the SQL |

Nothing is proposed from values and nothing is accepted by hand: the relationships follow from the standards and the
queries. A table's joins are also listed in its 카탈로그 pane. What is written is what the page read; nothing is
invented. The model holds no values and no text.

### What it is worth

1. **An AI that answers in the company's terms.** Give the YAML to an AI with the question (attach it to Copilot or
   ChatGPT, put it beside the passages export in a folder Microsoft 365 Copilot indexes, or load it into an agent's
   context). The AI then knows that 매출, 매출액 and Revenue are one thing, and which table and column hold it. It knows
   집행률 is 집행 ÷ 예산 × 100, and that orders join customers on 고객번호. It stops inventing column names and
   formulas. This is the most immediate use, and it needs no other tool.
2. **One definition of each metric.** A metric written once in the model is the same in every dashboard and every
   answer. Tools that read Ossie or OSI models can import it instead of each defining "revenue" their own way.
3. **A catalog of the databases in business terms.** Each dataset says which term each column is, which columns are
   personal data under which rule, and which deviate from their standard: a list of what to fix.

### Getting the most from it

The model is only as good as the IT meta and the dictionary behind it. In order of effect:

1. **Describe every column in the DDL.** The REMARKS are the logical names, and the logical names are what terms are
   matched by. A column without REMARKS is matched only by learned words or by its values.
2. **Give every standard a business term.** A field without a term has no synonyms and no definition, so to an AI it is
   just a column name. IT 메타 › 표준 컬럼's filters *To choose* and *No business term* list what is left; the model's
   summary counts the columns named by a business term.
3. **Write formulas as expressions, not sentences.** `집행 ÷ 예산 × 100` runs on the folder's tables; `부서별 배정액
   합계` is prose. Use the dictionary's names (`SUM(집행)`, `단가 × 수량`); the term's page shows where the formula ran,
   or why not ([Business terms](05-business-terms.md#formulas-the-page-runs)).
4. **Keep primary keys single where a standard is a key.** A relationship needs a home table whose primary key is the
   standard alone.
5. **Put the SQL in the folder.** The queries people actually run say how tables join and what is summed; fuzzydocs
   reads them (metchurial-js) and adds their joins as relationships and their aggregates as metrics.
6. **Keep the sensitive file current.** The model carries each field's masking rule, so it can be handed to an AI
   safely; 개인정보 현황's suspects and stale entries say what to fix.
7. **Save the model again when the schema or the dictionary changes, and keep the YAML where others find it**: in
   version control, or in the shared folder an AI or BI tool reads.

### What it does not do yet

- **Dictionary formulas are written as the dictionary writes them** (`×`, `÷`, term names), under the `ANSI_SQL`
  dialect label; they are not translated into SQL.
- **Only the ANSI SQL dialect** is written; dialect-specific expressions are not.
- **The format is young** (core spec 0.1.1). Check which of your tools read it, and which version, before relying on
  an import.

## What it does not do

- **It does not learn.** A person's choice settles one column; it does not change how others are scored.
- **The name signal reads only the logical name.** A synonym equal to the physical name (`clm_no`) is no signal by
  itself. Without REMARKS, a column is matched only by learned words or by its values.
- **Learned words can mislead.** In Kestrelmoor, the one-part column `year` of `KMDW01 gold.broker_performance`,
  described "Fiscal Year", teaches `fiscalyear = YEAR`. A standard such as `BIRTH_YEAR` then shares the part `YEAR`
  with Fiscal Year (words 0.30) and, with meaning added, can become a wrong candidate marked **?**.
- **Context counts shared values, not their meaning.** Small codes overlap by chance: with the insurer drive open and
  the enterprise dictionary of #173, `CREDIT_QUALITY_STEP` (a `TINYINT`) got Separations at 0.80 (context 100%), marked **?**. Context 0.8 and meaning 0.5
  together make 0.9: sure without any name, when no other term is near.
- **Meaning alone reaches 0.5 at a cosine of 1.** `CREATED_AT` ("Created Timestamp") got Timestamp at exactly 0.5
  (#173), marked **?**. Meaning never makes a link sure alone.
- **A synonym is matched wherever it is written, whatever it means there.** So the built-in dictionary admits no
  synonym that names another of its concepts ([Business terms](05-business-terms.md#one-concept-one-term-one-name)). A
  company's own dictionary can still have such a synonym.
- **A term proposes at most three standards.** A standard that is a term's fourth best is no candidate of it.
- **The begun rule fits Korean.** It allows two more letters, a 코드 or 번호: "Claim" does not begin "Claim Number".
- **Relationships stay on one server**, and need a home table whose primary key is the standard alone. A composite
  key makes no home.
