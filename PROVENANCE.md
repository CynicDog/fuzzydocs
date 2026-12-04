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

## Vendored releases

`vendor/paris-parquet/` is a tagged release of metchurial/paris-parquet (Apache-2.0), copied whole by
`tools/vendor/paris-parquet.mjs` and never edited: `vendor/paris-parquet.version` names the tag and commit, and
`vendor/paris-parquet.sha256` every file's SHA-256, which `tests/architecture/vendor.test.js` checks. Its
`vendor/metchurial/` holds metchurial-js's PostgreSQL front-end under its own bundle licence (`LICENSE-BUNDLE.md`,
`THIRD_PARTY_NOTICES.txt`); the page carries it unmodified as inert text, with those notices beside it.

