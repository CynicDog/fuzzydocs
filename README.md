# fuzzydocs

**Try it: https://cynicdog.github.io/fuzzydocs/**

One HTML file that reads the Office documents, PDFs and text files in a folder on your computer. Nothing is uploaded: the
files are read on your machine and never leave it.

- **Search** names and contents. Typos are forgiven, and Korean is matched as it is typed: by letters (jamo), by its
  initial consonants, in the other keyboard layout, and as compounds spaced or not. A result answers with the passage
  that matched and its place (a page, slide, sheet range or heading), and opens there.
- **Graph** of related documents: Network (in 2D or 3D), Tree or Radial, grouped by topic, folder or both; beside it,
  the folders and files, or the dictionary's terms, as a tree.
- **Read** any document in one layout, with its keywords and related documents.
- **Terms**: the company's dictionary of terms leads, or the built-in Enterprise Business Dictionary (about 760 terms,
  each in English and Korean). See where each term is used and drill down a pivot of the folder by it, run its formulas
  on the folder's tables, and see the folder's space of meaning as a map.
- **Data governance**: from the company's database schema and sensitive columns, the standard columns (IT meta), each
  given its business term; a catalog of every table; personal data masked wherever it is shown or exported, once
  masking is on; the schema read as an Apache Ossie semantic model.
- **Ask** in words, as a conversation: the words' search joined to search by meaning (latent semantic analysis of the
  folder, the dictionary folded in; no AI model).
- **SQL files** read by metchurial-js: their dialect, the tables they read and write, joins, aggregates and lineage.
- **Tables** found in sheets, several a sheet, each with its title, header, total row and notes.
- **Kept**: the folder read is kept in this browser (never sent anywhere), so a reload shows it again at once; opened
  again, only changed files are read.

Download `index.html` from the latest release and double-click it, or build it:

```sh
npm ci && npm run build && open index.html
```

`fixtures/insurer/testdrive` is a small folder to try it on. fuzzydocs is a working name.

## Formats

| reads | colour |
|---|---|
| Word `.docx .docm .dotx .dotm` | sky |
| Excel `.xlsx .xlsm .xltx .xltm` | green |
| PowerPoint `.pptx .pptm .ppsx .ppsm .potx .potm` | carrot |
| PDF `.pdf` (its text) | red |
| AI chat: Claude Code and Codex transcripts `.jsonl`, ChatGPT and Claude.ai exports `conversations.json` | teal |
| Images `.png .jpg .jpeg .webp .gif .bmp`: their text by the page's own OCR (screenshots and clean print) | taupe |
| Text `.txt .md` | violet |
| SQL `.sql` (Db2, Spark, PostgreSQL, T-SQL) | indigo |
| CSV / TSV | amber |

Old `.doc .xls .ppt`, password-protected, DRM-protected and encrypted files are listed with the reason they cannot be read;
a scanned PDF says it holds no text.

## Develop

```sh
npm run build          # index.html from src/page
npm test               # unit and architecture tests
npm run test:browser   # the page in Chromium and WebKit
npm run lint           # Biome, the comment check and the docs check
npm run check:docs     # the docs alone: links, anchors, paths and key numbers
```

## Documentation

The documents in `docs/` explain how the page works, with the numbers the code sets. They are also published, from
the same files, to the [wiki](https://github.com/CynicDog/fuzzydocs/wiki) on every push to main; edit them here.

1. [Overview](docs/01-overview.md): a folder opened, a dictionary chosen and a schema loaded, end to end.
2. [Reading documents](docs/02-reading-documents.md): the workers, Office files and the tables in sheets, PDF, OCR and
   SQL.
3. [Search and relevance](docs/03-search-and-relevance.md): terms, keywords, related documents, search, passages and
   the graph.
4. [The meaning space (LSA)](docs/04-meaning-space.md): latent semantic analysis of the folder, the dictionary folded
   in.
5. [Business terms](docs/05-business-terms.md): the dictionary, the built-in one, where a term is found, formulas.
6. [Dictionary principles](docs/06-dictionary-principles.md): lessons on organizing meaning that scales.
7. [Term suggestions](docs/07-term-suggestions.md): what is suggested while a term is put in, and how it was measured
   ([report](docs/07-term-suggestions-report.md)), and how inferred mentions were
   ([report](docs/07-term-suggestions-inferred-report.md)).
8. [Data governance](docs/08-data-governance.md): the schema, the IT meta, the bridge to business terms, personal data
   and masking, the catalog, the semantic model.
9. [Ask and AI](docs/09-ask-and-ai.md): Ask, and the optional AI providers and embedding model.
10. [Keeping](docs/10-keeping.md): what the page keeps in the browser, and what it exports.
11. [The repository (PostgreSQL)](docs/11-repository.md): the server's repository, a dictionary of any shape kept as
    typed tables (no jsonb), its views, revisions, and the API.
12. [Deploying](docs/12-deploying.md): the levels it runs at, the file, a local process, a container, compose and
    Kubernetes (kind, AKS), the repository in PostgreSQL.

## License

Apache-2.0. See `PROVENANCE.md` for what began in paris-parquet. The page carries no third-party code.
