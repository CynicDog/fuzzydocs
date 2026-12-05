# Ossie: what it is for, and how to get the most from it

## The problem it answers

What a company's data *means* is written down nowhere in one place. It is spread over three things that do not know
about each other:

- **the files**: sheets, slides, Word tables, CSV exports and SQL scripts, each with its own column names
  (`매출`, `매출액`, `Revenue`, `sales_amt`);
- **the dictionary of terms**: what 매출 is, its synonyms, its data type, how it is calculated, whether it is
  personal data;
- **people's heads**: which sheet holds the real figures, which tables join on 고객번호, which column is a copy.

Every consumer of the data rebuilds that mapping for itself. A dashboard author does it once, an analyst writing SQL
again, and an AI asked "what was Q3 revenue by region?" guesses it every time. Different consumers end up with
different answers to the same question. This is the gap a **semantic layer** fills: one description of the data in
business terms (datasets, fields, metrics, relationships), which every tool and every AI reads instead of guessing.

**Ossie** (Apache Ossie, formerly Open Semantic Interchange, core spec 0.1.1) is a vendor-neutral YAML format for such
a description. fuzzydocs writes the folder you opened, named by your dictionary, as an Ossie model: Terms › Ossie ›
*Export as Ossie* gives `<folder>.ossie.yaml`.

## What fuzzydocs puts in it, and where each part comes from

| Part of the model | What it says | Where fuzzydocs gets it |
|---|---|---|
| `datasets` | one per table found | the tables found in sheets, CSVs, Word and PowerPoint tables (`docs/concepts/tables.md`); the tables SQL files read and write (`sql.md`) |
| `source`, `provenance` | which file and where in it (sheet and range), when it changed, who changed it | the file's path and metadata |
| `fields` | each column, its name as written, a time dimension for dates | the table's header row and the kinds of value under it |
| a field's `ai_context.synonyms`, `description`, `instructions` | the term the column is, all its names, its place in the dictionary, its declared type and definition | the dictionary: a header matched to a term by its name or a synonym |
| a field's COMMON extension | the term, the declared type, the kind of values seen, whether they agree | the dictionary against the column's values |
| `metrics` | named calculations | the dictionary's 계산식 (marked `checked` where the page ran it on a table, `docs/concepts/terms.md`), and the aggregates the folder's SQL computes (`SUM("amount")`) |
| `relationships` | how datasets join, on which columns | joins written in the folder's SQL files; relationships proposed from the dictionary that a person wrote on the Ossie page |
| `ai_context` (model) | how the model was made | fuzzydocs |

An excerpt, for the sample folder:

```yaml
semantic_model:
  - name: sample
    datasets:
      - name: customers
        source: 고객/customers.csv
        fields:
          - name: 고객번호
            expression: { dialects: [{ dialect: ANSI_SQL, expression: '"고객번호"' }] }
            label: 고객번호
            description: 고객 식별번호
            ai_context:
              instructions: "Term 고객번호 (고객 > 고객 정보 > 기본); declared VARCHAR(10)"
              synonyms: [고객번호, 고객 식별번호, 고객 ID, Customer ID, ID]
    metrics:
      - name: 집행률
        expression: { dialects: [{ dialect: ANSI_SQL, expression: "집행 ÷ 예산 × 100" }] }
```

## What it is worth

1. **An AI that answers in the company's terms.** Give the YAML to an AI with the question (attach it to Copilot or
   ChatGPT, put it beside the passages export in a folder Microsoft 365 Copilot indexes, or load it into an agent's
   context). The AI then knows that 매출, 매출액 and Revenue are one thing, and which file and column hold it. It knows
   집행률 is 집행 ÷ 예산 × 100, and that orders join customers on 고객번호. It stops inventing column names and
   formulas. This is the most immediate use, and it needs no other tool.
2. **One definition of each metric.** A metric written once in the model is the same in every dashboard and every
   answer. Tools that read Ossie or OSI models can import it instead of each defining "revenue" their own way.
3. **An inventory of the data that lives in files.** Each dataset says where it is, when it changed and who changed
   it, which term each column is, and whether its values agree with the declared type. That is a catalog of the
   spreadsheet estate, which usually has none, and a list of what to fix: columns no term names, types that
   disagree, formulas written in words.
4. **A specification for moving the data into a database.** Datasets, fields, types, keys and relationships are
   what a data team needs in order to build tables from the files. The model is a first draft of that schema, with
   the business meaning attached.

## What it takes to get the most from it

The model is only as good as the dictionary and the folder behind it. In order of effect:

1. **Name every column with a term.** A field without a term has no synonyms, no description and no type, so to an
   AI it is just a header. On a dictionary's page, *Column names no term names* lists the headers to add as terms or
   as synonyms of existing ones. The card *fields named by a term* on the Ossie page measures progress.
2. **Write formulas as expressions, not sentences.** `집행 ÷ 예산 × 100` runs and is marked `checked`;
   `부서별 배정액 합계` is prose and stays an unchecked note. Use the dictionary's names (`SUM(집행)`, `단가 × 수량`);
   the term's page shows where the formula ran, or why not.
3. **Declare data types, and fix the disagreements.** A term declared `NUMBER` over a column holding `"high"` is
   flagged; either the column or the term is wrong.
4. **Write the relationships that are real.** The Ossie page proposes joins where one table's column is a key that
   holds another's values, drawn as a card for each term: the key tables on the left, the tables pointing to them on
   the right, a line each with the share of values found. Write a term's relationships at once, and click a line to
   leave it out (or Enter on it from the keyboard). The page sets two kinds aside: a table saved twice (the same
   columns and rows, 1:1), and a link between two tables that already join the same key (A → K and B → K make
   A → B nothing new). Keys joined 1:1 to each other count as one. Only written relationships are exported.
5. **Put the SQL in the folder.** The queries people actually run say how tables join and what is summed. fuzzydocs
   reads them (metchurial-js) and adds their joins as relationships and their aggregates as metrics.
6. **Mark personal data.** A term marked 개인정보 masks its values in everything the page shows and exports, so the
   model and the passages can be handed to an AI safely.
7. **Keep the tables tidy.** One header row, one table per block, totals at the bottom. The table finder handles
   untidy sheets, but every guess it does not have to make is one it cannot get wrong.
8. **Export again when the folder changes, and keep the YAML where others find it**: in version control, or in the
   shared folder an AI or BI tool reads.

## What it does not do yet

- **Sources are files, not warehouse tables.** A dataset's `source` is a file path and its field expressions are
  quoted column names, so a BI tool can run them only once the data is loaded into a database under the same names.
- **Dictionary formulas are written as the dictionary writes them** (`×`, `÷`, term names), under the `ANSI_SQL`
  dialect label. They are marked checked where they ran, but they are not translated into SQL.
- **Only the ANSI SQL dialect** is written; dialect-specific expressions are not.
- **The format is young** (core spec 0.1.1). Check which of your tools read it, and which version, before relying on
  an import.
