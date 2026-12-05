# Provenance

Some files here began as files of paris-parquet's page (`metchurial/paris-parquet-ui`, commit `3463e7ad67ed`),
by the same author, and are published here under Apache-2.0. Each is listed with what changed.

| here | from | changed |
|---|---|---|
| `tools/build/check-comments.mjs` | `tools/build/check-comments.mjs` | the licence line added |
| `tools/build/compose.mjs` | `tools/build/compose.mjs` | the order is read from the imports instead of a list; one page, no editions |
| `src/page/index.template.html`, the tokens, themes and colour sets | `src/page/index.template.html`, lines 10–73 | the syntax and lineage colours left out; the document families' colours added |
| `src/page/domain/search/fuzzy.js` | `src/page/domain/search/fuzzy.js` | the licence line added; unchanged otherwise |
| `tests/browser/launcher.mjs` | `tests/browser/launcher.mjs` | rewritten smaller: the browser choice kept, one page a test opened from file:// |
| `src/page/infrastructure/files/files.js`, the drop walk | `entriesFromDrop` in `src/page/bootstrap/main.js` | the dropped folder made the root; only listed kinds kept |

## Third-party code

The repository's one third-party piece is `vendor/metchurial-js/`: the metchurial-js bundle (the owner's own SQL
front-ends, with the ANTLR 4 runtime and grammars inlined), copied unchanged with its licence and notices. See
`vendor/metchurial-js/README.md`.
