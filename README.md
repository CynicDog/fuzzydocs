# fuzzydocs

**Try it: https://cynicdog.github.io/fuzzydocs/**

One HTML file that reads the Office documents, PDFs and text files in a folder on your computer. Nothing is uploaded: the
files are read on your machine and never leave it.

- **Search** names and contents; typos and Korean particles are forgiven.
- **Graph** of related documents: Network, Tree or Radial, grouped by topic, folder or both; beside it, the folders
  and files as a tree.
- **Read** any document in one layout, with its keywords and related documents.
- **Terms**: open the company's dictionary of terms (JSON) and see where and how each term is used in the data.
- **Ask** in words, at the bottom right: the question becomes a search, widened by the dictionary (no AI model).
- **Tables** found in sheets, several a sheet, each with its title, header, total row and notes.

Download `index.html` from the latest release and double-click it, or build it:

```sh
npm ci && npm run build && open index.html
```

`fixtures/sample` is a small folder to try it on. fuzzydocs is a working name.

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

How relevance and tables work: `docs/concepts/`.

## License

Apache-2.0. See `PROVENANCE.md` for what began in paris-parquet. The page carries no third-party code.
