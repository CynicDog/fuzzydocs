# Kestrelmoor Insurance DAC: an enterprise corpus

An English corpus of a fictional Irish non-life insurer, for trying fuzzydocs on a company's whole shared drive: its
documents, its records, its SQL and its databases' schema, all of one world. Everything is invented; identifiers are
valid under their standards and belong to nobody (`WORLD.md`, "Identifiers").

The rendered shared drive is committed: `drive/Kestrelmoor Insurance DAC/`, 522 files (125 .sql, 118 .pdf, 96 .docx,
77 .xlsx, 45 images, 20 .csv, 19 emails, 18 .pptx), and `drive/registry/` with the schema and the sensitive columns.
Open the drive's folder in the page. To make it again:

```sh
npm run corpus:insurer        # simulate, check, render into fixtures/insurer/drive
```

In the page, Settings › Privacy › Built-in example loads the company's schema and personal data columns, and Terms ›
+ Add a dictionary › The enterprise standard and Insurance (non-life) add the two dictionaries its columns and
documents are written in.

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
   Server, Spark), 64 tables, every column with the business term it holds and, for personal data, how it is masked,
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

- One year of documents (2025): 214 written (89 documents, 125 SQL files) and 308 kept as data; the world simulates
  five years and can carry more.
- Office files checked by strict parsers (python-docx, openpyxl, python-pptx), not yet by Office itself.
- Four Db2 query forms metchurial-js does not yet read: VALUES as a row source (in a CTE or in FROM), GROUPING SETS,
  REGEXP_LIKE, and LISTAGG … WITHIN GROUP. The Db2 queries are written around them. DDL is outside metchurial-js's
  scope (it reads queries), so the servers' DDL is not held to it; the Db2 DDL is written as db2look writes it.
- A few simplifications in the simulation, named in its comments: the correlations between Solvency II segments, the
  MCR's linear factors, and deferred acquisition costs as a share of unearned premium (the LRC roll-forward shows the
  difference as "other movements").
