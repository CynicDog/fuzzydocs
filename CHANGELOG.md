# Changelog

All notable changes to this project are written here. The format follows Keep a Changelog 1.1.0, and versions follow
Semantic Versioning.

## Unreleased

### Added

- The folder tree in the side panel holds the files too, each with its heaviest words. A document selected in the
  graph is shown in it, its folders opened.
- Network keeps its groups apart, and a group is dragged by its outline, whole.
- Topics and Folders group independently; with both, a topic's folders are outlined within it. Radial groups by them
  too: by topic, by folder, or by topic and then folder.
- How alike and Links each under the graph, as in Settings.
- A link is clicked, in any shape: the reader shows its two documents as cards, how alike they are and the words they
  share; a card opens its document, a word lights every document that holds it.
- Collapse all and Expand all on the side panel's folder tree; they open or fold every folder of the Tree too.
- Dates, a third way to group beside Topics and Folders: the month each file was last changed (its own record, else the
  file's). In Network the groups are months; in Radial and Sunburst, years and then months. Any of the three combine,
  each within the one before (topics, dates, folders).
- The popup has a switch, Document and Keywords: Keywords lists the folder's keywords, each with how many documents
  have it, found by a box; one clicked lights every document holding it. The toolbar's Keywords button opens it.
- Sunburst, a fourth shape of the graph (after D3's sequences sunburst): the groups (topics, dates, folders, as the
  toggles have them) as rings from the centre out, each file a slice of the rim in its family's colour, by share.
  Hovering names the path in a trail and its share in the centre; a group clicked fills the circle, the centre or the
  trail goes back up; a file clicked is read, its related documents lit.
- `tests/bench/frames.mjs`: how long a frame takes and a pointer move costs in each shape over a large folder.

### Removed

- Write, its view and its buttons.
- The Documents tab: the documents are listed at the bottom of Home.
- The Tables tab (the Data grid and SQL) and the reader's Query buttons; the page no longer carries the SQL engine and
  its front-end, so it is 0.3 MB again. The engine and the catalog stay in the repository, tested.

### Changed

- The word on a focused edge sits on a neutral pill, whatever the colour set; the selection's 12 strongest edges get
  one.
- The side panel no longer lists the unreadable files apart; they are in the folder tree, hollow.
- The types are filtered from the legend under the graph, each a toggle with its count, not from the side panel.
- The header begins with Home and Graph, then the name and version.
- The Tree moves only up and down, and zooms, stopping at its first and last rows; it sits a little left of the middle,
  clear of the popup. Folding a folder moves the
  rows at once; selecting scrolls to the row instead of zooming out.
- The reader is a popup over the graph instead of a panel on the right: at the top right at first, dragged by its head,
  and kept where it was put; Esc closes it.
- Nothing in the graph is dragged about but the view: not a node, not a group.
- Faster with thousands of documents (3,000 documents, 158,630 links, Chromium; WebKit alike): a frame takes 3 ms in
  Network (was 36), 4 in Tree (76) and 2 in Radial (402); a pointer move 1 ms (34). The links behind are the strongest
  2,500 in view, drawn in a few batches; the pointer looks only at the links drawn; a group's outline is one path; the
  layout pulls on each document's 12 strongest links and takes at most 6 ms of a frame.
- On a dark ground, crossing links no longer add up to white.
- Text saved under an Office name (a CSV renamed .xlsx) is reported as not what its name says, not as protected.

## 0.3.0 - 2026-12-04

### Added

- The graph in three shapes, Network, Tree (folders and files as rows, relations as arcs, each file's top words) and
  Radial (files on a circle by folder, relations bundled through their folders), every node easing to its new place.
- Write: notes in Markdown beside their preview, `[[` to link a document, saved into the folder where the browser
  allows it, else as a download; the note then joins the folder's documents.
- Data: a grid of any table with a card a column, filters and sorting, and columns added by joining another table or
  by where each value is mentioned in documents (`mentioned_at`, `name:line`), by drag and drop or a form.
- The `lines` table: every line of every document, which mentions point to.

### Changed

- Links have no cap by default: every document as alike as the threshold is linked (Settings › Links each).
- Group outlines are drawn with round joins, so they have no corners.
- The README is short, with the link to try the page.

## 0.2.0 - 2026-12-04

### Added

- Tables found in a sheet: several a sheet, put anywhere, each with its title, header (two rows under merged cells
  too), column types, total row and notes; Excel's own tables taken as Excel defines them. Word, PowerPoint, Markdown,
  CSV and TSV tables in the same list.
- Tables: everything read, as tables to query with PostgreSQL's SQL, run in the page by paris-parquet's engine
  (vendored, v0.4.0): documents, folders, parts, blocks, cells, found tables (each also its own table), styles,
  keywords, edges, links and the XML elements; examples to start from, the result to copy or save as CSV.
- The folder tree in the side panel, every level, with counts and the families' colours, by mouse or keyboard.
- In the reader, a table found shows its range and title and opens in Tables.

### Changed

- The graph, redrawn: curved edges coloured by their ends, nodes sized by how related they are with their type's
  letter, labels by importance on pills, focus that eases the rest back, topics (or folders) as soft outlines, a dot
  grid, a floating toolbar and a minimap.
- The page carries the SQL engine and its PostgreSQL front-end: 4.8 MB (1.2 MB gzipped), from 0.2 MB.

## 0.1.0 - 2026-12-04

### Added

- One HTML file, built by `tools/build/compose.mjs` from `src/page` in the order the imports give.
- Reading a folder and every folder under it: the folder picker, the folder upload, or a folder dropped on the page.
- Readers for Word, Excel and PowerPoint (Office Open XML and its macro and template variants), Markdown, text, CSV and
  TSV, into one document shape; text files in UTF-8, UTF-16 or EUC-KR.
- Files the page lists and does not read, each with its reason: the old binary Office formats, a password, a document
  security program (DRM), a file over 300 MB.
- Keywords by TF-IDF, related documents by cosine similarity (near copies marked), and links between documents.
- Search over names and contents: typos forgiven, Korean particles ignored, BM25 ranking, the matched line shown.
- The graph: a force layout on a canvas, coloured by family; a document clicked lights its neighbours.
- The reader: content in one layout, keywords, related documents with their reasons, and an Office file's XML parts.
- The Documents list, Settings (language, theme, colour, how alike, links per document, trace), Korean and English.
- Tests: unit and architecture on `node:test`, the page in Chromium and WebKit with axe, and a 3,000-document
  measurement.
