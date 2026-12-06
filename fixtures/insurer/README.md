# Kestrelmoor Insurance DAC: an enterprise corpus

An English corpus of a fictional Irish non-life insurer, for trying fuzzydocs on a company's whole shared drive: its
documents, its records, its SQL and its databases' schema, all of one world. Everything is invented; identifiers are
valid under their standards and belong to nobody (`WORLD.md`, "Identifiers").

The rendered shared drive is committed: `drive/`, 522 files: `drive/Kestrelmoor Insurance DAC/` (125 .sql, 118 .pdf,
96 .docx, 77 .xlsx, 45 images, 18 .csv, 19 emails, 18 .pptx, an XML payment file and a Markdown report), and
`drive/registry/` with the schema and the sensitive columns (four files).
Open the drive's folder in the page. To make it again:

```sh
npm run corpus:insurer        # simulate, check, render into fixtures/insurer/drive
```

In the page, Settings › Personal data › Built-in example loads the company's schema and personal data columns, and Terms ›
+ Add a dictionary › The Enterprise Business Dictionary adds the dictionary its columns and documents are written in.

## The Korean edition

`ko/` is the same company in Korean: not another company and not a translation sentence by sentence, but each document
written again as a Korean non-life insurer's staff would write it (minutes as 의사록, reports in 개조식, policies in
조·항·호, emails as Korean business mail), with the same facts, figures, dates and identifiers. Its rules, terms and
number formats are in `ko/WRITING.ko.md`.

- `ko/docs/`: one Korean document for each English one (214: 95 documents, 119 SQL files), in Korean folders and
  file names (`01 이사회와 거버넌스/이사회/2025-03-27 이사회 의사록.md`); each names its English original in `original`.
  The SQL is the original's character for character; only its comments are Korean.
- `ko/drive/Kestrelmoor Insurance DAC/`: the Korean shared drive, rendered by the same pipeline (`render.mjs --lang ko`):
  the documents, and the records in Korean (monthly packs, broker statements, claim files and letters, policy
  schedules and renewal notices, bordereaux, dashboards, registers, the servers' DDL with Korean comments). PDFs and
  images are set in Apple SD Gothic Neo (then Noto Sans KR, Malgun Gothic). The Solvency II templates keep the labels of
  Implementing Regulation (EU) 2023/895, which has no Korean text; the SEPA file stays as the bank takes it.
- `ko/world/registry/`: the schema with every column's business term and every table's description in Korean
  (증권번호, 사고번호, 피보험자, 지급보험금, 개별추산액, 출재보험료, 보종, 담보), the same physical names
  (`tools/fixtures/insurer/terms-ko.mjs`, written by `registry-ko.mjs`). The sensitive columns hold no text, so the
  drive's registry carries the English `sensitive.json` and `.csv`.

`tools/fixtures/insurer/check-ko.mjs` holds the Korean documents to `world/facts.json` as the English checker does,
reading figures as Korean writes them (4,240만 유로, 2억 9,300만 유로, 3.2%p, a table's numbers in its `(단위: 백만 유로)`),
and checks the edition is complete and its SQL the original's. To make it again:

```sh
npm run corpus:insurer:ko     # registry, check, render into fixtures/insurer/ko/drive
```

## How it is made

The corpus is three layers, each checked against the one below it.

1. **The world.** `tools/fixtures/insurer/simulate.mjs` keeps the company's books claim by claim: premiums written
   month by month for five years, about 139,000 claims with their reporting, payments and case reserves, Storm Fennick
   and a Rotterdam container fire, the 2025 reinsurance programme, reserving by chain ladder and
   Bornhuetter-Ferguson, IFRS 17 under the premium allocation approach, the general ledger, and Solvency II technical
   provisions, own funds and an SCR by the standard formula's structure. It refuses to write unless the books tie
   (balance sheets balance, the trial balance nets to zero, the triangles' diagonals are the claims register, the
   storm's recovery is the layers' arithmetic). It writes `world/facts.json`, the tables in `world/tables/`, and the
   registry in `world/registry/`.
2. **The databases.** `tools/fixtures/insurer/databases.mjs`: seven servers in four dialects (Db2, PostgreSQL, SQL
   Server, Spark), 78 tables and 677 columns, every column with the business term it holds and, for personal data, how it is masked,
   with the strays any real estate has. It gives the schema (`schema-syscat.csv`, `schema.json`), the sensitive
   columns (`sensitive.json`, `sensitive.csv`), each server's DDL, and the page's built-in example.
3. **The documents.** `docs/` holds what people in the company wrote, one Markdown file each with its author, date,
   reader and the facts it quotes (`WRITING.md`): board minutes, the ORSA, the reserving report, policies, a policy
   wording and IPID, broker agreements, a breach report, emails, presentations, risk registers, and SQL in each
   server's dialect. `tools/fixtures/insurer/check.mjs` holds every figure in every document to the facts, and every
   SQL file to the databases through metchurial-js, the engine the page reads SQL with.

`tools/fixtures/insurer/render.mjs` writes the shared drive: the documents as .docx, .pptx and .xlsx complete enough for
Office to open (`office.mjs`, no library), PDFs and images printed by Chromium (`printer.mjs`: A4 with the letterhead and
page numbers; scans and screenshots), .txt, .md and .sql; and the records the company keeps as data (`families.mjs`):
monthly management accounts, claims MI, underwriting MI and Project Larch status; each broker's quarterly commission
statement; for 39 claims, a report, a letter and a scan or form; for 38 policies, a schedule and for household and
motor a renewal notice; monthly marine bordereaux; claims dashboards; and the trial balance, triangles, large claims and complaints registers,
commission statement, marine bordereau, headcount, the claims payment run as an ISO 20022 pain.001.001.09 file (valid
against the ISO 20022 schema), the Solvency II public disclosure templates with the codes of Implementing Regulation
(EU) 2023/895, and each server's DDL.

The standards the corpus relies on, and what was and was not verified, are in `STANDARDS.md`.

## What it does not have yet

- One year of documents (2025): 214 written (95 documents, 119 SQL files) and 308 kept as data; the world simulates
  five years and can carry more.
- Office files checked by strict parsers (python-docx, openpyxl, python-pptx), not yet by Office itself.
- Four Db2 query forms metchurial-js does not yet read: VALUES as a row source (in a CTE or in FROM), GROUPING SETS,
  REGEXP_LIKE, and LISTAGG … WITHIN GROUP. The Db2 queries are written around them. DDL is outside metchurial-js's
  scope (it reads queries), so the servers' DDL is not held to it; the Db2 DDL is written as db2look writes it.
- A few simplifications in the simulation, named in its comments: the correlations between Solvency II segments, the
  MCR's linear factors, and deferred acquisition costs as a share of unearned premium (the LRC roll-forward shows the
  difference as "other movements").
