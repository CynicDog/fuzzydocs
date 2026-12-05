# SQL files: queries read as documents

A `.sql` file is read twice.

## First, by the page's own code

`src/page/domain/sql/script.js` reads the script before any parser:

- **Statements** are cut at semicolons outside quotes (`'…'`, `"…"`, `` `…` ``, `[…]`), comments (`-- …`, `/* … */`)
  and dollar-quoted bodies (`$$ … $$`, `$tag$ … $tag$`), and at T-SQL's `GO` on a line of its own. A statement starts
  at its first character that is neither space nor comment.
- **Comments** are text: what a person wrote about the query, searched as any document's words. The reader shows them
  as paragraphs between the statements, in the order they come.
- **The dialect** is guessed from marks only one dialect has: `GO`, `TOP n` and `[names]` for T-SQL; `WITH UR` and
  `FETCH FIRST n ROWS ONLY` for Db2; backticks and `LATERAL VIEW` for Spark; `::casts`, `ILIKE` and `$$` bodies for
  PostgreSQL. The guess says which marks it went by, and is empty when nothing marks the script.

## Then, exactly, by metchurial-js

metchurial-js (`vendor/metchurial-js/`, the owner's own SQL front-ends with the ANTLR 4 runtime) is inlined in the page
as text, `<script type="text/plain">`. It does not run when the page opens. The first time a folder has a SQL file, the
page starts it in a worker of its own (`src/page/infrastructure/sql/`). Opening the page takes about 115 ms with the
bundle and 35 ms without it.

The script is read in the guessed dialect; when that leaves errors, Spark, Db2 and PostgreSQL are tried in turn, and the
one with fewest errors is kept. T-SQL, whose grammar is the slowest (about 1.7 s for a first script), is tried only when
it is guessed.

`src/page/domain/sql/summary.js` turns metchurial-js's references and neutral model into what the page uses:

- the tables the script **reads** (every table in a `FROM`, not a CTE) and **writes** (`INSERT`, `UPDATE`, `DELETE`,
  `MERGE`, `CREATE … AS`); a table can be both;
- its **CTEs**;
- the **columns** it names, each resolved through the aliases, CTEs and subqueries in scope to its table. An
  unqualified column among several tables is kept as `?.name`: the page has no catalog to say which table holds it;
- its **joins**, each with the columns on either side of each equality in its condition;
- its **aggregates** (`SUM`, `AVG`, `COUNT`, `MIN`, `MAX`), the column each is over and the name it is given;
- the **lineage** of each output column of each statement: the source columns it comes from. An `INSERT`'s listed
  columns name its output.

`WITH … INSERT INTO t …` is a form the neutral model does not hold; the same statement written
`INSERT INTO t … WITH … SELECT` is, so the summary reads it so.

The summary is one function with nothing outside it: the page sends its source text to the worker beside the bundle,
so only the small summary crosses back, and the unit tests call it with the real bundle loaded.

## What the reading is used for

- **Search:** a script is found by the names of its tables, columns and aggregates, as well as by its text.
- **The dictionary:** each table a script uses becomes a table of the columns it names, so the dictionary's usage, the
  pivot and term entry count a query's columns as they count a sheet's.
- **Links:** a script is linked to a document holding a table it uses (by the table's name, title or file name, or by
  sharing two of the columns the script names in it), and to other scripts using the same table. Each link says which
  table it is by.
- **Ossie:** the tables scripts use become datasets by their own names, their aggregates metrics, and their joins
  relationships, with the columns on each side.
- **The reader:** its fourth tab is **SQL**: the dialect and the marks it was guessed by, what is read and written, the
  joins, the aggregates, and where each column comes from.

A script larger than 2 MB, or one that takes longer than 30 s, stays a document of text.
