# Tables: the ones found in sheets and documents

## Tables found in a sheet

A sheet often holds several tables put "here and there": a title over one, a note under another, two side by side,
two stacked, a total row at the bottom. fuzzydocs finds them by rules, with no model, in `src/page/domain/tables/detect.js`.
The rules follow:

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

1. **Excel's own tables** ("Format as Table", `<tableParts>` → `xl/tables/tableN.xml`) are taken as Excel defines them:
   their range, header rows, totals rows and column names. Their cells belong to no other table.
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

Rules like these scored about 65% F1 on SpreadsheetLLM's benchmark of hard sheets; TableSense's model scored about 89%.
They are good on the sheets offices write by hand, and they say what they found (its range) so a wrong guess is seen.

Word, PowerPoint and Markdown tables, and CSV and TSV files, are tables as written: the first row is the header, and
the columns' types are read from their text.
