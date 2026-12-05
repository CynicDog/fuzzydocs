// SPDX-License-Identifier: Apache-2.0
// A tokenizer read from a model's tokenizer.json, as the Hugging Face tokenizers library runs it, for the SentencePiece
// Unigram tokenizers of XLM-RoBERTa and the models built on it (multilingual-e5). The steps:
// - Normalize: SentencePiece's precompiled character map, a double-array trie (darts-clone) over UTF-8 bytes whose
//   values point into a table of replacement strings, applied a grapheme at a time (a character at a time when the
//   grapheme is long or not in the map); then runs of spaces become one.
// - Pre-tokenize: the text is split at whitespace, and each word gets a "▁" in front (Metaspace), as SentencePiece
//   itself does and the transformers library does for these models; tokenizer.json alone would keep a lone "▁" for a
//   trailing space, which the model never saw in training.
// - Unigram: each piece cut into the vocabulary's pieces with the highest total log-probability (Viterbi). A character
//   no piece covers is unknown, at the lowest score less 10; unknown characters in a row become one unknown token.
// - Template: <s> … </s>, cut to the model's length.

const UNK_PENALTY = 10;

/** The precompiled character map: `normalize(text)`. */
function charsmapOf(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const trieSize = dv.getUint32(0, true);
  const units = new Uint32Array(trieSize / 4);
  for (let i = 0; i < units.length; i++) units[i] = dv.getUint32(4 + i * 4, true);
  const table = bytes.subarray(4 + trieSize);
  const offset = (u) => (u >>> 10) << ((u & (1 << 9)) >>> 6);
  const label = (u) => u & 0x800000ff;
  const hasLeaf = (u) => ((u >>> 8) & 1) === 1;
  const value = (u) => u & 0x7fffffff;
  const enc = new TextEncoder(), dec = new TextDecoder();
  /* the first entry whose key is a prefix of `key`, as the reference takes it */
  const transform = (key) => {
    let pos = offset(units[0]);
    for (const c of key) {
      if (c === 0) break;
      pos ^= c;
      const u = units[pos];
      if (u === undefined || label(u) !== c) return null;
      pos ^= offset(u);
      if (hasLeaf(u)) {
        const at = value(units[pos]);
        let end = at;
        while (end < table.length && table[end] !== 0) end++;
        return dec.decode(table.subarray(at, end));
      }
    }
    return null;
  };
  const graphemes = new Intl.Segmenter("und", { granularity: "grapheme" });
  return {
    normalize(text) {
      let out = "";
      for (const { segment } of graphemes.segment(text)) {
        const b = enc.encode(segment);
        if (b.length < 6) {
          const n = transform(b);
          if (n !== null) { out += n; continue; }
        }
        for (const ch of segment) {
          const n = transform(enc.encode(ch));
          out += n !== null ? n : ch;
        }
      }
      return out;
    },
  };
}

const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/**
 * A tokenizer from the parsed tokenizer.json.
 * @param {any} spec
 * @returns {{ encode: (text: string, maxLength?: number) => number[], size: number }}
 */
export function tokenizerOf(spec) {
  const m = spec.model;
  if (!m || m.type !== "Unigram") throw new Error("tokenizer.json: only a Unigram model is read here, not " + (m && m.type));
  const norms = spec.normalizer ? (spec.normalizer.type === "Sequence" ? spec.normalizer.normalizers : [spec.normalizer]) : [];
  const steps = norms.map((n) => {
    if (n.type === "Precompiled") { const map = charsmapOf(fromBase64(n.precompiled_charsmap)); return (t) => map.normalize(t); }
    if (n.type === "Replace" && n.pattern && n.pattern.Regex) { const re = new RegExp(n.pattern.Regex, "gu"); return (t) => t.replace(re, n.content); }
    if (n.type === "Replace" && n.pattern && n.pattern.String !== undefined) return (t) => t.split(n.pattern.String).join(n.content);
    if (n.type === "NFKC") return (t) => t.normalize("NFKC");
    throw new Error("tokenizer.json: a normalizer not read here: " + n.type);
  });
  const pre = spec.pre_tokenizer || {};
  const mark = pre.replacement || "▁";
  const ids = new Map(), scores = new Float64Array(m.vocab.length);
  let maxLen = 1, minScore = Infinity;
  m.vocab.forEach(([piece, score], id) => {
    if (!ids.has(piece)) ids.set(piece, id);
    scores[id] = score;
    maxLen = Math.max(maxLen, [...piece].length);
    if (score < minScore) minScore = score;
  });
  const unk = m.unk_id ?? 3, unkScore = minScore - UNK_PENALTY;
  const special = (name, fallback) => { const t = (spec.added_tokens || []).find((x) => x.content === name); return t ? t.id : fallback; };
  const bos = special("<s>", 0), eos = special("</s>", 2);

  /** One pre-token cut into pieces, best path first (Viterbi), unknowns in a row fused. */
  const pieces = (word, out) => {
    const cs = [...word], n = cs.length;
    const best = new Float64Array(n + 1).fill(-Infinity), from = new Int32Array(n + 1).fill(-1), idAt = new Int32Array(n + 1).fill(-1);
    best[0] = 0;
    for (let s = 0; s < n; s++) {
      if (best[s] === -Infinity) continue;
      let single = false, key = "";
      for (let len = 1; len <= maxLen && s + len <= n; len++) {
        key += cs[s + len - 1];
        const id = ids.get(key);
        if (id === undefined) continue;
        if (len === 1) single = true;
        const sc = best[s] + scores[id];
        if (from[s + len] < 0 || sc > best[s + len]) { best[s + len] = sc; from[s + len] = s; idAt[s + len] = id; }
      }
      if (!single) {
        const sc = best[s] + unkScore;
        if (from[s + 1] < 0 || sc > best[s + 1]) { best[s + 1] = sc; from[s + 1] = s; idAt[s + 1] = unk; }
      }
    }
    const path = [];
    for (let e = n; e > 0; e = from[e]) {
      const id = idAt[e];
      if (id === unk && path.length && path[path.length - 1] === unk) continue;
      path.push(id);
    }
    for (let k = path.length - 1; k >= 0; k--) out.push(path[k]);
  };

  return {
    size: m.vocab.length,
    encode(text, maxLength = 512) {
      let t = String(text);
      for (const step of steps) t = step(t);
      const out = [];
      for (const w of t.split(/\s+/)) {
        if (!w) continue;
        /* a "▁" in the text itself also starts a piece */
        let word = "";
        for (const ch of w.startsWith(mark) ? w : mark + w) {
          if (ch === mark && word) { pieces(word, out); word = ""; }
          word += ch;
        }
        if (word) pieces(word, out);
      }
      return [bos, ...out.slice(0, Math.max(0, maxLength - 2)), eos];
    },
  };
}
