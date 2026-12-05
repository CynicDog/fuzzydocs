# metchurial-js, inlined for SQL files

`metchurial.js` is the built bundle of metchurial-js (Db2, Spark, PostgreSQL and T-SQL SQL front-ends), with the ANTLR 4
runtime and the grammars inlined in it. It is the owner's own project, and its use here was authorised by the owner on
2026-12-05 as the one exception to the repository's rule against third-party code.

- Built from metchurial-js commit `7bd8964` with `node build/bundle.mjs` (every dialect), sha256 `e1f590073c87a95d…`.
- Licence: `LICENSE-BUNDLE.md`. The bundle may be inlined and redistributed, unchanged, with its notices. It is copied
  here byte for byte.
- Third-party notices: `THIRD_PARTY_NOTICES.txt` (ANTLR 4 JavaScript runtime, BSD-3-Clause; the grammars, MIT and
  Apache-2.0).
- `tools/build/compose.mjs` inlines it as `<script type="text/plain" id="fdsql">`. The page starts it in a worker only
  when a folder has SQL files (`src/page/infrastructure/sql`).

To update: build metchurial-js, copy `dist/metchurial.js`, `dist/THIRD_PARTY_NOTICES.txt` and `LICENSE-BUNDLE.md` here, and
change the commit and the hash above.
