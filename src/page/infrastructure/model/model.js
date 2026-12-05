// SPDX-License-Identifier: Apache-2.0
// A sentence-embedding model from the files kept on the PC: its weights (model.safetensors, in 32-bit floats as
// published, or 8-bit as `compact` writes them), its tokenizer.json and its config.json. `embed(text, role)` gives a
// unit vector; e5 models are told what a text is by a prefix, "query: " for what is asked and "passage: " for what is
// searched.

import { encoderOf, quantize } from "./encoder.js";
import { readSafetensors, writeSafetensors } from "./safetensors.js";
import { tokenizerOf } from "./tokenizer.js";

const ROLE_PREFIX = { query: "query: ", passage: "passage: " };

/**
 * @param {{ weights: ArrayBuffer, tokenizer: any, config?: any, kernel?: boolean }} files the tokenizer and config as
 *   parsed JSON; a compact file carries its config in its metadata
 */
export function loadModel(files) {
  const { tensors, metadata } = readSafetensors(files.weights);
  const cfg = files.config || {};
  const heads = Number(cfg.num_attention_heads || metadata.heads);
  if (!heads) throw new Error("the model's config.json (num_attention_heads) is needed");
  const eps = Number(cfg.layer_norm_eps || metadata.eps || 1e-12), maxLength = Number(cfg.max_position_embeddings || metadata.maxLength || 512);
  const tok = tokenizerOf(files.tokenizer);
  const enc = encoderOf(tensors, { heads, eps, maxLength, kernel: files.kernel });
  return {
    dims: enc.hidden,
    fast: enc.fast,
    compact: tensors.has("embeddings.word_embeddings.weight.scale"),
    /** Tokens a text makes, its prefix included. */
    tokens: (text, role = "passage") => tok.encode((ROLE_PREFIX[role] || "") + text, maxLength).length,
    /** @param {string} text @param {"query" | "passage"} [role] */
    embed: (text, role = "passage") => enc.embed(tok.encode((ROLE_PREFIX[role] || "") + text, maxLength)),
    /** The weights as an 8-bit safetensors file, a quarter of the size, its config in its metadata. */
    compactFile: () => writeSafetensors(quantize(tensors), { heads: String(heads), eps: String(eps), maxLength: String(maxLength), format: "fuzzydocs-int8" }),
  };
}
