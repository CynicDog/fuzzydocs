# How documents are related, found and described

fuzzydocs relates documents by the words they share. It reads no meaning and runs no model: every number below is
counted from the documents of the folder opened, on the computer that opened it.

## Terms

A document's text is normalised (Unicode NFKC, then lower case) and cut into words by the browser's word breaker,
`Intl.Segmenter`. A word becomes a term unless it is a stop word (English and Korean), a single character, or only
digits and punctuation.

Korean writes a noun and its particle as one word: 예산을, 예산은 and 예산의 are all 예산. A Korean word loses the
longest particle or ending from a fixed list, as long as two syllables or more remain, so 국가 stays 국가 and 국가가
becomes 국가. This is a list, not a morphological analyser; a verb ending it does not know stays on the word.

Text for the index comes from a document's properties (title, subject, keywords), headings, paragraphs, list items,
table cells that are not only a number, slide titles and speaker notes. `src/page/domain/document/model.js` has the
rule (`textOf`).

## Keywords: TF-IDF

Each term of document *d* is weighted

    w(t, d) = (1 + ln tf(t, d)) · (ln((N + 1) / (df(t) + 1)) + 1)

where *tf* is how often *t* occurs in *d*, *df* how many of the *N* documents hold *t*. A term frequent in one document
and rare in the rest weighs most; the logarithm of *tf* keeps a word written fifty times from outweighing everything
else. Each document's weights are then scaled so their squares sum to 1. A document's keywords are its heaviest terms.

## Related documents: cosine similarity

With every document's weights scaled to length 1, the similarity of two documents is the sum, over the terms they
share, of the products of their weights: the cosine of the angle between them, from 0 (nothing shared) to 1 (the same
words in the same proportions). It is computed only where it is not zero, through each term's list of documents. A term
in more than half of the documents is skipped: it relates everything to everything.

Each document keeps its 5 most similar documents at 0.15 or above (Settings › Related documents changes both); an
edge kept by either end is kept. At 0.9 or above two documents are called nearly the same: a version, a copy, a draft
and its final. Each edge carries the three shared terms that add most to it, which the page shows as the reason.

A document that links to another file of the folder (a hyperlink in Word, PowerPoint or Excel, a link in Markdown) is
joined to it by name, whatever their words.

## Search: fuzzy matching, then BM25

Each word of a search is first matched against the vocabulary of the folder, not against the text: the word itself
(weight 1), the terms it begins (*budg* finds *budget*), the terms it is a tight subsequence of, scored as fzf scores
them, and, for a word of five letters or more, the terms one typo away (*budjet* finds *budget*).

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

The Korean evaluation set (`tests/eval/korean.mjs`, #92) measures each of these on a seeded folder of 360 documents
and 152 questions, by recall@10, MRR and the precision of the whole list (the share of every document listed that is
right):

| question | recall@10 | MRR | precision, before #91 | precision |
| --- | --- | --- | --- | --- |
| the word, with a particle, a typo | 1.000 | 1.000 | 1.000 | 1.000 |
| initial consonants | 0.833 | 0.917 | 0.627 | 0.627 |
| the other layout | 0.833 → 1.000 | 0.833 → 1.000 | 0.833 | 1.000 |
| a compound written as one | 1.000 | 1.000 | 0.037 | 1.000 |
| a compound spaced | 1.000 | 1.000 | 0.764 | 1.000 |

Before, a compound written as one was found by its two-syllable pieces, so every document holding 매출 was listed for
매출보고서. A unit test holds these to floors.

The documents holding the matched terms are scored by Okapi BM25 (k1 = 1.2, b = 0.75), each term's score times its
weight. The file's name, title and folder are matched by fzf's scoring as well and count for more than the content.
Every word of the search must match, in the name or in the content.

## Passages

Search and Ask answer with a passage, not a whole file (`src/page/domain/document/passages.js`). A passage is:

- the text under a heading, up to about 1,200 characters, cut between blocks; a longer block is cut between sentences;
- a table: its title and its first 30 rows as `a | b | c`;
- at most one slide, page or chat turn: a section's passages never run into the next one, and a slide's notes are a
  passage of their own.

Each passage keeps its place: the page, slide, sheet and range, or chat it is in, the heading it is under, its first
line (numbered as the reader's lines are), and the path of its first block, which the reader scrolls to. A search
result carries the passage holding the most occurrences of what it matched, and its snippet comes from that passage.
Search and Ask show the place (`Slide 2 · Notes`, `Sheet 1 · A3:C6`, `§ 예산 배분 원칙`), and opening a result opens
the reader's content at that passage.

Passages are made from a document's blocks when first asked for and kept until the folder is read again; they are not
made in the worker, so a document's text is not held twice. Settings › Export › Passages saves every passage as JSON
Lines: the file, the place and line, the document's date and author, the text, and the dictionary's terms found in it.

## Where it is in the code

| what | file |
|---|---|
| terms, Korean stems and pieces | `src/page/domain/text/` |
| TF-IDF, keywords, similarity, link edges | `src/page/domain/relevance/` |
| fuzzy matching, BM25, snippets | `src/page/domain/search/` |
| the folder's index, edges and search, built in slices | `src/page/application/indexing/corpus.js` |
| the graph's layout | `src/page/domain/graph/layout.js` |

## Meaning: latent semantic analysis, the dictionary leading

Besides the words, the page places every document in a space of meaning made from the folder itself
(`domain/relevance/lsa.js`). The documents' TF-IDF vectors are cut to their 128 strongest directions by a randomized
truncated SVD (Halko, Martinsson and Tropp). Documents whose words keep company come out near each other, even when they
share few words.

The dictionary leads. Before the decomposition, each term's name, 한글명 and 유사어 are folded into one concept: 매출,
매출액, revenue and sales become one column. Every word that keeps company with any of them is pulled toward all of
them. A concept is kept however common it is.

**Passages are the rows.** A document of two passages or more (see Passages above) is not one row but one a passage,
weighted as a document is (1 + log tf, times idf, scaled to 1); a shorter document is its own row. A document's vector
is the mean of its passages' rows, and that is what related documents use. A query scores a document by its nearest
passage, so minutes that went through three things are found for each of them, not for their blur. Each dictionary
term with a definition (설명) adds a row of no document, its names and its definition, which ties their words together
in the decomposition and is never a result.

The space is used by:
- **Search:** documents near in meaning that the words did not find, under their own heading.
- **Ask:** the words' search and the meaning's, joined by reciprocal rank fusion. A document found only by meaning
  says so.
- **용어:** the words near a term in the space, offered as candidates for its synonyms.

**Measured on the evaluation set** (`tests/eval`, `node tests/eval/semantic.mjs`): 480 documents on 12 topics, each
topic written in Korean in some documents and in English in others; 48 questions; the right answers are every document
of the topic asked about. The score is R-precision: the share of the right answers in the first R results, R being how
many there are.

| | R-precision |
|---|---|
| The words (BM25) | 0.486 |
| Meaning (LSA) alone | 0.541 |
| The words, the dictionary's synonyms tried in their place (Ask before) | 0.713 |
| **Meaning, the dictionary folded in** | **0.780** |

With half the documents written in three sections, each on another topic (`semanticCorpus({ mixed: 0.5 })`; such a
document is a right answer for each of its topics), meaning with the dictionary folded in scores:

| rows | R-precision |
|---|---|
| whole documents | 0.783 |
| passages, a document by the mean of its passages | 0.787 |
| **passages, a document by its nearest passage** | **0.795** |
| the same, each term defined in a line of its topic's words | 0.807 |

A unit test holds these to floors.

**Time:** making the space takes about 0.5 s for 1,000 documents and 0.85 s for 3,000 (Node, one thread). With half
of 3,000 documents in three sections (5,926 rows) it takes 1.7 s, against 1.0 s with whole documents as rows. A query takes
under 1 ms.

**Seeing it work.** In Settings, turn 기록 (Trace) on. The DevTools console then shows, under `meaning`:
- each time the space is made: its size, the words folded into dictionary concepts, and what its six strongest
  directions are about (the terms that weigh most at either end);
- each search by meaning: the query's words, the concept each folds into, and the nearest documents with their
  cosine.

From the console, `FUZZYDOCS.meaning` answers directly:
- `explain("매출")`: the words, their concepts, whether each is in the space, and the nearest documents;
- `near("매출")`: words near a word;
- `topics(8)`: the strongest directions.
