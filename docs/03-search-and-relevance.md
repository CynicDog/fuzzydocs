# Search and relevance

This document covers how the page relates documents by the words they share and finds them: the terms text is cut
into, keywords by TF-IDF, related documents by cosine similarity, search by fuzzy matching and BM25 with Korean read
as it is typed, the passages search and Ask answer with, and the graph and reader that show it all. The space of
meaning, which finds documents by the company their words keep, has a document of its own: [The meaning space
(LSA)](04-meaning-space.md).

Previous: [Reading documents](02-reading-documents.md). Next: [The meaning space (LSA)](04-meaning-space.md).

Every number below is counted from the documents of the folder opened, on the computer that opened it. No model runs.

## Terms

A document's text is normalised (Unicode NFKC, then lower case) and cut into words by the browser's word breaker,
`Intl.Segmenter` (`termsOf`, `src/page/domain/text/terms.js`). A word becomes a term unless it is a stop word
(English and Korean), a single character, or only digits and punctuation.

Korean writes a noun and its particle as one word: 예산을, 예산은 and 예산의 are all 예산. A Korean word loses the
longest particle or ending from a fixed list, as long as two syllables or more remain, so 국가 stays 국가 and 국가가
becomes 국가 (`src/page/domain/text/korean.js`). This is a list, not a morphological analyser; a verb ending it does
not know stays on the word.

Text for the index comes from a document's properties (title, subject, keywords), headings, paragraphs, list items,
table cells that are not only a number, slide titles and speaker notes (`textOf`, `src/page/domain/document/model.js`).

## Keywords: TF-IDF

Each term $t$ of document $d$ is weighted (`buildIndex`, `src/page/domain/relevance/index-build.js`)

$$w(t, d) = \left(1 + \ln \mathrm{tf}(t, d)\right) \cdot \left(\ln \frac{N + 1}{\mathrm{df}(t) + 1} + 1\right)$$

where $\mathrm{tf}$ is how often $t$ occurs in $d$, and $\mathrm{df}$ how many of the $N$ documents hold $t$. A term
frequent in one document and rare in the rest weighs most; the logarithm of tf keeps a word written fifty times from
outweighing everything else. Each document's weights are then scaled so their squares sum to 1. A document's
keywords are its heaviest terms (`keywordsOf`, 12 by default).

## Related documents

With every document's weights scaled to length 1, the similarity of two documents is the sum, over the terms they
share, of the products of their weights: the cosine of the angle between them, from 0 (nothing shared) to 1 (the same
words in the same proportions) (`similarEdges`, `src/page/domain/relevance/similar.js`). It is computed only where it
is not zero, through each term's list of documents. A term in more than half of the documents is skipped: it relates
everything to everything, and its lists are the longest.

- **Which edges.** Two documents are joined at a cosine of 0.15 or above, with no limit on a document's neighbours.
  Settings › Related documents changes both: *How alike* (`min`, 0.05 to 0.6) and *Links each* (`k`, 1 to 12, or no
  limit). An edge kept by either end is kept.
- **Nearly the same.** At `NEAR_SAME`, 0.9, or above, two documents are nearly the same: a version, a copy, a draft
  and its final.
- **Why.** Each edge carries the three shared terms that add most to it, which the page shows as the reason.
- **Links.** A document that links to another file of the folder (a hyperlink in Word, PowerPoint or Excel, a link in
  Markdown) is joined to it by name, whatever their words, at weight 1.
- **Queries.** A SQL file is joined to a document holding a table it uses, and to other SQL files using the same
  table, at weight 0.9 (`src/page/domain/sql/links.js`, [Reading documents](02-reading-documents.md#what-the-reading-is-used-for)).

The edges are made in slices of 150 documents, the page handed back between slices, so it stays responsive
(`Corpus.relate`, `src/page/application/indexing/corpus.js`). The space of meaning does not make edges.

## Search: fuzzy matching, then BM25

Each word of a search is first matched against the vocabulary of the folder, not against the text
(`src/page/domain/search/query.js`): the word itself (weight 1), the terms it begins (*budg* finds *budget*), the
terms it is a tight subsequence of, scored as fzf scores them, and, for a word of five letters or more, the terms one
typo away (*budjet* finds *budget*).

Korean is matched as it is typed (`src/page/domain/search/korean.js`):

- **Typos by letters.** Words are compared by their jamo, not their syllables, with optimal string alignment; the
  letters people mix up (ㅐ/ㅔ, ㅒ/ㅖ, ㅓ/ㅕ, ㅗ/ㅛ, ㅜ/ㅠ, a doubled consonant and its single one) cost half an edit.
  A word of two or three syllables may be one letter off, a longer one two; a word the folder holds as typed, one at
  most (교육보고서 does not reach 계약보고서).
- **Initial consonants alone** (ㅁㅊ) find the words they start. They cannot tell apart words that share them (ㄱㄱ is
  고객, 광고 and 결과 alike); they rank them.
- **The other keyboard layout.** A word typed in English mode is read through the 2-beolsik layout (aocnf → 매출).
  It reaches the search in lower case, so a Shift letter is lost (dptks reads 에산, not 예산); the word is matched
  with Shift aside.
- **Compounds, spaced or not.** A query word is cut at the folder's words (매출보고서 → 매출 + 보고서, fewest pieces,
  each two syllables or more), and a document holding every piece matches it. Query words next to each other are
  joined (매출 보고서 → 매출보고서), and a document holding the joined word matches them all. A word finds the
  compounds of the folder it is a piece of (보고서 finds 월간보고서). Only a word the folder does not hold and cannot
  cut is looked up by its two-syllable pieces, at half weight: the pieces are loose (회의록's piece 회의 is in every
  heading of minutes).

The documents holding the matched terms are scored by Okapi BM25 (`BM25_K1` 1.2, $b$ 0.75,
`src/page/domain/search/bm25.js`), each term's score times its weight. The file's name, title and folder are matched by
fzf's scoring as well and count for more than the content. Every word of the search must match, in the name or in the
content. Below the results, documents near in meaning that the words did not find are listed under their own heading
([The meaning space](04-meaning-space.md#what-uses-it)).

**Measured.** The Korean evaluation set (`node tests/eval/korean.mjs`, #92) measures each of these on a seeded folder
of 360 documents and 152 questions, by recall@10, MRR and the precision of the whole list (the share of every document
listed that is right):

| question | recall@10 | MRR | precision, before #91 | precision |
| --- | --- | --- | --- | --- |
| the word, with a particle, a typo | 1.000 | 1.000 | 1.000 | 1.000 |
| initial consonants | 0.833 | 0.917 | 0.627 | 0.627 |
| the other layout | 0.833 → 1.000 | 0.833 → 1.000 | 0.833 | 1.000 |
| a compound written as one | 1.000 | 1.000 | 0.037 | 1.000 |
| a compound spaced | 1.000 | 1.000 | 0.764 | 1.000 |

Before #91, a compound written as one was found by its two-syllable pieces, so every document holding 매출 was listed
for 매출보고서. A unit test holds these to floors.

## Passages

Search and Ask answer with a passage, not a whole file (`src/page/domain/document/passages.js`). A passage is:

- the text under a heading, up to about 1,200 characters (`PASSAGE_MAX`), cut between blocks; a longer block is cut
  between sentences;
- a table: its title and its first 30 rows (`PASSAGE_ROWS`) as `a | b | c`;
- at most one slide, page or chat turn: a section's passages never run into the next one, and a slide's notes are a
  passage of their own.

Each passage keeps its place: the page, slide, sheet and range, or chat it is in, the heading it is under, its first
line (numbered as the reader's lines are), and the path of its first block, which the reader scrolls to. A search
result carries the passage holding the most occurrences of what it matched, and its snippet comes from that passage.
Search and Ask show the place (`Slide 2 · Notes`, `Sheet 1 · A3:C6`, `§ 예산 배분 원칙`), and opening a result opens the
reader's content at that passage.

Passages are made from a document's blocks when first asked for and kept until the folder is read again; they are not
made in the worker, so a document's text is not held twice. Passages are also the rows of the space of meaning
([The meaning space](04-meaning-space.md#the-rows)). Settings › Export › Passages saves every passage as JSON Lines
([Keeping](10-keeping.md#exports)).

## The graph

The graph (`src/page/interface/graph/graph.js`) draws the folder's documents and their edges in three shapes, every
node moving to its new place over half a second:

- **Network:** a force layout in the manner of d3-force (`src/page/domain/graph/layout.js`): every two nodes push
  apart (Barnes–Hut, so a step costs $n \log n$), an edge pulls its ends together, shorter and stronger the more alike
  they are. The nodes start on a sunflower spiral in path order, so the same folder always lands the same way.
- **Tree:** every folder and file a row, indented by depth, each file with its heaviest words (Settings: *Keywords*, 1
  to 10); relations as arcs along a rail on the left; a folder row folds. When the side panel shows Terms, the tree is
  subject area › subject › term, each document under its strongest term by TF-IDF (`src/page/domain/graph/tree.js`).
- **Radial:** files on a circle, grouped, relations bundled through their groups (Holten's hierarchical edge
  bundling, `src/page/domain/graph/radial.js`).

**Groups.** Topics are communities found by label propagation over the weighted edges (Raghavan, Albert and Kumara,
2007; `src/page/domain/graph/community.js`): every node starts in its own group and takes, in turn, the group its
neighbours weigh most in, until none moves. Groups are by topic, by folder, or both (folders within topics), drawn as
rounded outlines behind their nodes (`src/page/domain/graph/hull.js`), and kept apart.

**Nodes and edges.** A node is its family's colour (Word sky, Excel green, PowerPoint carrot, PDF red, text violet,
CSV and TSV amber, SQL indigo, images taupe, AI chats teal) with its type's letter once large enough, sized by how
related it is. An edge is coloured from one end's family to the other's, wider and stronger the more alike; a near copy
is dashed, a link has an arrow.

**In 3D** (the 2D/3D switch beside the *How alike* and *Links each* sliders, remembered). Each document keeps its
place on the plane and gains a depth (`src/page/domain/graph/depth.js`), seeded by its place along the first main
direction of the space of meaning, then relaxed so that linked documents sit near each other in depth and documents
near on the plane are pushed apart. Seen from the front, the 3D graph is the 2D one. A drag turns it; a right drag or
Shift-drag moves it; the wheel or a pinch zooms (`src/page/interface/orbit/orbit.js`). A click flies the camera to
the document and turns round it. Selecting a document dims the rest to a field, never to nothing. Frames are drawn
only while something moves, far to near in depth slices, batched by colour; while moving, each document draws only its
strongest link. On the insurer corpus (773 documents, 25,000 links) this held 60 frames a second, 0.6 to 1.5 ms a
frame (#176).

**The side panel** shows the folders and files as a tree, or the dictionary's terms with how many documents name each
([Business terms](05-business-terms.md#in-the-graph-and-the-reader)).

## The reader

The reader shows any document in one layout, with its tabs: **Content**, **Keywords** (its heaviest terms),
**Terms** (the dictionary's terms found in it), **Related** (its edges, most related first), and for a SQL file
**SQL**. Opening a search result or a term's mention opens Content at that passage, the match marked.

## Seeing it work

In Settings › Developer, turn *Trace* on. The DevTools console then shows what the page does, by topic, among them
`meaning` ([The meaning space](04-meaning-space.md#queries)).

## Where it is in the code

| what | where |
|---|---|
| terms, Korean stems, phrases | `src/page/domain/text/` |
| TF-IDF, keywords, similarity, link edges, LSA | `src/page/domain/relevance/` |
| fuzzy matching, BM25, Korean, snippets | `src/page/domain/search/` |
| the folder's index, edges, search and space, built in slices | `src/page/application/indexing/corpus.js` |
| the graph's layouts and depth | `src/page/domain/graph/` |
| the graph drawn | `src/page/interface/graph/` |
