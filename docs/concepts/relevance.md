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
them, and, for a word of five letters or more, the terms one typo away (*budjet* finds *budget*). A Korean word is also
looked up by its two-syllable pieces at half weight, so 고객정보 finds 고객 정보.

The documents holding the matched terms are scored by Okapi BM25 (k1 = 1.2, b = 0.75), each term's score times its
weight. The file's name, title and folder are matched by fzf's scoring as well and count for more than the content.
Every word of the search must match, in the name or in the content.

## Where it is in the code

| what | file |
|---|---|
| terms, Korean stems and pieces | `src/page/domain/text/` |
| TF-IDF, keywords, similarity, link edges | `src/page/domain/relevance/` |
| fuzzy matching, BM25, snippets | `src/page/domain/search/` |
| the folder's index, edges and search, built in slices | `src/page/application/indexing/corpus.js` |
| the graph's layout | `src/page/domain/graph/layout.js` |
