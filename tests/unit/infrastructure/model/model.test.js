// SPDX-License-Identifier: Apache-2.0
// The model runtime: safetensors read and written; the Unigram tokenizer's best path, unknowns, whitespace and template;
// the WebAssembly kernel against plain arithmetic; the encoder the same with and without the kernel, and with 8-bit
// weights; and, when FUZZYDOCS_MODEL names a folder holding multilingual-e5-small, the real tokenizer and encoder
// against the reference library's ids and vectors (fixtures/model/e5-reference.json).
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { encoderOf, kernelBytes, loadModel, makeKernel, quantize, readSafetensors, tokenizerOf, writeSafetensors } from "../../../../src/page/infrastructure/model/index.js";

/* a deterministic source of numbers */
const rng = (seed) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
const f32 = (shape, r, k = 0.2) => ({ dtype: "F32", shape, data: Float32Array.from({ length: shape.reduce((a, b) => a * b, 1) }, () => r() * k) });

/** A tiny BERT: vocabulary 20, hidden 16, 2 heads, 2 layers, feed-forward 32. */
function tinyModel() {
  const r = rng(7), t = new Map(), H = 16;
  t.set("embeddings.word_embeddings.weight", f32([20, H], r, 1));
  t.set("embeddings.position_embeddings.weight", f32([32, H], r, 0.5));
  t.set("embeddings.token_type_embeddings.weight", f32([2, H], r, 0.5));
  t.set("embeddings.LayerNorm.weight", { dtype: "F32", shape: [H], data: new Float32Array(H).fill(1) });
  t.set("embeddings.LayerNorm.bias", f32([H], r));
  for (let l = 0; l < 2; l++) {
    const p = `encoder.layer.${l}.`;
    for (const n of ["attention.self.query", "attention.self.key", "attention.self.value", "attention.output.dense"]) { t.set(p + n + ".weight", f32([H, H], r, 0.6)); t.set(p + n + ".bias", f32([H], r)); }
    t.set(p + "intermediate.dense.weight", f32([32, H], r, 0.6)); t.set(p + "intermediate.dense.bias", f32([32], r));
    t.set(p + "output.dense.weight", f32([H, 32], r, 0.4)); t.set(p + "output.dense.bias", f32([H], r));
    for (const n of ["attention.output.LayerNorm", "output.LayerNorm"]) { t.set(p + n + ".weight", { dtype: "F32", shape: [H], data: new Float32Array(H).fill(1) }); t.set(p + n + ".bias", f32([H], r)); }
  }
  t.set("pooler.dense.weight", f32([H, H], r));
  return t;
}
const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

test("safetensors: tensors written are read back as they were, the data on an 8-byte boundary", () => {
  const t = new Map([["a", { dtype: "F32", shape: [2, 3], data: Float32Array.of(1, 2, 3, 4, 5, 6.5) }], ["b", { dtype: "I8", shape: [3], data: Int8Array.of(-1, 0, 127) }]]);
  const bytes = writeSafetensors(t, { note: "x" });
  const n = Number(new DataView(bytes.buffer).getBigUint64(0, true));
  assert.equal((8 + n) % 8, 0);
  const back = readSafetensors(bytes.buffer);
  assert.deepEqual([...back.tensors.get("a").data], [1, 2, 3, 4, 5, 6.5]);
  assert.deepEqual(back.tensors.get("a").shape, [2, 3]);
  assert.deepEqual([...back.tensors.get("b").data], [-1, 0, 127]);
  assert.equal(back.metadata.note, "x");
  assert.throws(() => readSafetensors(new ArrayBuffer(4)), /too short/);
});

test("tokenizer: the best path through the pieces, unknowns fused, whitespace split, <s> … </s>, cut to length", () => {
  const vocab = [["<s>", 0], ["<pad>", 0], ["</s>", 0], ["<unk>", 0], ["▁", -3], ["▁매출", -2], ["매출", -4], ["▁보고", -3], ["서", -3], ["▁보고서", -2.5], ["▁a", -2], ["b", -2], ["▁ab", -5]];
  const tok = tokenizerOf({ normalizer: { type: "Replace", pattern: { Regex: " {2,}" }, content: " " }, pre_tokenizer: { type: "Metaspace", replacement: "▁" }, model: { type: "Unigram", unk_id: 3, vocab }, added_tokens: [{ id: 0, content: "<s>" }, { id: 2, content: "</s>" }] });
  /* ▁보고서 (-2.5) beats ▁보고 + 서 (-6); ▁a + b (-4) beats ▁ab (-5) */
  assert.deepEqual(tok.encode("매출 보고서"), [0, 5, 9, 2]);
  assert.deepEqual(tok.encode("ab"), [0, 10, 11, 2]);
  /* spaces around and between words make no piece of their own */
  assert.deepEqual(tok.encode("  매출   보고서  "), [0, 5, 9, 2]);
  /* characters no piece covers: one unknown for the run */
  assert.deepEqual(tok.encode("a漢字"), [0, 10, 3, 2]);
  assert.deepEqual(tok.encode("매출 매출 매출", 4), [0, 5, 5, 2]);
  assert.deepEqual(tok.encode(""), [0, 2]);
});

test("kernel: the WebAssembly bytes validate, and y = x·Wᵀ + b matches plain arithmetic", () => {
  assert.ok(WebAssembly.validate(kernelBytes()));
  const k = makeKernel();
  assert.ok(k, "WebAssembly SIMD where node runs");
  const T = 5, n = 24, out = 7, r = rng(3);
  k.memory.grow(1);
  const f = new Float32Array(k.memory.buffer), X = 0, W = T * n, B = W + out * n, Y = B + out;
  for (let i = 0; i < Y; i++) f[i] = r();
  k.linear(X * 4, T, n, W * 4, out, B * 4, Y * 4);
  for (let t = 0; t < T; t++) for (let o = 0; o < out; o++) {
    let s = f[B + o];
    for (let i = 0; i < n; i++) s += f[X + t * n + i] * f[W + o * n + i];
    assert.ok(Math.abs(s - f[Y + t * out + o]) < 1e-5);
  }
});

test("encoder: the same unit vector with the kernel and without; near it with 8-bit weights", () => {
  const t = tinyModel(), ids = [0, 5, 7, 9, 11, 13, 2];
  const slow = encoderOf(t, { heads: 2, kernel: false }), fast = encoderOf(t, { heads: 2 });
  assert.equal(slow.fast, false);
  assert.equal(fast.fast, true);
  const a = slow.embed(ids), b = fast.embed(ids);
  assert.ok(Math.abs(Math.hypot(...a) - 1) < 1e-5);
  assert.ok(cos(a, b) > 0.99999, String(cos(a, b)));
  /* longer than the positions: cut, its last token kept */
  assert.equal(fast.embed(Array.from({ length: 40 }, (_v, i) => i % 20)).length, 16);
  const q = quantize(t);
  assert.equal(q.get("embeddings.word_embeddings.weight").dtype, "I8");
  assert.ok(!q.has("pooler.dense.weight"));
  const c = encoderOf(readSafetensors(writeSafetensors(q).buffer).tensors, { heads: 2 }).embed(ids);
  assert.ok(cos(a, c) > 0.995, String(cos(a, c)));
});

const real = process.env.FUZZYDOCS_MODEL;
test("multilingual-e5-small: the reference library's token ids and vectors (FUZZYDOCS_MODEL)", { skip: !real || !existsSync(path.join(real || "", "model.safetensors")) ? "set FUZZYDOCS_MODEL to the model's folder" : false }, () => {
  const ref = JSON.parse(readFileSync(new URL("../../../../fixtures/model/e5-reference.json", import.meta.url), "utf8"));
  const file = readFileSync(path.join(real, "model.safetensors"));
  const m = loadModel({ weights: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), tokenizer: JSON.parse(readFileSync(path.join(real, "tokenizer.json"), "utf8")), config: JSON.parse(readFileSync(path.join(real, "config.json"), "utf8")) });
  const tok = tokenizerOf(JSON.parse(readFileSync(path.join(real, "tokenizer.json"), "utf8")));
  for (const c of ref.cases) {
    assert.deepEqual(tok.encode(c.text), c.ids, c.text);
    const role = c.text.startsWith("query: ") ? "query" : "passage";
    assert.ok(cos(m.embed(c.text.slice(role.length + 2), role), c.vector) > 0.9999, c.text);
  }
  const small = loadModel({ weights: m.compactFile().buffer, tokenizer: JSON.parse(readFileSync(path.join(real, "tokenizer.json"), "utf8")) });
  assert.ok(small.compact);
  for (const c of ref.cases) {
    const role = c.text.startsWith("query: ") ? "query" : "passage";
    assert.ok(cos(small.embed(c.text.slice(role.length + 2), role), c.vector) > 0.999, c.text);
  }
});
