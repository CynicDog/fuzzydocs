# Overview: how fuzzydocs works

fuzzydocs is one HTML file. It reads a folder on the computer, takes a business dictionary and a company's database
schema, and joins the three: documents found and related by their words and their meaning, business terms found in
the documents and the columns, and each standard column of the company's data given its business term. This document
follows the whole chain once and points to the document that explains each part.

Nothing leaves the browser, except that when fuzzydocs's own server serves the page, the dictionaries and registry
files are kept in its repository ([The repository](11-repository.md)); the documents never are. No AI model takes part
unless one is turned on ([Ask and AI](09-ask-and-ai.md)): the
reading, the index, the space of meaning and the matching are the page's own code, and every rule and threshold is a
number the code sets.

## The documents

1. **Overview** (this document): the chain end to end, and where each part is.
2. [Reading documents](02-reading-documents.md): listing a folder, the workers, each kind of file, the tables found in
   sheets, PDF, OCR and SQL.
3. [Search and relevance](03-search-and-relevance.md): terms, keywords, related documents, search, passages and the
   graph.
4. [The meaning space (LSA)](04-meaning-space.md): latent semantic analysis of the folder, the dictionary folded in,
   and everything that uses it.
5. [Business terms](05-business-terms.md): the dictionary, the built-in Enterprise Business Dictionary, how a term
   meets the folder, formulas, and putting a term in.
6. [Dictionary principles](06-dictionary-principles.md): lessons from building the dictionary, on organizing meaning
   that scales.
7. [Term suggestions](07-term-suggestions.md): what is suggested while a term is put in, how it was measured, and the
   [generated report](07-term-suggestions-report.md).
8. [Data governance](08-data-governance.md): the schema, the IT meta, the bridge from business terms to standard
   columns, personal data and masking, the catalog, and the semantic model (Ossie).
9. [Ask and AI](09-ask-and-ai.md): Ask, and the optional AI providers and embedding model.
10. [Keeping](10-keeping.md): what the page keeps in the browser, and what it exports.

## The chain

```mermaid
flowchart TD
  F[Folder] --> L[List files<br>infrastructure/files]
  L --> W[Read in workers<br>infrastructure/extract]
  W --> C[Corpus: index, edges, passages<br>application/indexing]
  C --> S[Meaning space, LSA]
  D[Dictionary<br>Voca › + 사전 추가] -->|names folded into concepts| S
  D --> U[Terms in the folder: columns, mentions]
  C --> U
  R[Schema and sensitive file<br>Settings › Personal data] --> M[IT meta: standard columns<br>domain/meta]
  M --> B[Bridge: each term against each standard]
  D --> B
  S -->|meaning| B
  C -->|column values| B
  B --> A[Each standard's term: sure, to choose, or none]
  P[A person's choice] --> A
  A --> T[Terms take the standards' names, type and masking]
  T --> X[Masking, catalog, 개인정보 현황, semantic model]
  M --> X
```

### 1. A folder is opened and read

The folder is listed, and each file of a kind the page reads goes to a pool of workers that read it by its kind: Word,
Excel and PowerPoint with their tables, PDF text, images by OCR, CSV and text, AI chat transcripts, and SQL files, which
metchurial-js reads in workers of its own ([Reading documents](02-reading-documents.md)). Only new or changed files are
read again, and the reads are kept in the browser ([Keeping](10-keeping.md)).

Once every file is in, `Corpus.build` (`src/page/application/indexing/corpus.js`) makes the TF-IDF index, the
documents' keywords, the edges between related documents, and the space of meaning ([Search and
relevance](03-search-and-relevance.md), [The meaning space](04-meaning-space.md)). Search, Ask, the graph and the
reader work from these.

### 2. A dictionary is put in use

**Voca › + 사전 추가** adds a dictionary: the built-in Enterprise Business Dictionary, a JSON file in any of several
shapes, or a shape drawn by hand. One dictionary is in use at a time. Putting one in use folds each term's names into
one concept and makes the space of meaning again, corrects images' OCR toward its words again, and works out the
standard columns' terms again (step 3). The page then shows where each term is used: the columns its names head, the
documents that write it, a pivot of the folder by the dictionary's levels, and its formulas run on the folder's tables
([Business terms](05-business-terms.md)). Apart from these exact names, a term's page shows its inferred mentions: forms
the dictionary does not list (AR, `cust_no`, a typo), where the context says they are the term, to add as a synonym or
dismiss ([Inferred mentions](05-business-terms.md#inferred-mentions)).

### 3. The schema, the IT meta and the bridge

**Settings › Personal data** (개인정보) opens the company's database schema and its sensitive columns file, or the
built-in example of the fictional insurer Kestrelmoor. From them the page derives the IT meta, the company's standard
columns, with no file of its own. Then each business term is compared with each standard column by its names, their
spelling, the words the standards are made of, their meaning in the folder and the values of the folder's columns. A
standard whose best term is sure takes it; one with candidates but none sure is marked to choose; a person's choice
overrides both. A term then answers to its standards' names and takes their type and masking ([Data
governance](08-data-governance.md)).

The rule that does most of the work: **the DDL's description is the logical name, and the logical name is a term's
name.** With the built-in dictionary and the built-in registry, 187 of its 275 standard columns get a sure term
without a folder open ([Data governance](08-data-governance.md#one-example-run)).

### 4. What then connects

- **Masking.** The sensitive columns from the sensitive file, the IT meta and the bridge are matched against every
  column of the folder, and their values are masked wherever they are shown or exported, once masking is on.
- **Catalog and 개인정보 현황.** Every table of every server with its columns' standards, terms and masking, and the
  folder's files that use it; the folder's sensitive columns, suspects and what its queries expose.
- **The semantic model.** The schema's tables as an Apache Ossie model: fields named by business terms,
  relationships from the key standards and the folder's SQL joins, metrics from formulas and SQL aggregates.
- **Ask.** Questions answered from the passages search and meaning find, optionally handed to an AI, personal data
  masked while masking is on ([Ask and AI](09-ask-and-ai.md)).

**Back and Forward.** Where the page is goes in the address after `#`: `#/home`, `#/graph/<document's path>`,
`#/terms/<dictionary>/<view>/<term>` and `#/terms/governance/<section>`. Each move is an entry in the browser's
history, so Back and Forward stay in the page with what was open, and an address can be bookmarked. Only the part
after `#` changes, so it works on GitHub Pages and from a local `index.html` alike. A document's address waits for its
folder: opened before the folder is read, the document is picked when it is
(`src/page/interface/shell/history.js`).

## Where the code is

The page's code is in `src/page`, in four layers and a bootstrap; `tests/architecture/layers.test.js` holds who may
import whom.

| layer | holds | for example |
|---|---|---|
| `src/page/domain` | pure rules, no browser | terms and Korean stems, TF-IDF and LSA, search, tables, formulas, privacy, the schema and the IT meta |
| `src/page/application` | what the page does with them | the corpus, the glossary's usage and suggestions, the bridge, the semantic model, AI as the page uses it |
| `src/page/infrastructure` | the browser and the files | listing, workers, Office, PDF, OCR, SQL workers, storage, the AI adapters, the model runtime |
| `src/page/interface` | what is drawn | home, search, reader, graph, Terms, settings, the shared table |
| `src/page/bootstrap` | wiring | `src/page/bootstrap/main.js` |

`npm run build` writes `index.html` from `src/page` (`tools/build/compose.mjs`).
