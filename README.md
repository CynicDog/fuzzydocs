# fuzzydocs

fuzzydocs is one HTML file that reads the Office documents and text files in a folder on your computer, finds them by
a search that forgives typos, draws how they relate as a graph, finds the tables in them, and lets you query all of it
with SQL. It installs nothing, needs no server and makes no network request: a file you open is read on your machine
and never leaves it.

Download `index.html` from the latest release and double-click it. Or build it:

```sh
npm ci
npm run build        # writes index.html from src/
open index.html      # or double-click it; then Open a folder
```

No folder at hand? `fixtures/sample` holds 14 documents in Korean and English (a budget, customers, hiring, a sheet
with tables put here and there) and three files the page cannot read. fuzzydocs is a working name.

## What the page does

- Opens a folder and every folder under it: with the folder picker where the browser has one (Chromium), else the
  browser's folder upload, or a folder dropped on the page. Folders whose names start with `.` or `$` are skipped.
- Reads each document into one shape, whatever its format: headings, paragraphs, lists, tables, and a section for each
  slide or sheet. The workers read the files, a few at a time each, and the page says how far it is.
- Finds documents by name and by content. A typo is forgiven (*budjet* finds *budget*), a Korean particle is ignored
  (예산을 finds 예산), and words written together find words written apart (고객정보 finds 고객 정보). Results show the
  line that matched, the words marked. Ctrl K or `/` opens the search anywhere.
- Draws the folder as a graph: a circle a document in its family's colour, sized by how related it is, a curved line
  between two documents that share words, coloured from one end's type to the other's and stronger the more they
  share; dashed between two nearly the same, with an arrow where one links to the other. Hovering or clicking a
  document brings it and its neighbours forward; topics (or folders) are soft outlines named by their words; a
  toolbar, the legend and a minimap float over it.
- Finds the tables in a sheet, however many and wherever they are, each with its title, header, column types, total
  row and notes; Excel's own tables as Excel defines them; Word, PowerPoint, Markdown, CSV and TSV tables too.
  `docs/concepts/tables.md` gives the rules.
- Queries everything it read with SQL, PostgreSQL's, in the Tables view: documents, folders, blocks, cells, the tables
  found (each also a table of its own), styles, keywords, related pairs, links and every XML element. The engine is
  paris-parquet's, in the page; examples start you off, and a result copies as text or saves as CSV.
- Shows the folders as a tree in the side panel, every level, with how many documents each holds.
- Shows the document picked in a reader: its content in one layout, its keywords, its related documents with the reason
  for each, and, for an Office file, its XML parts.
- Lists every document in a table to sort and filter, the way to everything for the keyboard and screen readers.
- Speaks Korean and English, by the browser's language or as chosen in Settings; follows the system's light or dark.

## Formats

| family | colour | extensions | read as |
|---|---|---|---|
| Word | sky | `.docx .docm .dotx .dotm` | headings by their style, paragraphs, lists, tables; headers, footers, footnotes, comments |
| Excel | green | `.xlsx .xlsm .xltx .xltm` | a section a sheet with the tables found in it; values as Excel last calculated them, dates as dates, bold and merged cells; at most 200,000 cells a file |
| PowerPoint | carrot | `.pptx .pptm .ppsx .ppsm .potx .potm` | a section a slide in the presentation's order, its title, text, tables and speaker notes |
| Text | violet | `.txt .md .markdown` | paragraphs; Markdown's headings, lists, tables and code |
| CSV / TSV | amber | `.csv .tsv` | one table (RFC 4180 quoting); at most 200,000 cells a file |

A text file is read as its byte order mark says, else as UTF-8, else as EUC-KR (Windows code page 949), the encoding
Korean Windows saves text and CSV files in.

The page lists, and does not read, these; each says why and what to do:

| file | why |
|---|---|
| `.doc .xls .ppt` and the other old binary formats | not read yet; saved as `.docx`, `.xlsx` or `.pptx` they are |
| an Office file under a password | Office keeps it in an encrypted container; remove the password to include it |
| an Office file under a document security program (DRM) | the bytes on disk are encrypted; a copy saved without protection is read |
| a file larger than 300 MB | not read |

## How documents are related

By the words they share, weighted by TF-IDF and compared by cosine similarity; a search ranks by BM25 over the
vocabulary's fuzzy matches; the graph's topics are communities found by label propagation over those links.
`docs/concepts/relevance.md` gives every formula and threshold. No model and no network are involved: two documents
saying the same thing in different words are not related.

## Measured

3,000 generated documents (Word, Excel, PowerPoint, Markdown and CSV in equal parts; 18,443 distinct terms), opened from
`file://` in headless browsers on an Apple M4 (10 cores), `node tests/bench/scale.mjs`:

| browser | read, indexed and related | laid out | longest pause without a frame | first SQL | a GROUP BY |
|---|---|---|---|---|---|
| Chromium | 2.6 s | 4.2 s | 0.27 s | 0.13 s | 45 ms |
| WebKit | 7.0 s | 8.3 s | 0.46 s | 0.11 s | 35 ms |

The longest pause is the index being built in one step, after the files are read. The first SQL evaluates the
PostgreSQL front-end and builds the tables; the rest only run.

The page is 4.8 MB (1.2 MB gzipped): 2.4 MB of it is the PostgreSQL front-end, about 2 MB the SQL engine, and the rest
the page itself.

## Limits

- Only what is written as text is read: not the text in images, charts or SmartArt, nor objects embedded in a document.
- A formula shows the value Excel last saved, not a value calculated here.
- Nothing is kept after the page is closed or reloaded; the folder is opened again.
- Firefox opens folders through its folder upload and works; Chromium and WebKit are the browsers tested and measured.

## Develop

| command | what it does |
|---|---|
| `npm run build` | writes `index.html` from `src/page` |
| `npm run check:build` | fails when `index.html` is not what `src/page` makes |
| `npm run lint` | Biome, and the comment rules of `tools/build/check-comments.mjs` |
| `npm test` | the unit and architecture tests, on `node:test` |
| `npm run test:browser` | the page from `file://` in Chromium and WebKit (`--browsers` to choose), with axe |
| `npm run fixtures` | writes `fixtures/sample` again |
| `node tests/bench/scale.mjs` | the measurement above |
| `node tools/vendor/paris-parquet.mjs vX.Y.Z` | vendors a release of paris-parquet's engine; `tests/architecture/vendor.test.js` holds it unmodified |

The page is plain JavaScript modules in layers (`src/page/domain`, `application`, `infrastructure`, `interface`,
`bootstrap`), each layer importing only those below it; `tests/architecture` holds the rule.
`tools/build/compose.mjs` joins the modules, in the order their imports give, into the one file; the vendored engine
goes in a closure of its own, so its names never meet the page's.

## License

Apache-2.0. `PROVENANCE.md` lists the files that began in paris-parquet, and the vendored release of paris-parquet's
engine (Apache-2.0) with metchurial-js's PostgreSQL front-end, which the page carries unmodified with its notices
(`vendor/paris-parquet/vendor/metchurial`).
