// SPDX-License-Identifier: Apache-2.0
// The insurer corpus (fixtures/insurer: its drive and its docs) read with the page's own readers, in Node, as the
// suggestion evaluation's folder. Reading takes a minute, so what the readers give is kept in a cache file
// (build/eval/insurer-corpus.json, ignored by git) keyed by the files' paths, sizes and times; a rerun reads only that.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { Corpus } from "../../src/page/application/indexing/index.js";
import { readOne } from "../../src/page/infrastructure/workers/read-one.js";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const FOLDER = join(ROOT, "fixtures/insurer");
const CACHE = join(ROOT, "build/eval/insurer-corpus.json");

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/** The files of the insurer folder as the page would be given them, images left out (OCR is not run here), and the
 * test drive and the tests' glossary left out too: they are the browser tests' fixtures, not the insurer's corpus. */
function filesOf() {
  return walk(FOLDER).filter((p) => !/\.(png|jpe?g)$/i.test(p) && !/\/(world|testdrive)\//.test(p) && !/\/glossary\.test\.json$/.test(p)).sort();
}

/** Typed arrays and Maps do not survive JSON: what the readers give is plain, but kept safe. */
const plain = (_k, v) => (v instanceof Map ? Object.fromEntries(v) : ArrayBuffer.isView(v) ? Array.from(v) : v);

/**
 * The documents read, each with its terms, from the cache when it matches the files.
 * @param {{ log?: (s: string) => void }} [o]
 */
export async function readInsurer(o = {}) {
  const log = o.log || (() => {});
  const files = filesOf();
  const key = createHash("sha1").update(files.map((p) => { const s = statSync(p); return `${relative(FOLDER, p)}\u0001${s.size}\u0001${Math.round(s.mtimeMs)}`; }).join("\n")).digest("hex");
  if (existsSync(CACHE)) {
    const got = JSON.parse(readFileSync(CACHE, "utf8"));
    if (got.key === key) { log(`corpus: ${got.read.length} documents from the cache`); return got.read; }
  }
  const read = [];
  const t0 = Date.now();
  for (const p of files) {
    const st = statSync(p), bytes = readFileSync(p);
    try {
      const got = await readOne({ path: relative(FOLDER, p), name: p.slice(p.lastIndexOf("/") + 1), size: st.size, modified: st.mtimeMs, bytes });
      if (got) { delete got.doc.sqlSource; read.push(got); }
    } catch (_e) { /* a file the readers refuse is left out, as the page lists it unreadable */ }
  }
  log(`corpus: ${read.length} documents read in ${Math.round((Date.now() - t0) / 1000)} s`);
  mkdirSync(dirname(CACHE), { recursive: true });
  writeFileSync(CACHE, JSON.stringify({ key, read }, plain));
  return JSON.parse(JSON.stringify(read, plain));
}

/** A Corpus of the documents read, built as the page builds it (no edges needed: k 0). */
export async function corpusOf(read, terms = []) {
  const corpus = new Corpus();
  for (const r of read) corpus.add(structuredClone(r.doc), r.terms);
  corpus.setDictionary(terms);
  await corpus.build({ k: 0, min: 0.15 });
  return corpus;
}
