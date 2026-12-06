# How fuzzydocs works, end to end

fuzzydocs reads a folder, takes a dictionary and a schema, and joins the three. Each step below says what the person
sees and what the code does, with the thresholds and weights the code sets. No AI model takes part: the matching is a
fixed set of rules, and nothing leaves the browser.

## The pipeline

```mermaid
flowchart TD
  F[Folder] --> L[List files<br>infrastructure/files]
  L --> W[Read in workers<br>infrastructure/extract]
  W --> C[Corpus: terms, index, edges, LSA<br>application/indexing]
  D[Dictionary<br>Terms › + 사전 추가] --> G[Terms in use]
  G -->|folded into concepts| C
  S[Schema CSV/JSON + sensitive file<br>Settings › 개인정보] --> M[IT meta: standard columns<br>domain/meta/derive.js]
  M --> B[proposeBridge: signals per term × standard]
  G --> B
  C -->|meaning, context| B
  B --> A[assignStandards: chosen, sure, ? or none]
  P[Person's choice] --> A
  A --> T[Terms take the standards' names, type, mask]
  T --> X[Masking, catalog, 개인정보 현황, Ossie model]
  M --> X
  C -->|SQL joins, aggregates| X
```

## 1. Opening a folder

**Listing.** The folder comes from the folder picker, a folder input or a drop
(`src/page/infrastructure/files/files.js`). Subfolders starting with `.` or `$`, and `node_modules`, are skipped.
Only files of a kind the page reads are kept (`kindOf`, `src/page/domain/document/kinds.js`), up to `FILES_MAX`,
20,000.

**Reading.** `readRoots` (`src/page/bootstrap/main.js`) caches each file's read by folder, path, size and modified
time, so only new or changed files are read. They go to a pool of workers, one fewer than the cores, between one and
eight, each file to the worker with the fewest waiting (`src/page/infrastructure/workers/pool.js`). A file over 300 MB
(`FILE_MAX`) is listed as too large. In the worker, `extractFile` (`src/page/infrastructure/extract/extract.js`) reads
it by its kind:

- Under an Office extension the first bytes decide: a zip is read as Word, Excel or PowerPoint, with its tables
  ([tables.md](tables.md)); an OLE container is protected; anything else is damaged or encrypted. Each refusal is named.
- A PDF gives its text ([pdf.md](pdf.md)); an image, the text the page's own OCR finds ([ocr.md](ocr.md)).
- CSV and TSV become tables; Markdown and text become blocks.
- A SQL file is cut into statements in the worker. Back on the page, `readSql` hands it to metchurial-js, up to 2 MB
  (`SQL_MAX`), which runs in workers of its own: up to four, one fewer than the cores, each script to an idle one
  (`src/page/infrastructure/sql/analyzer.js`). The tables it reads and writes become tables of the columns it names ([sql.md](sql.md)).

The text indexed is cut at 2,000,000 characters (`TEXT_MAX`).

**Terms and passages.** The worker cuts the text into terms with `termsOf` (`src/page/domain/text/terms.js`): NFKC,
lower case, words by `Intl.Segmenter`, Korean words cut to their stems, stop words, single characters and numbers left
out. Passages are made later, when first asked for (`src/page/domain/document/passages.js`): the text under a heading
up to about 1,200 characters, a table as its first 30 rows, never across a page, a slide or a chat turn.

**Index and edges.** Once every file is in, images' OCR is corrected toward the dictionary's and the folder's words
(`correctOcr`), and `Corpus.build` (`src/page/application/indexing/corpus.js`) makes the rest:

- the TF-IDF index, `w(t, d) = (1 + ln tf) × (ln((N + 1) / (df + 1)) + 1)`, each document scaled to length 1
  (`src/page/domain/relevance/index-build.js`);
- edges by cosine similarity, at `min` 0.15 or above and no limit on neighbours by default (the settings `min` and
  `k`); a term in more than half of the documents is skipped; at 0.9 (`NEAR_SAME`) two documents are nearly the same
  (`similar.js`);
- edges from a document's own links (weight 1); from a SQL file to a document holding a table it uses, by the table's
  name or by two shared columns; and between SQL files using the same table (weight 0.9,
  `src/page/domain/sql/links.js`);
- the space of meaning (LSA), the dictionary's terms folded in ([relevance.md](relevance.md)).

The reads are kept in this browser ([keeping.md](keeping.md)).

## 2. Choosing a dictionary

**Terms › + 사전 추가** adds a dictionary: the built-in Enterprise Business Dictionary
(`src/page/interface/terms/enterprise.js` and its areas under `enterprise/`, 758 terms, each in Korean too: a company's business, its
finance and risk, and a non-life insurer's business in one taxonomy), a JSON file in any shape [terms.md](terms.md)
lists, or a shape drawn by hand, kept in IndexedDB (`src/page/infrastructure/store/dictionaries.js`). **One dictionary
is in use at a time**: the one last picked (`use` in `src/page/interface/terms/terms.js`). The built-in one covers the
general and the insurance business together, so an insurer's folder needs no second dictionary.

Putting a dictionary in use does three things. The corpus folds each term's single-word names into one concept and
makes the space of meaning again (`Corpus.setDictionary`). OCR is corrected again. Personal data is worked out again
(step 4).

**How a term meets the folder.** A term's names are its name, its Korean name (한글명) and its synonyms (`termNames`,
`src/page/domain/glossary/glossary.js`); after step 3, also the names of the standard columns it is. Names are
compared by `normalName`: lower case, without spaces, `_`, `-`, `.`, brackets and `·`. So `Claim Number`,
`claim_number` and `CLAIMNUMBER` are one name.

- **Columns** (`columnIndex`, `src/page/application/glossary/usage.js`): every column of every table found is indexed
  once by its normalised header. A term's columns are those its names head.
- **Mentions** (`usageOf`): the documents whose lower-cased text contains a name of two characters or more, counted
  as substrings.
- **Pivot** (`termUses`, `pivot.js`): a document mentions a term when every word of one of its names is in the
  document's index.
- **Near names** (`nearColumnsOf`): headers a few edits from a name, by `editsAllowed` ([terms.md](terms.md)).

**The overview counts** (`renderOverview`, `terms.js`):

- **Used most**: the 12 terms naming the most columns, by name, Korean name and synonyms.
- **Used, by 대분류**: in each first-level group, the terms naming at least one column, of all its terms.
- **Not registered**: the 25 column headers no term names, most used first, each pointed at its nearest term by edits
  when one is near.
- **Not used**: terms naming no column (the first 40).

**Putting a term in** (용어 입력; `src/page/application/glossary/suggestions.js`): the panel beside the form suggests
the group the term goes in, by the dictionary's own words, the Korean names, the space of meaning and the schema's
tables, each chip with a calibrated likelihood; its synonyms, by the columns that abbreviate or are described by it;
and the columns no term names. [suggestions.md](suggestions.md) has how each was measured, held out across the three
built-in dictionaries, and the numbers before and after.

The number beside each term in the index is its columns. The pivot counts documents, columns or mentions by the
dictionary's levels against the folder's folders, kinds or years.

## 3. The schema, the IT meta, and the bridge

### Reading the schema

**Settings › Personal data** (개인정보) opens the database schema and the sensitive columns file, or the built-in
example of the fictional insurer Kestrelmoor (`src/page/interface/terms/kestrelmoor.js`, the same data as
`fixtures/insurer/world/registry/schema.json` and `sensitive.json`). `readSchema` (`src/page/domain/schema/schema.js`)
reads SYSCAT's rows (`SERVER, SCHEMA, TABLE, COLNAME, TYPENAME, LENGTH, SCALE, REMARKS, KEYSEQ`) as CSV or JSON. A
column keeps its `remarks` (the DDL's description) and its `key` (its place in the primary key, from KEYSEQ).
`applySchema` (`src/page/application/schema/apply.js`) then ties a sheet to the table it is an extract of: at least
two of its columns, and three in five.

### Deriving the IT meta

No meta file is needed. `deriveMeta` (`src/page/domain/meta/derive.js`) makes the standard columns from the schema and
the sensitive file:

- Each physical name, in upper case, used anywhere is a candidate standard. Its type, length and scale are the ones
  most of its columns have. Its **logical name is the REMARKS most of its columns carry**.
- Two names with the same logical name, or spelt the same but for `_` and case, are one: the more used stands, and on
  a tie the one spelt in more parts. The other is no standard; it is near the first.
- Its domain comes from its last part: `_CD` 코드, `_NO` 번호, `_NM` 명, `_DT` 일자, `_AMT` 금액, and others in
  `DOMAINS`.
- It is personal data, with its `enc_type` and rule, when the sensitive file names a column of its physical name or of
  its logical name.

KEYSEQ is not used here. It is used by the semantic model (step 4).

`learnWords` then learns the standard words (고객 = `CUST`) from pairs of a name and its logical name. A last part whose
domain word ends the logical name is that word (`NO` = 번호 in `CUST_NO`, 고객번호). A name of one part gives its word
at once. A name all of whose parts but one are known gives the last. The domain words are Korean, so on a schema
described in English few words are learned.

`conformance` (`src/page/application/semantic/conformance.js`) measures each database column against the standard it
is named as: standard, deviates, or non-standard and perhaps near one ([semantic.md](semantic.md)).

### Proposing terms: `proposeBridge`

`proposeBridge` (`src/page/application/semantic/bridge.js`) compares every term of the dictionary in use with every
standard column. It uses the term's own names only, not names it was given by an earlier assignment. For each pair it
collects signals, each from 0 to 1, in this order:

| signal | when | score |
|---|---|---|
| name | a name of the term is the logical name, by `normalName` | 1 |
| name | else, a name of two letters or more begins the logical name, which is at most two letters longer (고객등급 of 고객등급코드) | 0.6 |
| spelling | else, the name nearest the logical name by letters (jamo for Hangul), `1 − distance / longer length`, when 0.85 or more | `min(0.45, (s − 0.8) × 3)` |
| words | a name cut wholly into learned words, their abbreviations joined by `_`, is the physical name | 0.9 |
| words | is the physical name but for its last part (`CUST_GRD` of `CUST_GRD_CD`) | 0.75 |
| words | else the share of the physical name's parts it has, over the larger part count, when the result is 0.3 or more | share × 0.6 |
| meaning | the logical name's place in the folder's LSA space against the mean of the term's names (`Corpus.closeness`), when the cosine is over 0.3 | `min(0.5, cos × 0.5)` |
| context | the values under the folder's columns the term's names head, against those under columns headed by the physical name (else the logical name): shared values over the smaller set, when 0.3 or more | `min(0.8, overlap)` |

The name signals exclude each other. Meaning and context need an open folder.

The signals are fused as independent evidence: **score = 1 − Π(1 − s)**. A pair under `MIN_LINK`, 0.5, is dropped.
Each term keeps its three best links, highest score first, ties by physical name. Spelling alone, at 0.45 at most,
never reaches 0.5.

### Assigning: `assignStandards`

The decision is made per standard column, the IT meta being the source of truth. `assignStandards` gathers, for each
standard, the terms that kept it among their three links, best first. Then, in order:

1. **A person's choice of "" (none)**: no term; the column is marked declined.
2. **A person's choice of a term**: that term, `how: "chosen"`, whatever the scores say. A choice naming a term that
   no longer exists is skipped.
3. **Sure**: the best candidate scores `SURE_LINK`, 0.9, or more, and the next is below the best by more than 0.15.
   That term is assigned, `how: "sure"`.
4. **Ask**: there are candidates, but none is sure. No term is assigned; **Terms › 스키마 › 표준 컬럼** marks the column
   **?**, and the filter **To choose** (고를 것) lists it.
5. **None**: no candidate.

A tie at the top is never sure: the next is not below the best. Among equal scores the candidates keep the
dictionary's order.

`roleOf` gives each standard its role: **key** for names ending `_CD`, `_NO`, `_ID`, `_KEY`, `_SN`, `_SEQ` or a domain
of 코드, 번호, 식별; **label** for `_NM`, `_NAME` or a domain of 명, 이름, 명칭; else **value**. A term may be several
standards, its key and its label.

### A person's choice

On the standard's card, **+ Map a business term** or **Change** opens a picker (`termPicker`,
`src/page/interface/terms/standard.js`): up to five suggested terms with their scores, any term found by name, or a
new term registered by the standard's logical name.
The choice is kept with the dictionary in use, as `standards: { PHYSICAL_NAME: termKey }`, the term's key being its
record id (`assignStandard`, `terms.js`). It survives reloads and new schemas, and it overrides every signal. **Unmap**
keeps "" for the column. Choices an earlier page kept by term (`bridge`) are read by physical name (`createSemantic`,
`src/page/interface/terms/semantic.js`).

### What the term then takes

`giveStandards` (`terms.js`) runs when a dictionary is put in use and when the meta changes. For each assigned
standard, the term:

- answers to the standard's physical and logical names, so a column headed `CLM_NO` in a sheet or a query is the term
  everywhere the page names columns by terms;
- is personal data when the standard is, with its `enc_type` and rule (`standardMask`);
- takes its type from its key standard, else a value's, else its label's; the dictionary's own type is not used.

### One example, run

The example uses the built-in Kestrelmoor registry: 78 tables, 677 columns, 275 standard columns and 20 learned
words. It was run in Node with the page's own functions (`readSchema`, `deriveMeta`, `learnWords`, `metaIndex`,
`proposeBridge`, `assignStandards`).

**`KMCLM01 CLM.CLAIM.CLM_NO`, REMARKS "Claim Number".**

1. `deriveMeta`: `CLM_NO` is used in 11 tables. Ten are `CHAR(18)` and one, `KMMART01 claims_mart.claim.clm_no`, is
   `VARCHAR(20)`. The standard is `CHAR(18)`, logical name "Claim Number", domain 번호, not personal data.
   `conformance` marks the mart's column as deviating in type and length.
2. Role: key (`_NO`).
3. With the built-in dictionary in use, the term **Claim Number** (사고접수번호; synonyms `clm_no`, `claim no`, …)
   has the name "Claim Number". `normalName` gives `claimnumber` on both sides: **name**, 1. No word is learned for
   `CLM`, so words does not fire.
4. Score 1. No other term proposes `CLM_NO`, so it is **sure**: `CLM_NO` → Claim Number.
5. With the insurer drive read too (without its images and SQL analysis), meaning adds 0.46 and context 0.80. The
   score stays 1. Context is 100% because the synonym `clm_no` heads the same columns as the physical name.

**`PAS.CUSTOMER.BRTH_DT`, REMARKS "Birth Date".** The standard is `DATE`, domain 일자, role value. The sensitive file
lists it, so it is personal data, `DOB`, rule `BACK4`. Birth Date is the built-in dictionary's (Party › Person): its
name equals the logical name, name 1, sure. Birth Date then becomes personal data under `DOB`, `BACK4`: a column headed
by any of its names (생년월일, `dob`, `birth_dt`…) is masked. When the built-in dictionary was three, the insurance one
in use proposed nothing for `BRTH_DT`, and the enterprise one nothing for `CLM_NO`: of the 275 standards, 119 had a
sure term with the insurance dictionary, 63 with the enterprise one and 5 with the finance and actuarial one; with the
one dictionary, 187 do (in Node, without a folder).

**`PAS.CUSTOMER.CUST_NO`, REMARKS "Customer Identifier", is not a standard.** `CUSTOMER_ID` carries the same REMARKS
in 4 tables, `CUST_NO` in 3. `CUSTOMER_ID` stands and `CUST_NO` is near it: the catalog shows it as non-standard,
described as `CUSTOMER_ID`. With the built-in dictionary in use, `CUSTOMER_ID` → Customer Identifier by name.

**The same column without REMARKS.** When `CLM_NO`'s REMARKS are removed, it has no logical name, and no signal fires,
although `clm_no` is a synonym of Claim Number. It has no term. Given a folder with a column headed `CLM_NO` and
another headed "Claim Number" holding the same values, context alone scores 0.80: a candidate, marked **?**.

So the "magic" is mostly one rule: **the DDL's description is the logical name, and the logical name is a term's
name.** The other signals add evidence or raise a question.

## 4. What then connects

- **Masking** ([governance.md](governance.md)). The sensitive columns come from four sources: the sensitive file, the
  IT meta's sensitive standards by physical and logical name, the names of terms given a sensitive standard (`from:
  "bridge"`), and columns marked in the page (`reindexSensitive`, `main.js`). `sensitiveOf`
  (`src/page/application/glossary/sensitive.js`) matches every column of the folder against them. Every value in a
  matched column is then masked wherever it is shown or exported. Masking is off until turned on, for the session.
- **Catalog** (Terms › 스키마 › 카탈로그): every table of every server, each column with its standard, term and
  masking, and the folder's sheets and queries that use the table.
- **개인정보 현황**: the folder's sensitive columns and how each was matched, columns whose values look sensitive but
  are not listed (suspects), sensitive-file entries their table does not have (stale), and what the SQL files' outputs
  expose through their lineage (`queryExposures`).
- **The semantic model** (`semanticModel`, `src/page/application/semantic/model.js`; [ossie.md](ossie.md)). Each table
  is a dataset and each column a field, labelled by REMARKS. A field whose standard has a term carries the term's names
  as synonyms, its definition and its role. KEYSEQ is used here. On each server, where exactly one table's primary key
  is a key standard alone, every other table holding that standard points to it: `CLM.CLAIMANT.CLM_NO` →
  `CLM.CLAIM.CLM_NO`. A join in the folder's SQL files between two tables of the schema confirms a relationship or adds
  one. Metrics are the terms' formulas and the SQL files' aggregates.
- **Formulas** run on the folder's tables by the terms' names ([terms.md](terms.md)).

## What it does not do

- **It does not learn.** A person's choice settles one column; it does not change how others are scored.
- **The name signal reads only the logical name.** A synonym equal to the physical name (`clm_no`) is no signal by
  itself. Without REMARKS, a column is matched only by learned words or by its values.
- **Learned words can mislead.** In Kestrelmoor, the one-part column `year` of `KMDW01 gold.broker_performance`,
  described "Fiscal Year", teaches `fiscalyear = YEAR`. With the enterprise dictionary, the standard `BIRTH_YEAR`
  then shares the part `YEAR` with Fiscal Year (words 0.30, meaning 0.47): 0.63, a wrong candidate marked **?**.
- **Context counts shared values, not their meaning.** Small codes overlap by chance. With the enterprise dictionary
  and the insurer drive, `CREDIT_QUALITY_STEP` (a `TINYINT`) gets Separations at 0.80 (context 100%), marked **?**.
  Context 0.8 and meaning 0.5 together make 0.9: sure without any name, when no other term is near.
- **Meaning alone reaches 0.5 at a cosine of 1.** `CREATED_AT` ("Created Timestamp") gets Timestamp at exactly 0.5,
  marked **?**. Meaning never makes a link sure alone.
- **Mentions in the overview are substrings.** Sales Order has the synonym `order`, so `ORDER BY` in a SQL file counts
  as a mention, and so do "border" and "reordered" in text. The pivot matches whole words, so it skips "border" but
  still counts `ORDER BY`. A two-letter synonym such as `so` is a needle too. The graph's side panel and the reader's
  용어 tab count differently: a name written as a phrase (`phrasePattern`, `src/page/domain/text/phrase.js`), so
  "border" and `ORDER BY` are not "Order".
- **A synonym is matched wherever it is written, whatever it means there.** So the built-in dictionary admits no
  synonym that names another of its concepts: "retention" is reinsurance's Net Retention, not Customer Retention
  Rate's, and `lic_balance.discount_rate` is the Valuation Discount Rate, not a price discount. A company's own
  dictionary can still have such a synonym.
- **A term proposes at most three standards.** A standard that is a term's fourth best is no candidate of it.
- **The begun rule fits Korean.** It allows two more letters, a 코드 or 번호: "Claim" does not begin "Claim Number".
- **Relationships stay on one server**, and need a home table whose primary key is the standard alone. A composite
  key makes no home.
