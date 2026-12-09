# Reading documents

This document covers how a folder becomes documents: listing it, the workers that read each file, and how each kind
is read: Office files, the tables found in sheets, PDF, images by OCR and its corrections, text and CSV, AI chat
transcripts, and SQL files. What the page then does with the text is in [Search and
relevance](03-search-and-relevance.md); what it keeps of the reads is in [Keeping](10-keeping.md).

Previous: [Overview](01-overview.md). Next: [Search and relevance](03-search-and-relevance.md).

## Listing the folder

The folder comes from the folder picker, a folder input or a drop (`src/page/infrastructure/files/files.js`):

- Subfolders whose names start with `.` or `$` (system folders such as `$RECYCLE.BIN`), and `node_modules`, are not
  walked.
- Only files of a kind the page reads are kept (`kindOf`, `src/page/domain/document/kinds.js`), up to `FILES_MAX`,
  20,000. Past that the folder is said to be cut.

A folder can be dropped anywhere on the page, and Home shows a place to drop one until a folder is open. Dragging a
folder from Explorer works where an organisation's browser settings turn the folder window off. When the folder picker
is refused, *Open a folder* tries the folder input once and uses it from then on. When a window "closes" within 400 ms,
sooner than a person could close it, the page says to drag the folder in instead (`openFolder`,
`src/page/bootstrap/main.js`).

**Write a doc** (문서 쓰기), in the bar and on Home, takes a document pasted or typed in, for a place where no file
can be opened at all (`src/page/interface/write/write.js`). Its name is the one given, or else its first line, as
`.md` unless it is `.md` or `.txt`. *Add to the page* reads it beside the folders open, as a file of a folder of its
own, `written` (`writeDoc`, `src/page/bootstrap/main.js`). The folder keeps the documents written before, including
those kept from an earlier visit, and a name written again replaces that document. *Add and save as a file* also
saves it to the disk (`saveText`): where the browser lets the page ask where to save it (File System Access), there;
otherwise, or when that is refused, as a download.

## The workers

`readRoots` (`src/page/bootstrap/main.js`) caches each file's read by folder, path, size and modified time, so only
new or changed files are read. The files go to a pool of workers, one fewer than the machine's cores, at least one and
at most eight; each file goes to the worker with the fewest waiting (`src/page/infrastructure/workers/pool.js`). A
file over 300 MB (`FILE_MAX` in `src/page/infrastructure/workers/read-one.js`) is listed as too large.

In the worker, `extractFile` (`src/page/infrastructure/extract/extract.js`) reads the file by its kind. The text
indexed is cut at `TEXT_MAX`, 2,000,000 characters. The progress card shows the phase (listing, reading, relating),
a bar, the time taken and the counts by kind of file; it takes no clicks (only its own box takes the pointer) and closes
when the work is done.

## Each kind of file

| kind | read by | gives |
|---|---|---|
| Word, Excel, PowerPoint (`.docx .xlsx .pptx` and their macro and template forms) | `src/page/infrastructure/ooxml` | text, headings, slides and notes, properties, links, and tables |
| PDF | `src/page/infrastructure/pdf` | the text, page by page ([PDF](#pdf)) |
| Images (`.png .jpg .jpeg .webp .gif .bmp`) | `src/page/infrastructure/ocr` | the text the page's own OCR finds ([OCR](#ocr-text-in-images)) |
| Text and Markdown, CSV and TSV | `src/page/infrastructure/plain` | blocks; CSV and TSV as tables |
| AI chat transcripts | `src/page/infrastructure/chat` | the conversation, a section for each |
| SQL | `src/page/domain/sql/script.js`, then metchurial-js | statements, comments, the tables read and written ([SQL files](#sql-files)) |

**Office files** are told apart by their first bytes, not their extension. A zip (`PK\3\4`) is an Office Open XML
package. An OLE compound file is an old binary Office file, or an Office file under a password, which Office stores in
an OLE container. Anything else under an Office extension is a container written by a document security program
(DRM). Each refusal is named, so the person can tell what to do. Old `.doc .xls .ppt` are listed with the reason they
are not read.

**Text** is decoded by its byte order mark when it has one (UTF-8, UTF-16 LE or BE); else as UTF-8 when the bytes are
valid UTF-8; else as EUC-KR, which the WHATWG Encoding standard reads as code page 949, the encoding Korean Windows
saves text and CSV in. A file with NUL bytes in its first 8 KB and no UTF-16 mark is not text.

**AI chat transcripts:** Claude Code sessions (`.jsonl` under `~/.claude/projects/`), Codex CLI rollouts, and the
`conversations.json` exports of ChatGPT and Claude.ai. A file of one conversation is a document of it; an export of
many is a document with a section for each. Thinking and tool results are left out.

## Tables

### Tables found in a sheet

A sheet often holds several tables put here and there: a title over one, a note under another, two side by side, two
stacked, a total row at the bottom. `src/page/domain/tables/detect.js` finds them by rules, with no model. The rules
follow:

- Excel's `CurrentRegion`: a table is a block bounded by blank rows and blank columns.
- Chen and Cafarella, "Integrating Spreadsheet Data via Accurate and Low-Effort Extraction" (KDD 2014), and their
  frame finder: each row is a title, a header, data or a footnote, by features such as bold, a single filled cell,
  the share of numbers in it, a merged cell.
- Dong et al., "TableSense: Spreadsheet Table Detection with Convolutional Neural Networks" (AAAI 2019), for the hard
  cases a rule must not break: blank rows inside a table, total rows, sparse tables.
- Tian et al., "SpreadsheetLLM" (EMNLP 2024): structural anchors (rows that differ from their neighbours) and the
  filters a candidate table must pass.
- Koci et al., TIRS (CAiSE 2017): what is left over is attached to the nearest table.

The steps:

1. **Excel's own tables** ("Format as Table", `<tableParts>` → `xl/tables/tableN.xml` in the package) are taken as
   Excel defines them: their range, header rows, totals rows and column names. Their cells belong to no other table.
2. **Occupied cells:** a cell with a value, and every cell of a merged range.
3. **Islands:** each row's runs of occupied cells are joined with the runs that overlap them in the next row
   (run-length union-find). A blank row or a blank column separates two islands.
4. **A blank row inside a table:** two islands one blank row apart are one table when their columns overlap by 80% or
   more, their column types agree, and the lower one does not begin with a header.
5. **Two tables stacked with no gap:** an island is split where a header-like row (distinct text, often bold)
   follows rows with numbers and stands over data.
6. **Edge rows:**
   - a title: one cell of text above, or a lone cell one or two rows above a table;
   - a header:
     - distinct text over columns of consistent type (60% of a column's values of one kind), or bold over plain;
     - in a table of text only, a full row whose names do not come back in their columns;
     - under merged cells, a two-row header reads "group / name";
   - footnotes: a single text cell below, or one beginning ※, *, 주, Note, Source, 출처, 비고, 단위;
   - a total row: a last row whose first cell reads 합계, 소계, 총계, 계, Total or Sum, or whose numbers are all SUM
     formulas.
7. **Not a table:** smaller than 2 by 2, filled under 30%, or with neither a header nor a column of consistent type.
   Its text is a note, attached to the table just above or below it, or to the sheet.
8. **Columns:** each typed by its majority kind (number, date, text, true/false); names made unique, an empty one
   `column_N`.

Rules like these scored about 65% F1 on SpreadsheetLLM's benchmark of hard sheets; TableSense's model scored about
89%. They are good on the sheets offices write by hand, and they say what they found (its range), so a wrong guess is
seen.

### Other tables

Word, PowerPoint and Markdown tables, and CSV and TSV files, are tables as written: the first row is the header, and
the columns' types are read from their text. A SQL file's tables are the tables it uses, each of the columns it names
([SQL files](#what-the-reading-is-used-for)).

Every table found is where the dictionary finds its columns ([Business terms](05-business-terms.md#where-a-term-is-found))
and where a formula runs.

## PDF

PDF files are read for their text by the page's own code, with no library (`src/page/infrastructure/pdf`), after ISO
32000-1:

- **Objects.** Every `n g obj` in the file is parsed, in order, a later one of a number standing (so an incrementally
  updated file reads as its last version), with the objects packed in object streams (PDF 1.5). The trailer, or a
  cross-reference stream, gives the catalog and the document information. An encrypted file is refused by name.
- **Streams.** FlateDecode by the browser's own `DecompressionStream` (with the PNG and TIFF predictors; a stream cut
  short gives what it can), ASCIIHexDecode and ASCII85Decode. Image filters are not text and are passed over.
- **Fonts.** A font's codes become text by its ToUnicode map (bfchar and bfrange, codes of one to four bytes), which is
  how Korean PDFs written by Word, HWP or a printer driver carry their text. A simple font without one uses its
  encoding (WinAnsi, or a base with Differences naming glyphs, read by the Adobe Glyph List's common names and
  `uniXXXX`). A composite font without a map cannot be read as text, and the document says so.
- **Text.** The text operators (`Tj`, `TJ`, `'`, `"`) are followed with the text matrix, the leading and the pen's
  position across, from the fonts' glyph widths (`/Widths`, `/W`): a line breaks where the text moves down, a space
  stands where the next run begins past where the last ended; form XObjects are followed. Lines become paragraphs
  where the gap between them is wider than the page's usual (its lower quartile of gaps).
- **Pages.** Each page is a section of the document. A file whose pages hold no text (a scan) says so: text in images
  needs OCR.

Measured on the papers at hand (macOS, Node): a 482-page textbook (5.9 MB) in 0.9 s, 1.2 million characters; fifteen
conference and journal papers in 10 to 1,200 ms each, every one read with its title, authors and paragraphs.

## OCR: text in images

Text in images is read by the page's own code, with no model and no library: the classical method, template matching
against glyphs drawn from the computer's own fonts (`src/page/infrastructure/ocr`).

1. **Decoding.** A PNG by the page's own decoder (`src/page/infrastructure/ocr/png.js`: chunks, IDAT inflated by the
   browser's `DecompressionStream`, the five row filters, every colour type at 8 and 16 bits, alpha over white; not
   interlaced), alike in every browser; other kinds by the browser (`createImageBitmap`). WebKit cannot decode those
   from a page opened as a file, and says so.
2. **Ink.** Grey made black and white by Otsu's threshold; light text on dark turned over. An image whose text lines
   are under 36 pixels high is enlarged (up to three times) first.
3. **Lines** by the horizontal profile; **atoms** by blank columns, a wide atom also cut at its thinnest columns
   (kerned letters touching).
4. **Glyphs.** The 2,350 Hangul syllables of KS X 1001 (the EUC-KR table, decoded by the browser), printable ASCII and
   common signs, drawn in the computer's sans serif and serif fonts, each described by where its ink sits in the line
   and by its density in 4×4 and 10×10 grids.
5. **Reading.** A line's words (gaps wider than its usual letter gap) are each read twice, by Latin glyphs and by
   Hangul ones, the cheaper kept; in each, atoms are joined into characters by dynamic programming over where
   characters begin, each compared coarsely to keep 24 and finely to pick one.

Measured (Playwright, sentences drawn at 18 and 28 pixels, sans and serif, Korean and English): 78% of characters
right in Chromium, 75% in WebKit; Korean sans at 28 px 86–91%, English sans 76–82%, English serif 63–68%. Five images
in under a second. Good enough to find a screenshot by its words; not a transcript. Photographs, skewed scans,
handwriting and fonts unlike the computer's read poorly. A modern OCR would need a trained model, which the page does
not carry.

### Misreads corrected toward known words

A misread word misses search, keywords and term usage. The page corrects it toward words known to be right
(`src/page/domain/ocr/correct.js`, `correctOcr` in `src/page/application/indexing/ocrfix.js`): first the dictionary's
terms and synonyms, then the words of the folder's documents not read by OCR, with how often they occur. It is done on
the page, once every file is read, because a correction needs the whole folder's words. The worker's reading is kept
as read (`doc.ocr.original`), and the correction is done again from it when the dictionary or the setting changes.

- **The distance** is the optimal string alignment distance (Damerau), where OCR's usual swaps cost less than an
  edit: l, 1, | and I; O and 0; S and 5; e and c; a pair read as one letter (rn as m, cl as d, li as h); and in
  Hangul, by jamo, the letters drawn alike (ㅡ/ㅜ, ㅏ/ㅓ, ㅇ/ㅁ, ㄴ/ㄷ, ㅐ/ㅒ, ㅒ/ㅖ, …).
- **The reach** grows with the word's length: none for three letters or fewer, one edit for four or five, one and a
  half to nine, two beyond. Settings › Correct misreads scales it: off, cautious (half), usual, bold (one and a half).
- **Ties** at the same distance and of like frequency are left as read. A word the index cuts in two (3분기 is 3 and
  분기) is left as read. A Korean word whose particle was misread too (보고서룰) has its stem corrected and its last
  syllable put as the particle nearest it (보고서를).
- **Kept with its origin.** The reader underlines each correction, what was read in its title (`delivery ← dehvery`).
  The index holds both forms, so the misread word still finds the image. Term usage marks a mention that a correction
  made (`OCR`). The passages export carries each correction (`"ocr": [{ "read": "dehvery", "as": "delivery" }]`).
  The semantic model holds no text, so it has nothing to carry.

**Measured** (`node tests/eval/ocr.mjs`, and `--webkit`): 20 sentences in Korean and English, each drawn at 18 and 28
pixels in sans serif and serif (80 images); word accuracy is the share of the sentences' words read right. *Folder*
adds a text file holding the same words in other sentences.

| known words | reach | Chromium | WebKit | corrections that harmed a right word |
|---|---|---|---|---|
| (as read) | off | 0.392 | 0.371 | 0 |
| dictionary alone | usual | 0.405 | 0.385 | 0 |
| dictionary and folder | cautious | 0.451 | 0.409 | 0 |
| dictionary and folder | usual | 0.456 | 0.417 | 0 |
| dictionary and folder | bold | 0.481 | 0.443 | 0 |

The gains are modest because most misread words are more than two letters off (`C@omer` for customer), or are symbols
where letters were; those are left as read rather than guessed at.

## SQL files

A `.sql` file is read twice: first by the page's own code in the reading worker, then exactly by metchurial-js.

### First, by the page's own code

`src/page/domain/sql/script.js` reads the script before any parser:

- **Statements** are cut at semicolons outside quotes (`'…'`, `"…"`, `` `…` ``, `[…]`), comments (`-- …`, `/* … */`)
  and dollar-quoted bodies (`$$ … $$`, `$tag$ … $tag$`), and at T-SQL's `GO` on a line of its own. A statement starts
  at its first character that is neither space nor comment.
- **Comments** are text: what a person wrote about the query, searched as any document's words. The reader shows them
  as paragraphs between the statements, in the order they come.
- **The dialect** is guessed from marks only one dialect has: for T-SQL, among others, `GO`, `TOP n`, `[names]`,
  `@variables`, `NOLOCK` and `#temp` tables; for Db2, `WITH UR` and `FETCH FIRST n ROWS ONLY`; for Spark, backticks
  and `LATERAL VIEW`; for PostgreSQL, `::casts`, `ILIKE` and `$$` bodies. The guess says which marks it went by, and
  is empty when nothing marks the script.

### Then, exactly, by metchurial-js

metchurial-js (`vendor/metchurial-js/`, the owner's own SQL front-ends with the ANTLR 4 runtime) is inlined in the
page as text, `<script type="text/plain">`, and does not run when the page opens (opening the page took about
115 ms with the bundle and 35 ms without it, when it was added). When the folder's SQL files are
read, `readSql` (`src/page/bootstrap/main.js`) hands each script of up to 2 MB (`SQL_MAX`) to a pool of workers of its
own: up to four, one fewer than the cores, each script to an idle one (`src/page/infrastructure/sql/analyzer.js`).
A script that takes longer than 30 s is given up. A script too large or given up stays a document of text.

The script is read in the guessed dialect; when that leaves errors, Spark, Db2 and PostgreSQL are tried in turn, and
the one with the fewest errors is kept. T-SQL, whose grammar is the slowest (about 1.7 s for a first script), is tried
only when it is guessed.

`src/page/domain/sql/summary.js` turns metchurial-js's references and neutral model into what the page uses:

- the tables the script **reads** (every table in a `FROM`, not a CTE) and **writes** (`INSERT`, `UPDATE`, `DELETE`,
  `MERGE`, `CREATE … AS`); a table can be both;
- its **CTEs**;
- the **columns** it names, each resolved through the aliases, CTEs and subqueries in scope to its table. An
  unqualified column among several tables is kept as `?.name`; with a schema loaded, it becomes the one table read that
  has it ([Data governance](08-data-governance.md#what-the-schema-ties));
- its **joins**, each with the columns on either side of each equality in its condition;
- its **aggregates** (`SUM`, `AVG`, `COUNT`, `MIN`, `MAX`), the column each is over and the name it is given;
- the **lineage** of each output column of each statement: the source columns it comes from. An `INSERT`'s listed
  columns name its output.

`WITH … INSERT INTO t …` is a form the neutral model does not hold; the same statement written
`INSERT INTO t … WITH … SELECT` is, so the summary reads it so. The summary is one function with nothing outside it:
the page sends its source to the worker beside the bundle, so only the small summary crosses back, and the unit tests
call it with the real bundle loaded.

### What the reading is used for

- **Search:** a script is found by the names of its tables, columns and aggregates, as well as by its text.
- **The dictionary:** each table a script uses becomes a table of the columns it names, so the dictionary's usage,
  the pivot and term entry count a query's columns as they count a sheet's.
- **Links:** a script is linked to a document holding a table it uses (by the table's name, title or file name, or by
  sharing two of the columns the script names in it), and to other scripts using the same table
  (`src/page/domain/sql/links.js`). Each link says which table it is by; an arrow points the way data flows, and
  scripts that only read the same table get none.
- **The semantic model:** a join in the folder's SQL confirms or adds a relationship, and its aggregates are metrics
  ([Data governance](08-data-governance.md#the-semantic-model-ossie)).
- **The reader:** its **SQL** tab shows the dialect and the marks it was guessed by, what is read and written, the
  joins, the aggregates, and where each column comes from.
