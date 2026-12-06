# fuzzydocs

**Try it: https://cynicdog.github.io/fuzzydocs/**

One HTML file that reads the Office documents, PDFs and text files in a folder on your computer. Nothing is uploaded: the
files are read on your machine and never leave it.

- **Search** names and contents. Typos are forgiven, and Korean is matched as it is typed: by letters (jamo), by its
  initial consonants, in the other keyboard layout, and as compounds spaced or not. A result answers with the passage
  that matched and its place (a page, slide, sheet range or heading), and opens there.
- **Graph** of related documents: Network, Tree or Radial, grouped by topic, folder or both; beside it, the folders
  and files as a tree.
- **Read** any document in one layout, with its keywords and related documents.
- **Terms**: the company's dictionary of terms leads. See where each term is used and drill down a pivot of the
  folder by it, run its formulas on the folder's tables, accept relationships between tables, and export the folder
  as an Apache Ossie semantic model. Values the dictionary marks as personal data (개인정보) are masked wherever they
  are shown or exported.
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
npm run lint
```

How relevance and tables work: `docs/concepts/`. Start with `docs/concepts/how-it-works.md`: a folder opened, a
dictionary chosen and a schema loaded, step by step, down to how each standard column finds its business term.

## License

Apache-2.0. See `PROVENANCE.md` for what began in paris-parquet. The page carries no third-party code.
