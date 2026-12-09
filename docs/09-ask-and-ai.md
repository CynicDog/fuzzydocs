# Ask and AI

This document covers Ask, the page's questions in words, and the AI the page can use when a person turns one on: the
one interface every provider goes through, what each sends where, the network gate, the adapters, and the
sentence-embedding model the page can run from a file on the PC. The search and the space of meaning Ask is built on are
in [Search and relevance](03-search-and-relevance.md) and [The meaning space (LSA)](04-meaning-space.md).

Previous: [Data governance](08-data-governance.md). Next: [Keeping](10-keeping.md).

## Ask

Ask answers a question in words, as a conversation, from the folder (`src/page/interface/ask/ask.js`):

- **The documents.** The question's words are searched as search does, joined to the search by meaning by reciprocal
  rank fusion (`searchFused`, [The meaning space](04-meaning-space.md#what-uses-it)); a dictionary term's names and
  synonyms are tried in its word's place; when no document holds every word, those holding the most of them. A
  document found only by meaning says so.
- **The answer** is the passages that matched, each with its place (`Slide 2 · Notes`, `Sheet 1 · A3:C6`, a heading),
  opening the reader there ([Search and relevance](03-search-and-relevance.md#passages)).

No AI is needed for any of this. fuzzydocs does its own work without one: reading, the index, relations, the
dictionary and Ask. AI can be added in two ways:

- **to make search better:** vectors that match by meaning;
- **to answer in prose:** a model that writes an answer from the passages search found.

Either can be done by the page's own code with a model file kept on the PC, or handed to an AI the person already has:
Microsoft Copilot, a model server on the PC, or a company or vendor API. The rest of this document describes the one
interface they all go through, and what each way sends where.

## What the page asks of an AI

Two capabilities, each optional:

- **embed(texts, role) → vectors.** `role` is `query` or `passage`, since some models (e5) embed the two differently.
  The vectors are unit length. Search blends their cosine with BM25.
- **answer(question, passages) → text with citations.** The passages are the top results of search, each with its
  place: file, page, sheet and range, slide or line (#50). The answer cites them as `[1]`, `[2]`. The page turns the
  citations into links that open the reader at the place. An answer that cites nothing the page sent is flagged as
  unsupported.

Search, Ask, the graph and the dictionary never depend on either capability. With no AI set up, the page works as it
does now.

## Providers

A **provider** gives one or both capabilities. Each is described by where its work happens, which the page shows
wherever the provider is used:

| Provider | Gives | Where it runs | What leaves the page |
|---|---|---|---|
| **Built-in** | (none yet; LSA vectors, #51) | the page | nothing |
| **Model file** (#60) | embed | the page, from a model file on this PC | nothing |
| **Hand off** | answer | any AI the person pastes into: Microsoft Copilot, ChatGPT, Claude, a company chat | only what the person copies, shown before copying |
| **This PC's server** | embed, answer | a model server on this PC: Ollama, LM Studio, Microsoft Foundry Local, llama.cpp | requests to `localhost` only |
| **API** | embed, answer | a company gateway, Azure OpenAI, OpenAI, Anthropic, or anything OpenAI-compatible | requests to the one address set |

### Hand off

The **Hand off** provider uses no network at all:
1. The page builds a prompt: the question, the numbered passages with their places, and a short instruction to answer
   only from them and cite by number.
2. The page shows the prompt, then copies it to the clipboard, or saves it as a `.md` file.
3. The person pastes it into Copilot, or any other AI.
4. Pasting the AI's reply back into Ask turns its `[n]` citations into links.

This is how a PC's Copilot is used. Windows Copilot and Microsoft 365 Copilot offer no local interface a web page can
call, but every one of them takes pasted text.

### Exports any AI can read

The other direction is to give an AI the page's semantic layer as files, so it can work over the corpus by itself:
- the Ossie model (YAML), describing datasets, fields, terms and metrics;
- the passages (JSONL, #50), each with its text, place, date and terms;
- the dictionary (JSON).

Put in a folder that Microsoft 365 Copilot indexes (OneDrive or SharePoint), or attached to a chat, they let that AI
answer with the company's terms and cite files.

### This PC's server and APIs

Both speak the OpenAI-compatible HTTP interface (`/v1/embeddings`, `/v1/chat/completions`), which Ollama, LM Studio,
Foundry Local, llama.cpp, Azure OpenAI and most gateways serve. The Anthropic Messages API gets an adapter of its own.

A page opened from a file has the origin `null`, so the server must allow it:
- Ollama: `OLLAMA_ORIGINS=*`
- LM Studio: Enable CORS

## Setting up a model server on Windows

The page is opened as a file, so its requests come from the origin `null`; a server on this PC must allow it (CORS).
In Settings › AI choose **This PC's server**, put the address and the model's name, and press Apply. (Off and **Hand off** take effect as soon as they are chosen; only a server or an API, whose fields are filled first, waits for Apply.)

- **Ollama** (`http://localhost:11434`):
  1. Install Ollama and pull a model: `ollama pull llama3.2`, and for embeddings `ollama pull nomic-embed-text`.
  2. Allow the page: in *System Properties › Environment Variables*, add the user variable `OLLAMA_ORIGINS` with the
     value `*`, then quit Ollama from the tray and start it again.
- **LM Studio** (`http://localhost:1234`): load a model, open the *Developer* tab, start the server, and turn on
  *Enable CORS*.
- **Microsoft Foundry Local**: `foundry model run phi-4-mini` starts the service; `foundry service status` prints its
  address (a port on `localhost`). Put that address in Settings. If the page's requests are refused, the service is
  not allowing the `null` origin; start it with CORS allowed as its documentation says for your version.

**API**: an OpenAI-compatible gateway's address and key, or Anthropic (`https://api.anthropic.com` and a key). A
company gateway must allow the `null` origin too. The key is kept for the session unless *In this browser* is chosen.

## In Ask

When an answer provider is on, an Ask turn that found documents gets a block below the page's own answer:
- **Hand off:** the prompt (the question and up to 6 passages, numbered, with their places, personal data always masked),
  to copy or save as `.md`; the AI's reply pasted back has its `[n]` turned into links to the passages.
- **This PC's server or an API:** what will be sent is shown, and sent only on **Send**. With an embedding model, up
  to 20 passages are embedded and the 6 nearest the question (blended with the search's order) go to the answer. The
  answer's `[n]` open the reader at passage n; an answer citing none of the passages sent, or a number not sent, is
  said so; a decline is said so.

The top bar shows **AI: hand off**, **AI: this PC** or **AI: API ⚠** while one is on; a click turns it off.

## Network: off unless a provider is turned on

The page makes no request to anything unless a provider that needs one is set up and turned on in Settings › AI.
Then:
- **One gate.** Requests go only through `src/page/infrastructure/ai/http.js`, the only module besides the server's
  store allowed to call `fetch` (an architecture test holds them to that; the server's store,
  `src/page/infrastructure/store/server.js`, talks only to the page's own origin, [The repository](11-repository.md)).
  It refuses any address but the one set for the provider on.
- **Always visible.** The top bar shows which AI is on and where it runs: **AI: this PC** (이 PC) or **AI: API ⚠**. One click
  turns it off.
- **Seen before sent.** The first request of a session, and every answer request, shows what will be sent: the
  question and the passages.
- **Masked before sent.** Personal data, as the registry and the IT meta say ([Data
  governance](08-data-governance.md#personal-data-and-masking)), is masked before it is sent, always: the question,
  the passages and the texts embedded (`app.mask(s, true)`). The screen's masking (Settings › Personal data › Mask), off
  when the page opens, governs only what the page shows.
- **Keys stay local.** An API key is kept in memory for the session, or in this browser if the person chooses. It is
  never put in an export.

## The adapters as written

- **OpenAI-compatible** (`src/page/infrastructure/ai/openai.js`): `POST {base}/v1/embeddings` with `{ model, input }`, the
  vectors put back in the order sent and scaled to unit length, `query: ` and `passage: ` put before each text for
  e5-style models; `POST {base}/v1/chat/completions` with a system and a user message. A key, if set, goes as
  `Authorization: Bearer`.
- **Anthropic** (`src/page/infrastructure/ai/anthropic.js`): `POST {base}/v1/messages` with `anthropic-version: 2026-10-21`,
  the key as `Authorization: Bearer`, and `anthropic-dangerous-direct-browser-access: true`, which lets the API
  answer a page in a browser. The model is Claude Opus 5.5 (`claude-opus-5-5`) unless set; `max_tokens` 16,000; the
  answer is the response's `text` blocks. A decline by the API's safety classifiers comes back as
  `stop_reason: "refusal"` and is said so. At Anthropic's own address the API's fallback is asked for
  (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`); a company gateway is sent the plain request.
  The Messages API makes no embeddings.

## Code

The code is layered as the rest of the page:
- `src/page/application/ai/`:
  - the `Provider` interface (`id`, `name`, `where: "page" | "pc" | "network"`, `embed?`, `answer?`);
  - the prompt and citation logic (pure, tested);
  - the blending of vector and BM25 scores.
- `src/page/infrastructure/ai/`:
  - `http.js`, the gate;
  - `openai.js` and `anthropic.js`, the adapters;
  - `model/`, the model-file runtime: safetensors, tokenizer, encoder (#60).
- `src/page/interface/settings/`: Settings › AI, for choosing providers, addresses, keys and the model folder.
- `src/page/interface/ask/`: answers in prose when an answer provider is on, else as now.

## The model-file runtime (#60)

`src/page/infrastructure/model/` runs a sentence-embedding model with the page's own code:
- `safetensors.js` reads and writes the weights file.
- `tokenizer.js` is the SentencePiece Unigram tokenizer, read from `tokenizer.json`:
  - the precompiled character map, a darts-clone double-array trie;
  - the split at whitespace with a "▁" in front of each word;
  - the Viterbi best path through the pieces;
  - `<s> … </s>` around the result.
- `encoder.js` is the BERT encoder: embeddings, 12 layers of attention and GELU feed-forward, mean pooling and unit
  length.
- `kernel.js` is a WebAssembly module whose bytes are written by hand. It runs `y = x·Wᵀ + b` four floats at a time
  (SIMD), and the encoder uses it for both the linear layers and attention.

Checked against the published `intfloat/multilingual-e5-small` and the reference libraries (transformers 5.26,
PyTorch 2.15), on 14 texts: Korean, English, full-width forms, emoji, combining marks, and a passage of 184 tokens.

| | Token ids | Cosine to the reference vectors | File |
|---|---|---|---|
| As published (32-bit) | all equal | 1.000000 | 471 MB |
| `compactFile()` (8-bit, a scale a row) | all equal | ≥ 0.99966 | 119 MB |

Speed in Node 26 on an Apple M-series CPU, one thread:

| | 13 tokens | 184 tokens |
|---|---|---|
| JavaScript only | 197 ms | 2,915 ms |
| With the WebAssembly kernel | 27 ms | 338 ms |

`fixtures/model/e5-reference.json` holds the reference ids and vectors; `tools/model/reference.py` remakes it offline.
The model test runs when `FUZZYDOCS_MODEL` names the model's folder.

## The model in the page

Settings › Embedding model opens the model's folder on the PC (`model.safetensors`, or the 8-bit file the page saves, with
`tokenizer.json` and `config.json`). The model runs in a worker of its own (`src/page/infrastructure/model/runner.js`), started
from the page's worker script, so the page never waits on it:

- **The folder is embedded in the background**, a document at a time (its first 64 passages, 8 to a message), with
  the progress in the top bar (*Model: 120/480*). Each document's vectors are kept in this browser with the folder
  (IndexedDB, by the model and the file's read key), so after a reload, the model picked again embeds nothing anew.
- **Ask fuses three rankings**: the words' search, meaning by LSA, and the model's (a document by its nearest
  passage, only those within 0.06 of the best and at 0.8 at least, since the model ranks every document however
  unlike). The question is embedded in the worker first.
- **The weights can be saved at 8 bits**, a quarter of the size, to be picked faster next time.
- The model is picked again each session: its weights are not kept in the browser.

**Measured** (`FUZZYDOCS_MODEL=… node tests/eval/embedding.mjs`, the meaning evaluation set, 480 documents, 48
questions, R-precision):

| | R-precision |
|---|---|
| words (BM25) | 0.486 |
| meaning (LSA, the dictionary folded in) | 0.780 |
| the model alone, near the best | 0.737 |
| **words + LSA + model (Ask with a model)** | **0.871** |

The set's documents are topic words, not sentences, which likely understates the model. Embedding takes about 0.2 s
a passage of 60 words in Node on one thread with the WebAssembly kernel; a folder of 11 documents (the sample folder
since removed) was embedded in 2.5 s in Chromium, and its kept vectors were read back in 0.3 s.

## Decisions

- No model is shipped in the page.
- An embedding model runs from a file on the PC (#60). `intfloat/multilingual-e5-small` was chosen on 2026-12-05. With
  one picked, Ask fuses it with the words and LSA: measured better (0.871 against 0.780).
- Network use is opt-in, one provider at a time, shown while on.
