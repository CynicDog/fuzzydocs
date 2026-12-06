# Terms

The 용어 view reads the company's dictionary of terms and shows how each term is used in the folder opened.

## The dictionary

Each term sits under a 대분류, a 중분류 and a 소분류, and has a 유사어 (synonyms), 계산식 (formula), 한글명 (Korean
name) and 데이터타입 (data type), and optionally 설명 (definition). It is read from JSON in any of these shapes:

```json
{ "재무": { "실적": { "매출": { "매출": { "유사어": ["매출액", "Revenue"], "계산식": "단가 × 수량", "한글명": "매출 금액", "데이터타입": "NUMBER(18,2)" } } } } }
```

```json
[{ "대분류": "재무", "중분류": [{ "중분류": "실적", "소분류": [{ "소분류": "매출", "용어": [{ "용어": "매출", "유사어": "매출액, Revenue" }] }] }] }]
```

```json
[{ "대분류": "재무", "중분류": "실적", "소분류": "매출", "용어": "매출", "유사어": "매출액; Revenue", "데이터타입": "NUMBER(18,2)" }]
```

English keys are read too: `major`, `middle`, `minor`, `name`, `synonyms`, `formula`, `koreanName`, `dataType`,
`description`. Synonyms may be a list or a string split by commas, semicolons or slashes. The dictionary is kept in the
browser (local storage) and can be cleared; it is never sent anywhere. `fixtures/insurer/glossary.test.json` is an
example matching the test drive (`fixtures/insurer/testdrive`), used by the tests.

## The built-in dictionary

`docs/concepts/dictionary.md` has what building it taught about organizing a dictionary that scales.

A new dictionary can start from **the Enterprise Business Dictionary**, the one built-in dictionary: an English
business dictionary of 758 terms in 20 subject areas and 101 subjects, each in Korean too, for a company's corpus before it
has a dictionary of its own. It was three dictionaries (the enterprise standard, the non-life insurance dictionary, and the finance and
actuarial one, 재무·계리), made into one taxonomy in three parts:

- **Business** (244 terms): Party; Product and service; Sales and marketing; Agreements and orders; Logistics and
  inventory; Work and projects; Billing and payment; Human resources; Strategy and performance; Reference.
- **Finance and risk** (275 terms): Finance and accounting (the ledger and the statements, budget, tax and fixed assets,
  IFRS 9, fair value, IFRS 17); Treasury and investments; Risk and capital (risk management and measures, risk
  categories, credit risk, Solvency II, K-ICS, Basel III).
- **Insurance** (239 terms): Policy and cover; Underwriting; Claims; Distribution and conduct; Reinsurance; Catastrophe;
  Actuarial (reserving, ratemaking, credibility, life contingencies, financial mathematics).

The README tab draws the whole tree with each subject's count. Its insurance terms are the business terms the insurer
corpus's databases name in their remarks (`fixtures/insurer`), and Settings › Privacy › Built-in example loads those
databases' schema and personal data columns, so that a column, its standard, its business term and the documents that
use it connect from the start.

**The data.** Each subject area is a file of its own under `src/page/interface/terms/enterprise/` (`party.js`,
`claims.js`, `finance.js`...): the area's name, its subjects in order and their terms, one line each. The taxonomy is
defined there once; `src/page/interface/terms/enterprise.js` orders the areas into the three parts
(`ENTERPRISE_PARTS`), makes the dictionary and writes its README. A term is moved by moving its line; a subject is
renamed in one place.

**In Korean.** Each term's line ends with its Korean content: `{ about, note, sources, std }`, the Korean definition
(one noun phrase, by KS X ISO 704), the Korean note, the Korean sources by article, paragraph or entry, and the
공공데이터 공통표준 mapping (`{ term, abbr, domain, basis }`, `registered` or `composed`). The dictionary keeps them in
fields of their own roles (Korean definition, Korean note, Korean sources, 공통표준), which a term's page shows, the
Korean definition and note first when the page speaks Korean, and which the JSON export keeps. The Korean name is the
official one where a law, K-IFRS or the 공통표준용어 has one; the earlier or practice name is a synonym. The README tab
lists the Korean sources and the decisions, and has a section in Korean.

**One concept, one term, one name.** No two terms are the same concept, and no name, Korean name or synonym belongs to
two terms. A synonym that names another term's concept is not admitted: *retention* is reinsurance's Net Retention, not
Customer Retention Rate's; *severity* is Claim Severity, not a risk's Impact; *discount rate* is the Valuation Discount
Rate of IFRS 17 (the registry's `lic_balance.discount_rate`), while a price reduction is Price Discount Rate; *line of
business* and *lob* are the class of insurance (Line of Business Code), not a Business Unit; *share* is a Reinsurer
Share. Words that name different concepts in different parts of the business and none in particular (*estimate*,
*outstanding*, *turnover*, *model*, *to date*, *tier 1*, *cat*) are no term's synonym.

It is not taken from one published vocabulary. The open ones that cover a company's everyday concepts either forbid
redistribution or derivative work (the UN/CEFACT vocabulary's terms of use, the IFRS Taxonomy, APQC's framework), allow
only verbatim copies (the US GAAP Taxonomy, the W3C ORG document licence), or make what is copied share-alike
(schema.org, CC BY-SA 3.0). So its definitions are written for this page, under its licence, and each term names the
standards, laws and texts it agrees with: by paragraph, article or chapter for IFRS Standards as endorsed in Regulation
(EU) 2023/1803, Directive 2009/138/EC as amended by Directive (EU) 2025/2, Delegated Regulations (EU) 2015/35 and
2026/269, 보험업감독규정, the Basel Framework, and Friedland, Werner and Modlin, Mack and Bühlmann.

- **Subject areas.** Two levels, subject area › subject. The business areas follow the enterprise models that agree on
  a core: Silverston's universal data models (parties, products, orders, shipments, work efforts, invoicing, accounting
  and budgeting, human resources) [1], the Enterprise Ontology's activity, organisation, strategy, marketing and time
  [2], REA's resources, events and agents [3], and TOVE [4]. Areas that are one domain are one area: Finance and
  accounting holds the ledger with IFRS 9 and IFRS 17; Risk and capital every capital regime; Actuarial the reserves,
  development and methods together. Every subject has three terms or more.
- **Definitions.** By ISO/IEC 11179-4 [5]: stated in the singular, as a descriptive phrase saying what the concept is,
  precise, concise, able to stand alone, without rationale, use or procedure, and not circular. By ISO 704:2000 [6], each
  is an intensional definition: it starts from the broader concept and adds what sets this one apart ("Invoice: a
  commercial document that states...") (6.2.1). It holds no examples, open-ended lists or hidden definitions (6.3.3,
  6.4.2), and it is negative only where an absence is essential (6.4.3). The tests hold every definition to one sentence
  that does not use its own term and has no "such as", "etc.", parentheses or trailing contrast.
- **Notes.** What ISO 704 keeps out of a definition goes in the Note field (6.5): typical members, common scales, values
  in force, the convention other sources use where it differs, and the broader or neighbouring term a concept is told
  apart from.
- **Fields.** Definition, note, synonyms, formula, Korean name and reference: the attributes DAMA-DMBOK [7], SBVR [8] and
  SKOS [9] give a glossary entry (preferred name, definition, synonyms, source), with the formula the page runs for a
  metric. No data type and no personal-data flag: those are the IT meta's (스키마), as for any dictionary.
- **Names.** A data element's name ends in its CCTS / ISO/IEC 11179 representation term [10] where one fits: Customer
  Identifier, Order Date, Unit Price, Currency Code, Claim Number, Line of Business Code.
- **Synonyms.** Other names, and the abbreviations columns are written with: `cust_id`, `qty`, `po_no`, `clm_no`, `ibnr`.
  Matching names by such tables, and by splitting and expanding abbreviations, is the basic technique of schema
  matching [11, 12].
- **Korean names.** One style: a compound noun is joined, as Korean data standards and the IT meta's logical names write
  a term (고객번호, 계약상태코드); a phrase with a particle or a verb form keeps its spaces as K-IFRS writes it (신용이
  손상된 금융자산); a space beside Latin letters or digits stays (K-ICS 비율).
- **Formulas.** 90 metrics are formulas over the dictionary's own terms, as published by the CFA Institute and OpenStax
  (margins, turnover, DSO, DPO, current ratio), SHRM and the BLS (employee turnover), PMI (earned value), Farris et al.
  (churn, market share), and for the insurance and finance terms the loss, expense and combined ratios, rate on line,
  the solvency, CET1 and liquidity ratios and the loss ratio method's indicated rate change. Where sources differ, the
  definition or the note says which convention is used.
- **References.** Names only (ISO 4217, ISO 3166-1, ISO 8601, ISO 17442, ISO 13616, ISO 9362, GS1, ICC Incoterms 2020,
  UN/CEFACT Recommendation 20, UN/LOCODE, schema.org, Microsoft CDM, W3C ORG, IFRS and IAS paragraphs, EU and Korean
  regulations by article); no text is copied from them.

Once added, it is a dictionary like any other: renamed, reshaped, its terms changed or deleted. Its **README** tab
says all of this on the page: a dictionary keeps a README in Markdown (`readme` in its JSON), drawn by
`src/page/interface/terms/markdown.js` and edited in place. The built-in one's is written by `enterpriseReadme()`, its
counts taken from its terms; a copy added before dictionaries kept a README shows it too, until one is written. A
dictionary added from one of the earlier built-in dictionaries (the insurance or the finance and actuarial one) is kept
in the browser as it was, with its own terms and README: only the offer of + 사전 추가 changed.

1. L. Silverston, *The Data Model Resource Book, Vol. 1*, rev. ed. Wiley, 2001.
2. M. Uschold, M. King, S. Moralee, Y. Zorgios, "The Enterprise Ontology," *Knowledge Engineering Review* 13(1), 1998.
3. W. E. McCarthy, "The REA Accounting Model," *The Accounting Review* 57(3), 1982; ISO/IEC 15944-4.
4. M. S. Fox, M. Grüninger, "Enterprise Modeling," *AI Magazine* 19(3), 1998.
5. ISO/IEC 11179-4, *Formulation of data definitions*.
6. ISO 704:2000, *Terminology work: principles and methods*, 2nd ed. (the edition checked; 2009 and 2022 not read).
7. DAMA International, *DAMA-DMBOK*, 2nd ed., 2017.
8. OMG, *Semantics of Business Vocabulary and Business Rules (SBVR)* 1.5, 2019.
9. W3C, *SKOS Simple Knowledge Organization System Reference*, 2009.
10. UN/CEFACT, *Core Components Technical Specification*; ISO/IEC 11179-5.
11. E. Rahm, P. A. Bernstein, "A survey of approaches to automatic schema matching," *VLDB Journal* 10(4), 2001.
12. S. Sorrentino, S. Bergamaschi, M. Gawinecki, L. Po, "Schema label normalization for improving schema matching,"
    *Data & Knowledge Engineering* 69(12), 2010.

## How use is measured

- **Columns.** Every column of every table the page found (sheets, CSV and TSV, tables in Word, PowerPoint and Markdown)
  is indexed once by its name, compared as data writes it: case, spaces, underscores, hyphens, dots and brackets aside.
  A term's columns are those named by its name, its 한글명 or any synonym.
- **Type agreement.** The declared type maps to a kind of value: `NUMBER`, `DECIMAL`, `INT`, 금액, 수량 → numbers;
  `DATE`, `TIMESTAMP`, 일자 → dates; `VARCHAR`, `CHAR`, 문자, 코드 → text; `BOOLEAN`, Y/N, 여부 → true/false. A
  column whose values are of another kind (as the table detector typed them) is flagged.
- **Mentions.** The documents whose text holds any of the term's names (two characters or more), and how often.
- **Spread.** The documents using the term, in a column or in text, by top folder and by kind of file; and each of the
  term's names, by how many columns and documents use it.
- **Near names.** Columns whose name is a few edits from one of the term's names, apart from those named exactly:
  Levenshtein distance, a swap of two neighbouring letters counted as one edit (optimal string alignment), compared as
  above and with Hangul split into its letters (jamo, by Unicode NFD), so 매출액 and 매츨액 are one edit apart, not a
  whole syllable. A name of three letters or fewer must match exactly; up to six letters may be one edit off, up to
  eleven two, longer three.
- **Gaps.** Column names used in the data that no term names, each pointed at the term it is nearest when one is near
  (perhaps a synonym the dictionary lacks); and terms no column names.

Code: `domain/glossary` (reading, names, types), `application/glossary` (use), `interface/terms` (the view).

## Ossie export

**Export as Ossie** saves the folder's tables and the dictionary as an [Apache Ossie](https://ossie.apache.org/)
(formerly Open Semantic Interchange, OSI) semantic model, after its core-spec 0.1.1: a vendor-neutral YAML a semantic
layer, a BI tool or an AI agent can read.

- `datasets`: each table found whose columns the dictionary names (every table, with no dictionary); `source` is the
  file and where in it (`재무/보고서/분기 매출 시트.xlsx#Sheet1!A3:C6`).
- `fields`: every column, its expression the quoted column name (ANSI SQL), its label the name as written; a date
  column a time dimension. A column named by a term has the term's names and synonyms as `ai_context.synonyms`, its
  place, declared type and definition as `ai_context.instructions`, and a `COMMON` custom extension with the declared
  type, the kind of values seen and whether they agree.
- `metrics`: each term with a formula, the formula as the dictionary writes it, marked as not checked SQL.

Code: `application/glossary/ossie.js`.

## Relationships proposed from the dictionary

Two columns of different tables that the dictionary names by the same term (a name or a synonym) may join the tables.
Whether they do is in their values (`src/page/application/glossary/relationships.js`):

- One side must be a **key**: every row filled, each value once. That is the table the other points to.
- The other side's distinct values are looked up in the key, case and spaces aside, and a whole number written as a
  decimal read as the whole number. The share found is the evidence. Under half is not proposed, and neither is a pair
  that shares no value.
- A term the dictionary types as a number or a date (an amount, a deadline) is not a key, unless one of its names says
  it identifies something (번호, 코드, ID, code, key).
- A pair where both sides are keys (1:1) is marked so and listed after the pairs where many rows point to one: it is
  often one table copied.

The candidates are listed on the Ossie page with their evidence. A person accepts or rejects each one; the decisions
are kept with the dictionary in use, and only accepted relationships are written to Ossie's `relationships`, from the
pointing column to the key, with the evidence in `ai_context`. Joins the folder's SQL files make are written as well
(see `sql.md`).

## Formulas the page runs

A term's 계산식 is read as a small expression (`src/page/domain/formula/`), not as SQL:

- numbers, `'text'`, and column names: a name of letters, digits and `_`, or any name in brackets (`[예산(백만원)]`);
- `+ - * /` (also `×` and `÷`), `%`, comparisons (`= <> != < <= > >=`), `AND`, `OR`, `NOT` (below comparisons, as in
  SQL), and parentheses;
- `SUM`, `AVG`, `COUNT`, `MIN`, `MAX`, and `Σ x` for `SUM(x)`; `IF(condition, then, else)`.

A formula with an aggregate gives one value for a table; one without gives a value for each row. A cell is read as a
number with thousands separators, spaces and currency signs aside. A blank cell, or `-`, makes that row's value blank,
and so does a division by zero.

Each name in the formula stands for a column. A name the dictionary knows stands for every name of its term (집행 for
집행, 집행액, 집행 금액); any other name stands for itself (`src/page/application/glossary/formulas.js`). The formula runs
on every table of the folder that has a column for each of its names. The term's page shows each table's result:

- a formula written in words (`부서별 배정액 합계`) is said to be so, with the place where the reading stopped marked;
- where no table has every column, the nearest table is named, with the names it lacks;
- an error names its cause and place: a column holding text (`부서 holds text in row 1: '영업부'`), an unknown
  function, a column outside an aggregate.

In the Ossie export, a metric whose formula ran is marked `checked` in a COMMON extension, with the files it ran on.

## Personal data and where each fact came from

**Masking.** A term the dictionary marks as personal data (the 개인정보 field, a true/false; in JSON `"개인정보": true`,
or `민감정보`, `sensitive`, `pii`) makes every column whose header is one of its names a sensitive column, and every
value in such a column a sensitive value (`src/page/application/glossary/sensitive.js`). A sensitive value is masked
wherever it is shown or exported, not only in its column, because it is masked by what it is
(`src/page/domain/privacy/`):

- a value keeps its first character and its length, every other letter or digit a dot (김민수 → 김••), so what a
  search marks in a snippet stays in place;
- the reader masks a sensitive column's cells whole, and every occurrence of a sensitive value in running text;
- search and Ask snippets, the term page's sample values and the passages export are masked the same way;
- a keyword that is a sensitive value is left out of keyword lists, rather than shown as dots;
- a value of one character is masked in its own column only: in running text it would mask every such letter.

Masking is on whenever the dictionary in use marks a term; Settings › Personal data turns it off for the session, and
it is on again when the page is opened next. The Ossie export holds no values.

**Provenance.** Each fact says where it came from:
- passages carry the file, the place and line, and the document's date and author, in the reader, search, Ask and
  the passages export;
- term usage shows each column's file with its date and author;
- each Ossie dataset carries a COMMON extension with its file, place, date changed and author.
