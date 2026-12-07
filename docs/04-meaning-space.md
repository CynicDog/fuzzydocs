# The meaning space (LSA)

This document is the one explanation of the page's space of meaning: latent semantic analysis (LSA) of the folder
opened, with the dictionary in use folded in. It says why the page has it, how the matrix is made and factorised, how a
query is placed in it, what uses it, when it is made again, and where it fails. Every number is the code's, or a
measurement with how it was made.

Other documents link here rather than explain it again. [Search and relevance](03-search-and-relevance.md) covers the
word search and the related documents it works beside; [Business terms](05-business-terms.md) covers the dictionary
whose names are folded in; [Data governance](08-data-governance.md#proposing-terms-the-bridge) and
[Term suggestions](07-term-suggestions.md) use its `closeness` as one signal among others.

The code: `src/page/domain/relevance/lsa.js` (the space), `src/page/domain/relevance/index-build.js` (the weights),
`src/page/domain/relevance/axes.js` (the main directions of many vectors), and `src/page/application/indexing/corpus.js`
(`setDictionary`, `buildSemantic`, `semanticRows`, `semantic`, `closeness`, `nearWords`, `explainNear`).

## Why the page has it

Word search finds a document only by the words it holds. People do not write the same word for the same thing:
Furnas, Landauer, Gomez and Dumais found two people choose the same word less than 20% of the time (the *vocabulary
problem*, cited in [Dictionary principles](06-dictionary-principles.md#2-many-doors-one-room)). A search for *revenue*
misses the sheet that says *sales*.

LSA (Deerwester et al., 1990) answers this from the folder itself. Words that keep company in the same passages come
out near each other, and so do the passages and documents that use them, even when they share few words. No model is
trained and nothing is fetched: the space is made in the browser from the folder's own text.

**A small example, run.** Seven one-line documents, cut by the page's `termsOf`, indexed by `buildIndex` and put in a
space of three directions by `buildLsa` (`node` on a scratch script calling those functions; `k: 3`, the other
options as the page sets them):

| | text |
|---|---|
| d0 | Revenue rose in the quarter. Revenue by region. |
| d1 | Sales and revenue by region for the quarter. |
| d2 | Sales targets by region. |
| d3 | Claims paid and reserves. |
| d4 | Claims reserves and the loss ratio. |
| d5 | Loss ratio and claims handling. |
| d6 | Sales of the claims handling service by region. |

Word search for *revenue* finds d0 and d1, the two documents holding the word. In the space, the query's cosine with
each document is:

| | d0 | d1 | d2 | d3 | d4 | d5 | d6 |
|---|---:|---:|---:|---:|---:|---:|---:|
| no dictionary | 0.996 | 0.963 | **0.410** | 0.161 | 0.042 | −0.076 | 0.127 |
| *revenue* and *sales* one concept | 0.997 | 0.997 | **1.000** | −0.002 | −0.010 | 0.049 | **0.784** |

Without a dictionary, d2 ("Sales targets by region") is found at 0.410 although it never says *revenue*: *sales*
keeps company with *revenue* in d1. The page lists a document by meaning from a cosine of 0.2. With a dictionary term
whose names are *revenue* and *sales*, the two words are one column (see [Folding](#folding-the-dictionary-leads)),
and d2 and d6 are as near as the documents that say *revenue*. *region* and *claims* are in four of the seven
documents, more than half, so the space leaves them out ([The vocabulary](#the-vocabulary)).

## The matrix

The space factorises a matrix $A$ of $n$ rows by $m$ columns: rows are pieces of text, columns are terms, and each
cell is a weight.

### The rows

`semanticRows` (`src/page/application/indexing/corpus.js`) makes the rows:

- **A document of two passages or more** gives its passages as rows. A passage is the text under a heading up to about
  1,200 characters, or a table's first 30 rows ([Search and relevance](03-search-and-relevance.md#passages)).
- **A long document** gives at most 64 rows (`ROWS_PER_DOC`). Its passages are taken in runs of
  $\lceil p / 64 \rceil$ neighbours, $p$ being its passage count, and each run is one row. A book of 400 pages is then
  64 rows, not thousands, and does not slow the space for every other document.
- **A document of fewer than two passages** is one row, its index vector.
- **Each dictionary term with a definition** adds a row of no document: its names and its definition (`termRows`). The
  row takes part in the factorisation and ties the definition's words to the term's names. It is never a result.

The page can also make one row a document (`semanticUnits = "documents"`); the evaluation uses that to compare.

### The weights

A row's weights are those the index gives a document (`src/page/domain/relevance/index-build.js`):

$$w(t, r) = \left(1 + \ln \mathrm{tf}(t, r)\right) \cdot \left(\ln \frac{N + 1}{\mathrm{df}(t) + 1} + 1\right)$$

where $\mathrm{tf}(t, r)$ is how often term $t$ occurs in row $r$, $\mathrm{df}(t)$ how many of the $N$ documents
hold $t$ (the folder's document frequency, also for passage rows), and each row is then scaled to length 1. The
logarithm of tf keeps a word written fifty times from outweighing the rest.

### The vocabulary

`buildLsa` keeps a term as a column when:

- it is in at least `minDf` rows, 2: a word of one row says nothing about which words keep company;
- it is in at most `maxShare` of the rows, 0.5 (at least `minDf`): a word in most rows relates everything to
  everything; the dictionary's concepts are kept however common they are;
- it is among the most frequent of those, at most `MAX_TERMS`, 20,000, ties by the term's spelling. Past that, a book's rare
  words cost the factorisation in proportion and add almost nothing to the directions.

Document frequency here is counted over the rows of the space, after folding.

### Folding: the dictionary leads

`setDictionary` maps each word to a concept before the factorisation. For each term of the dictionary in use, each of
its own names (its name, its Korean name and its synonyms, `ownNames`) that is one index term is folded into the
concept `∷` followed by the term's id. So *매출*, *매출액*, *revenue* and *sales*, when they are one term's names, are one
column, `∷17` say. In each row their weights are added and the row is scaled to length 1 again (`folded` in
`src/page/domain/relevance/lsa.js`).

- **Why.** The dictionary says these words are one thing; the folder's text often cannot. Folded, every word that keeps
  company with any of them is pulled toward all of them, and a query in any of them is the same query.
- **What is not folded.** A name of several words (*Order Date*) is not one index term, so it is not folded; its words
  stay columns of their own. A word that is two terms' name folds into the first term that names it. The built-in
  dictionary admits no such word ([Business terms](05-business-terms.md#one-concept-one-term-one-name)).
- The standard columns a term is given later (the IT meta's names, [Data
  governance](08-data-governance.md#what-the-term-then-takes)) are not folded: the space is the dictionary's own
  names'.

## The factorisation

The space is the truncated singular value decomposition $A \approx U_k \Sigma_k V_k^\top$, with $U_k$ of
$n \times k$, $\Sigma_k$ the $k$ largest singular values, and $V_k$ of $m \times k$. A row is then $k$ numbers,
its row of $U_k \Sigma_k$, instead of $m$.

`buildLsa` computes it by the randomized method of Halko, Martinsson and Tropp (2011), on $A$ held as compressed rows
(each row's columns and weights):

1. **Sizes.** $k = \min(128, n - 1, m - 1)$ directions, and $l = \min(k + 10, n, m)$ columns with the oversampling
   of 10.
2. **Range.** $\Omega$, an $m \times l$ matrix of normal random numbers from a seeded generator (xorshift32 and
   Box–Muller, seed 20261205). $Y = A\Omega$ ($n \times l$), made orthonormal.
3. **Power iterations, 2.** Each: $Z = A^\top Y$ ($m \times l$), orthonormal; $Y = AZ$, orthonormal. They sharpen the
   gap between strong and weak directions, which a term matrix's slowly falling singular values need.
4. **Orthonormalising** is modified Gram–Schmidt, run twice over each column for accuracy (`orthonormalise`), not a
   QR library. A column that falls to zero is left zero. The final $Y$ is $Q$.
5. **Projection.** $B^\top = A^\top Q$ ($m \times l$), then $C = B B^\top$ ($l \times l$), symmetric.
6. **Eigendecomposition** of $C$ by cyclic Jacobi rotations (`jacobi`, at most 60 sweeps, until the off-diagonal sum
   of squares is under $10^{-22}$): $C = W \Lambda W^\top$. The $k$ largest eigenvalues give
   $\sigma_i = \sqrt{\lambda_i}$.
7. **The vectors.** Rows: $U \Sigma = Q W \Sigma$, each row scaled to length 1. Terms:
   $V = B^\top W \Sigma^{-1}$ ($m \times k$, `termVecs`), kept to place queries and words.
8. **Documents.** With passage rows, a document's vector is the mean of its rows, scaled to length 1; the rows are
   kept too (`units`).

**Cost.** With $z$ the non-zero cells of $A$, the six products with $A$ or $A^\top$ cost $O(z\,l)$; Gram–Schmidt
costs $O((n + m)\,l^2)$ a pass, done five times; $C$ costs $O(m\,l^2)$; Jacobi $O(l^3)$ a sweep; the vectors
$O((n + m)\,l\,k)$. With $l = 138$, the $l^2$ terms dominate: the time grows with the rows plus the columns kept. That is
why the row cap and the column cap matter.

**Measured.**

- The insurer corpus as `tools/eval/corpus.mjs` reads it for the suggestion evaluation (`fixtures/insurer`, English
  and Korean, images left out: 1,381 documents), with the built-in dictionary: 12,273 rows (11,515 of documents and 758 definitions), 20,000
  columns kept (the cap), 743 concepts folded from 2,004 words, $k = 128$. Putting the dictionary in use, the space
  made again: 4.6 s in Node 26 on an Apple M4, one thread. A query by meaning: about 1.2 ms. (A scratch script
  calling `readInsurer`, `corpusOf` and `setDictionary`, three runs.)
- Forty PDF books, 27 million characters (#185): adding a dictionary took 10.3 s before the row cap of 64 and the
  column cap of 20,000 (from 60,000), and 4.0 s after; the graph's terms panel 6.5 s and 0.4 s.
- Earlier, on generated folders in Node: about 0.5 s for 1,000 documents and 0.85 s for 3,000 as whole-document rows;
  with half of 3,000 documents in three sections (5,926 passage rows), 1.7 s against 1.0 s.

## Queries

**Placing a query** (`lsaQuery`). The query is cut as the index cuts text (`queryWords`). Each word in the space,
after folding, gets its inverse document frequency, $\ln\frac{N+1}{\mathrm{df}+1} + 1$, added once for each time it
is written. The query's vector is

$$q = \frac{\sum_t w_t\, V_{t,:}\, \Sigma}{\left\lVert \sum_t w_t\, V_{t,:}\, \Sigma \right\rVert}$$

that is, the words' rows of $V\Sigma$, weighted and summed, scaled to length 1. A row's own vector is its row of
$U\Sigma = AV$; the query's carries one more factor of $\Sigma$, which weighs the strong directions more. A query with no
word in the space has no vector, and finds nothing by meaning.

**Cosine.** Rows and documents are of length 1, so the cosine is the dot product.

**Nearest by passage** (`lsaNearestByPassage`, the default). A document scores the best cosine among its rows, so
minutes that went through three things are found for each of them, not for their blur. `lsaNearest` scores the
document's mean vector instead; `semanticPool = "mean"` switches to it for evaluation. `semantic` lists documents
from a cosine above 0.2, at most 50 unless asked for more.

**A word near a word** (`lsaNearTerms`, `lsaExplain`). A word's vector is its row of $V\Sigma$; two words' nearness
is the cosine of those rows.

**Closeness** (`closeness(word, others)`). Each text is placed as a query; the result is the cosine of the word's
vector and the mean of the others' (0 when either has no vector). The vectors are kept for the space they were made
in, since the bridge asks for the same names for every column.

**Seeing it.** With Settings › Developer › Trace on, the console shows under `meaning` the space's size, the words
folded, the six strongest directions (the terms that weigh most at either end), and each search by meaning with its
words, concepts and nearest documents. `FUZZYDOCS.meaning.explain("매출")`, `near("매출")` and `topics(8)` answer
from the console.

## What uses it

- **Related documents and the graph's edges do not.** They are the cosine of the documents' TF-IDF vectors
  ([Search and relevance](03-search-and-relevance.md#related-documents)). The graph in 3D uses the space only to seed
  each document's depth: its place along the first main direction of the documents' vectors, centred, by power
  iteration (`src/page/interface/graph/graph3d.js`, then `src/page/domain/graph/depth.js`).
- **Search.** Below the word results, up to five documents near in meaning that the words did not find, under their own
  heading (`src/page/interface/search/search.js`).
- **Ask.** The words' search and the search by meaning, joined by reciprocal rank fusion (`fuseRanks`: each document
  scores $\sum 1/(60 + \mathrm{rank})$ over the rankings it is in; Cormack, Clarke and Büttcher, 2009). A document
  found only by meaning says so. With an embedding model, its ranking is a third ([Ask and AI](09-ask-and-ai.md)).
- **The bridge to the IT meta.** The *meaning* signal: `closeness(logical name, the term's names)`; when it is over
  0.3, the signal scores $\min(0.5, 0.5\cos)$. It never makes a link sure alone
  ([Data governance](08-data-governance.md#proposing-terms-the-bridge)).
- **Term suggestions.** The group signal *meaning*: the cosine of the draft term with the mean of each group's terms
  (names, synonyms and definition), weight 0.5 in the fusion (`GROUP_WEIGHTS`,
  `src/page/application/glossary/suggestions.js`). Measured on the 758 terms: alone it is weak, subject MRR 0.455
  cold for the variant shipped (the page before, which was meaning alone by the names, 0.472); taken out of the fusion,
  held out, it costs 0.030 MRR cold and 0.024 warm, because its errors are not the words' errors. Synonym candidates
  include the words nearest the whole name, weighed ×0.5; few synonyms are found by meaning alone
  ([Term suggestions](07-term-suggestions.md)).
- **A term's map** (`src/page/interface/terms/space.js`). On a term's page, the words nearest it in 3D around it, each
  in its direction along the main directions of their differences from the term (`projectAxes`), nearer the more
  alike, a fourth direction as colour (blue −, red +); for the word picked, the two vectors and the cosine worked out.
- **The map of meaning, 의미 지도** (`src/page/interface/terms/meaningmap.js`). Every concept of the dictionary and
  the folder's 1,800 strongest words (`MAP_WORDS`, by the length of their row of $V\Sigma$), each a star. Their unit
  vectors are centred and projected on their four main directions (`principalAxes`, power iteration from a fixed
  start, each direction's sign set so its farthest word is positive): three are the place, the fourth the colour. A
  PCA of the words spreads them better than the space's own first three directions, the first of which is mostly how
  common a word is. The focal word's 12 nearest (`MAP_NEAR`) glow, with spokes and their cosines. The places are the
  same each time.

  **Show all terms** (a checkbox above the map, off at first). A term whose names the folder's text never writes as one word of the space has no column
  of its own: its names are absent from the documents (Bancassurance in a non-life insurer's folder), or are several
  words (Order Date), or are in fewer than two rows. Such a term is placed as a query is (`placeTerm` in
  `src/page/application/indexing/corpus.js`): its names, as one query, and its definitions, English and Korean, as
  another, each placed by `lsaQuery` and weighed alike (`PLACE_NAMES`, 1, as names and definition are alike in the
  term's own row), the sum scaled to 1. That is a row of $V\Sigma$'s kind, so it sits among the words; with the box
  ticked it is put on the folder's map by the map's own directions (`placeOnAxes`), so every other star stays where it
  was. It is drawn as a ring, not a dot, and its card under the map says it was placed so: its neighbours say what it
  is near in meaning, not where it is written. A term none of whose words is in the space has no place; a term looked
  for with the box off is said to be not in the folder's text. On the insurer corpus with the built-in dictionary (the
  suggestion evaluation's folder), 466 of the 838 terms have a column: the folder's map has 2,266 stars, and the box
  adds the other 372 terms in 74 ms in Node.
  Placed by names and definition, a term leans on its definition's words and on its class word: Agent Termination's
  nearest are Agent Appointment (0.92) and Agent Termination Date; Bancassurance's, Insurance Agent (0.82); Lapse Rate's
  are other rates.
- **Synonym candidates on a term's page** (`nearWords`) and the console's `near`.

## How well it finds

**Measured on the evaluation set** (`node tests/eval/semantic.mjs`): 480 documents on 12 topics, each topic written in
Korean in some documents and in English in others; 48 questions; the right answers are every document of the topic
asked about. The score is R-precision: the share of the right answers in the first $R$ results, $R$ being how many
there are.

| | R-precision |
|---|---|
| the words (BM25) | 0.486 |
| meaning (LSA) alone | 0.541 |
| the words, the dictionary's synonyms tried in their place (Ask before) | 0.713 |
| **meaning, the dictionary folded in** | **0.780** |

With half the documents written in three sections, each on another topic (`semanticCorpus({ mixed: 0.5 })`; such a
document is a right answer for each of its topics), meaning with the dictionary folded in scores:

| rows | R-precision |
|---|---|
| whole documents | 0.783 |
| passages, a document by the mean of its passages | 0.787 |
| **passages, a document by its nearest passage** | **0.795** |
| the same, each term defined in a line of its topic's words | 0.807 |

A unit test holds these to floors. With an embedding model, Ask's fusion of words, LSA and the model scores 0.871
([Ask and AI](09-ask-and-ai.md#the-model-in-the-page)).

## When it is made again, and what is kept

- **A folder read** (`Corpus.build`): the index, then the edges, then the space.
- **Another dictionary in use** (`setDictionary`): the space is made again with the new fold and definition rows. The
  documents' rows hang on the folder alone and are kept from one dictionary to the next (`docRows`).
- **The same dictionary again** (its page drawn again, its standards given): not made again. The key is each term's
  id and own names. The key also reads a field `definition`, which the terms do not have (they keep `about`), so a
  definition edited alone does not make the space again until another change does.
- Fewer than three documents, or fewer than two terms kept, give no space: search and Ask then use the words alone.
- **Determinism.** The documents are ordered by path before indexing, and the random numbers are seeded, so a folder
  and a dictionary always give the same space.

## Limits and failure modes

- **Synonymy, not polysemy.** LSA pulls together words that keep company; it does not split a word that means two
  things. One word is one column, whatever it means where it is written. The dictionary admits no synonym that names
  two concepts for this reason too.
- **Company is not meaning.** On the insurer corpus the words nearest *order* are *partition* 0.95, *count* 0.93,
  *group* 0.92, *select* 0.91, *join* 0.90: the SQL files' keywords keep company, and some of the strongest directions
  are about queries and T-SQL literals (`n'isin`, `n'issuer_lei`) rather than the business.
- **Korean.** A Korean word is its stem (particles and endings cut, [Search and
  relevance](03-search-and-relevance.md#terms)). A compound written as one word (매출보고서) is one term of the space,
  not its pieces.
- **Small folders.** With few documents the directions are few and noisy; under three documents there is no space.
- **A query's words must be in the space.** A word in one row only, or in more than half, or past the 20,000 kept, has
  no place, and the query finds nothing by meaning.
- **Scores are not comparable across spaces.** A cosine of 0.5 means something else in another folder, and after
  another dictionary.

## References

1. S. Deerwester, S. T. Dumais, G. W. Furnas, T. K. Landauer, R. Harshman, "Indexing by latent semantic analysis,"
   *Journal of the American Society for Information Science* 41(6), 391–407, 1990.
2. T. K. Landauer, S. T. Dumais, "A solution to Plato's problem: the latent semantic analysis theory of acquisition,
   induction, and representation of knowledge," *Psychological Review* 104(2), 211–240, 1997.
3. N. Halko, P. G. Martinsson, J. A. Tropp, "Finding structure with randomness: probabilistic algorithms for
   constructing approximate matrix decompositions," *SIAM Review* 53(2), 217–288, 2011.
4. G. V. Cormack, C. L. A. Clarke, S. Büttcher, "Reciprocal rank fusion outperforms Condorcet and individual rank
   learning methods," *SIGIR* 2009.
