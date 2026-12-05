// SPDX-License-Identifier: Apache-2.0
// A BERT-style encoder run by the page's own code, for sentence embeddings (multilingual-e5): token, position and type
// embeddings summed and normalized; then each layer's self-attention (heads of hidden/heads dimensions, softmax of
// scaled dot products) and its feed-forward part (GELU, the exact one with erf), each added back and normalized; then
// the mean of the tokens' last states, scaled to unit length.
//
// Weights come as the model's tensors, in 32-bit floats or in 8-bit integers with a scale for each row (`quantize`,
// which makes the file a quarter of the size). Linear layers' weights are kept as floats once loaded, for speed; the
// word embeddings, the largest part, stay 8-bit and are scaled as each token is looked up.
//
// The linear layers run in the WebAssembly SIMD kernel (kernel.js) where there is one: their weights and the work
// arrays then live in the kernel's memory. Else the same arithmetic runs in JavaScript.

import { makeKernel } from "./kernel.js";

/** erf, to within 1.2e-7 (Numerical Recipes' erfc, by Chebyshev fitting). */
function erf(x) {
  const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? 1 - r : r - 1;
}

/** The 2-D weights worth storing as 8-bit integers: the embeddings and the linear layers. */
const QUANTIZED = /(word_embeddings|position_embeddings|query|key|value|dense)\.weight$/;

/**
 * The model's tensors with the large weights as 8-bit integers, a scale a row (`name` → `name` I8 and `name.scale`
 * F32); what the encoder does not use (the pooler, position ids) is left out.
 * @param {Map<string, import("./safetensors.js").Tensor>} tensors
 */
export function quantize(tensors) {
  const out = new Map();
  for (const [name, t] of tensors) {
    if (name.startsWith("pooler.") || name.endsWith("position_ids")) continue;
    if (t.dtype !== "F32" || t.shape.length !== 2 || !QUANTIZED.test(name)) { out.set(name, t); continue; }
    const [rows, cols] = t.shape, q = new Int8Array(rows * cols), scale = new Float32Array(rows);
    for (let r = 0; r < rows; r++) {
      let max = 0;
      for (let c = 0; c < cols; c++) max = Math.max(max, Math.abs(t.data[r * cols + c]));
      const s = max / 127 || 1;
      scale[r] = s;
      for (let c = 0; c < cols; c++) q[r * cols + c] = Math.round(t.data[r * cols + c] / s);
    }
    out.set(name, { dtype: "I8", shape: t.shape, data: q });
    out.set(name + ".scale", { dtype: "F32", shape: [rows], data: scale });
  }
  return out;
}

/**
 * @param {Map<string, import("./safetensors.js").Tensor>} tensors
 * @param {{ heads: number, eps?: number, maxLength?: number, kernel?: boolean }} config `kernel: false` keeps to the
 *   JavaScript loop
 * @returns {{ hidden: number, layers: number, fast: boolean, embed: (ids: number[]) => Float32Array }}
 */
export function encoderOf(tensors, config) {
  const get = (name) => {
    const t = tensors.get(name);
    if (!t) throw new Error("the model has no tensor " + name);
    return t;
  };
  /* a matrix as floats: an 8-bit one scaled back a row at a time */
  const floats = (name) => {
    const t = get(name);
    if (t.dtype === "F32") return t.data;
    const [rows, cols] = t.shape, s = get(name + ".scale").data, out = new Float32Array(rows * cols);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out[r * cols + c] = t.data[r * cols + c] * s[r];
    return out;
  };
  const word = get("embeddings.word_embeddings.weight"), H = word.shape[1];
  const wordScale = word.dtype === "I8" ? get("embeddings.word_embeddings.weight.scale").data : null;
  const pos = floats("embeddings.position_embeddings.weight"), type0 = get("embeddings.token_type_embeddings.weight").data.subarray(0, H);
  const lnE = [get("embeddings.LayerNorm.weight").data, get("embeddings.LayerNorm.bias").data];
  const layers = [];
  for (let l = 0; tensors.has(`encoder.layer.${l}.attention.self.query.weight`); l++) {
    const p = `encoder.layer.${l}.`;
    const lin = (n) => ({ w: floats(p + n + ".weight"), b: get(p + n + ".bias").data, out: get(p + n + ".weight").shape[0], in: get(p + n + ".weight").shape[1] });
    layers.push({
      q: lin("attention.self.query"), k: lin("attention.self.key"), v: lin("attention.self.value"), o: lin("attention.output.dense"),
      ln1: [get(p + "attention.output.LayerNorm.weight").data, get(p + "attention.output.LayerNorm.bias").data],
      i: lin("intermediate.dense"), f: lin("output.dense"),
      ln2: [get(p + "output.LayerNorm.weight").data, get(p + "output.LayerNorm.bias").data],
    });
  }
  const heads = config.heads, D = H / heads, eps = config.eps ?? 1e-12, maxLen = Math.min(config.maxLength || 512, pos.length / H);
  const inter0 = layers.length ? layers[0].i.out : 4 * H;

  /* the kernel's memory: every linear layer's weights and biases, then the work arrays, sized for the longest input */
  const all = layers.flatMap((L) => [L.q, L.k, L.v, L.o, L.i, L.f]);
  const kernel = config.kernel === false || !all.every((L) => L.in % 8 === 0) ? null : makeKernel();
  let at = 0;
  const place = (n) => { const off = at; at += n * 4; return off; };
  if (kernel) {
    for (const L of all) { L.wOff = place(L.w.length); L.bOff = place(L.b.length); }
  }
  const work = {}, padLen = Math.ceil(maxLen / 8) * 8;
  for (const [k, n] of [["qh", maxLen * D], ["kh", maxLen * D], ["vt", D * padLen], ["p", maxLen * padLen], ["ch", maxLen * D], ["zero", padLen], ["x", maxLen * H], ["q", maxLen * H], ["k", maxLen * H], ["v", maxLen * H], ["ctx", maxLen * H], ["att", maxLen * H], ["inter", maxLen * inter0], ["next", maxLen * H]]) work[k] = { off: kernel ? place(n) : 0, n };
  if (kernel) {
    const need = Math.ceil(at / 65536) - kernel.memory.buffer.byteLength / 65536;
    if (need > 0) kernel.memory.grow(need);
    const f = new Float32Array(kernel.memory.buffer);
    for (const L of all) { f.set(L.w, L.wOff / 4); f.set(L.b, L.bOff / 4); L.w = null; }
    for (const w of Object.values(work)) w.a = new Float32Array(kernel.memory.buffer, w.off, w.n);
  } else for (const w of Object.values(work)) w.a = new Float32Array(w.n);

  /* y = x·Wᵀ + b, for T rows of x (x and y work arrays) */
  const linear = (xw, T, L, yw) => {
    if (kernel) { kernel.linear(xw.off, T, L.in, L.wOff, L.out, L.bOff, yw.off); return yw.a; }
    const x = xw.a, y = yw.a;
    const { w, b, out, in: n } = L;
    for (let o = 0; o < out; o++) {
      const wo = o * n, bo = b[o];
      for (let t = 0; t < T; t++) {
        const xt = t * n;
        let s0 = 0, s1 = 0, s2 = 0, s3 = 0, i = 0;
        for (; i + 3 < n; i += 4) {
          s0 += x[xt + i] * w[wo + i];
          s1 += x[xt + i + 1] * w[wo + i + 1];
          s2 += x[xt + i + 2] * w[wo + i + 2];
          s3 += x[xt + i + 3] * w[wo + i + 3];
        }
        for (; i < n; i++) s0 += x[xt + i] * w[wo + i];
        y[t * out + o] = s0 + s1 + s2 + s3 + bo;
      }
    }
    return y;
  };
  /* x = LayerNorm(x + r), in place, a row at a time */
  const addNorm = (x, r, T, [g, b]) => {
    for (let t = 0; t < T; t++) {
      const at = t * H;
      let mean = 0;
      for (let i = 0; i < H; i++) { if (r) x[at + i] += r[at + i]; mean += x[at + i]; }
      mean /= H;
      let v = 0;
      for (let i = 0; i < H; i++) { const d = x[at + i] - mean; v += d * d; }
      const inv = 1 / Math.sqrt(v / H + eps);
      for (let i = 0; i < H; i++) x[at + i] = (x[at + i] - mean) * inv * g[i] + b[i];
    }
  };

  /* attention in the kernel, a head at a time: the head's queries and keys copied out, scores = Q·Kᵀ, a softmax a row
     (rows padded to a multiple of 8 with zeros), then context = P·V, V transposed so the kernel reads it by rows */
  const attendFast = (T, q, k, v, ctx) => {
    const Tp = Math.ceil(T / 8) * 8, qh = work.qh.a, kh = work.kh.a, vt = work.vt.a, p = work.p.a, ch = work.ch.a, scale = 1 / Math.sqrt(D);
    for (let h = 0; h < heads; h++) {
      const hd = h * D;
      for (let t = 0; t < T; t++) for (let d = 0; d < D; d++) { qh[t * D + d] = q[t * H + hd + d] * scale; kh[t * D + d] = k[t * H + hd + d]; }
      vt.fill(0, 0, D * Tp);
      for (let t = 0; t < T; t++) for (let d = 0; d < D; d++) vt[d * Tp + t] = v[t * H + hd + d];
      /* scores land T apart; spread to Tp apart from the last row back, so a row's padding is zero */
      kernel.linear(work.qh.off, T, D, work.kh.off, T, work.zero.off, work.p.off);
      for (let i = T - 1; i >= 0; i--) {
        let max = -Infinity;
        for (let j = 0; j < T; j++) if (p[i * T + j] > max) max = p[i * T + j];
        let sum = 0;
        for (let j = T - 1; j >= 0; j--) { const e = Math.exp(p[i * T + j] - max); p[i * Tp + j] = e; sum += e; }
        const inv = 1 / sum;
        for (let j = 0; j < T; j++) p[i * Tp + j] *= inv;
        for (let j = T; j < Tp; j++) p[i * Tp + j] = 0;
      }
      kernel.linear(work.p.off, T, Tp, work.vt.off, D, work.zero.off, work.ch.off);
      for (let t = 0; t < T; t++) for (let d = 0; d < D; d++) ctx[t * H + hd + d] = ch[t * D + d];
    }
  };

  return {
    hidden: H,
    layers: layers.length,
    /** Whether the WebAssembly kernel runs the linear layers. */
    fast: !!kernel,
    embed(input) {
      const ids = input.length > maxLen ? [...input.slice(0, maxLen - 1), input[input.length - 1]] : input;
      const T = ids.length;
      let xw = work.x, nw = work.next;
      let x = xw.a;
      for (let t = 0; t < T; t++) {
        const id = ids[t], at = t * H, s = wordScale ? wordScale[id] : 1;
        for (let i = 0; i < H; i++) x[at + i] = word.data[id * H + i] * s + pos[t * H + i] + type0[i];
      }
      addNorm(x, null, T, lnE);
      const q = work.q.a, k = work.k.a, v = work.v.a, ctx = work.ctx.a, att = work.att.a;
      const scores = new Float32Array(T), scale = 1 / Math.sqrt(D);
      for (const L of layers) {
        linear(xw, T, L.q, work.q);
        linear(xw, T, L.k, work.k);
        linear(xw, T, L.v, work.v);
        if (kernel) attendFast(T, q, k, v, ctx);
        else {
          for (let h = 0; h < heads; h++) {
            const hd = h * D;
            for (let i = 0; i < T; i++) {
              let max = -Infinity;
              for (let j = 0; j < T; j++) {
                let s = 0;
                for (let d = 0; d < D; d++) s += q[i * H + hd + d] * k[j * H + hd + d];
                scores[j] = s * scale;
                if (scores[j] > max) max = scores[j];
              }
              let sum = 0;
              for (let j = 0; j < T; j++) { scores[j] = Math.exp(scores[j] - max); sum += scores[j]; }
              for (let d = 0; d < D; d++) {
                let s = 0;
                for (let j = 0; j < T; j++) s += scores[j] * v[j * H + hd + d];
                ctx[i * H + hd + d] = s / sum;
              }
            }
          }
        }
        linear(work.ctx, T, L.o, work.att);
        addNorm(att, x, T, L.ln1);
        const inter = linear(work.att, T, L.i, work.inter);
        for (let i = 0, n = T * L.i.out; i < n; i++) inter[i] = 0.5 * inter[i] * (1 + erf(inter[i] * Math.SQRT1_2));
        const next = linear(work.inter, T, L.f, nw);
        addNorm(next, att, T, L.ln2);
        [xw, nw] = [nw, xw];
        x = xw.a;
      }
      const out = new Float32Array(H);
      for (let t = 0; t < T; t++) for (let i = 0; i < H; i++) out[i] += x[t * H + i];
      let norm = 0;
      for (let i = 0; i < H; i++) norm += out[i] * out[i];
      norm = Math.sqrt(norm) || 1;
      for (let i = 0; i < H; i++) out[i] /= norm;
      return out;
    },
  };
}
