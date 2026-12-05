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
browser (local storage) and can be cleared; it is never sent anywhere. `fixtures/glossary.sample.json` is an example
matching the sample folder.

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
