// SPDX-License-Identifier: Apache-2.0
// The encoder's one hot loop, y = x·Wᵀ + b, as a WebAssembly function using 128-bit SIMD: four floats a step, two
// accumulators. The module's bytes are written here by hand (no compiler, no toolchain): a type, a memory the module
// exports, the function, and its code. Where WebAssembly SIMD is missing (or a row's length is not a multiple of 8),
// the encoder keeps its JavaScript loop.

/** The module's bytes. */
export function kernelBytes() {
  /* the helpers stay inside: the page's modules share one scope, and these short names would collide */
  /* unsigned and signed LEB128 */
  const uleb = (n) => { const out = []; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b); } while (n); return out; };
  const sleb = (n) => { const out = []; for (;;) { const b = n & 0x7f; n >>= 7; if ((n === 0 && !(b & 0x40)) || (n === -1 && b & 0x40)) { out.push(b); return out; } out.push(b | 0x80); } };
  const section = (id, body) => [id, ...uleb(body.length), ...body];
  const vec = (items) => [...uleb(items.length), ...items.flat()];
  const name = (s) => vec([...new TextEncoder().encode(s)].map((b) => [b]));

  /* the opcodes used */
  const I32 = 0x7f, V128 = 0x7b;
  const get = (i) => [0x20, ...uleb(i)], set = (i) => [0x21, ...uleb(i)], tee = (i) => [0x22, ...uleb(i)];
  const i32 = (n) => [0x41, ...sleb(n)];
  const add = [0x6a], mul = [0x6c], ltu = [0x49];
  const simd = (op) => [0xfd, ...uleb(op)];
  const v128load = (offset) => [...simd(0), 4, ...uleb(offset)];
  const f32x4add = simd(228), f32x4mul = simd(230), lane = (k) => [...simd(31), k];
  const f32add = [0x92], f32load = [0x2a, 2, 0], f32store = [0x38, 2, 0];
  const v128zero = [...simd(12), ...new Array(16).fill(0)];
  const loop = (body) => [0x03, 0x40, ...body, 0x0b];

  /* params: 0 x, 1 T, 2 n, 3 w, 4 out, 5 b, 6 y (byte addresses and counts); locals: 7 o, 8 t, 9 i, 10 wo, 11 xt, 12 n4,
     13 acc0, 14 acc1 */
  function linearBody() {
    const [X, T, N, W, OUT, B, Y, O, TT, I, WO, XT, N4, A0, A1] = [...Array(15).keys()];
    const code = [
      ...i32(0), ...set(O),
      ...get(N), ...i32(4), ...mul, ...set(N4),
      ...loop([
        ...get(W), ...get(O), ...get(N4), ...mul, ...add, ...set(WO),
        ...i32(0), ...set(TT),
        ...loop([
          ...get(X), ...get(TT), ...get(N4), ...mul, ...add, ...set(XT),
          ...v128zero, ...set(A0), ...v128zero, ...set(A1),
          ...i32(0), ...set(I),
          ...loop([
            /* acc0 += x[i..i+4] * w[i..i+4]; acc1 += x[i+4..i+8] * w[i+4..i+8] */
            ...get(A0), ...get(XT), ...get(I), ...add, ...v128load(0), ...get(WO), ...get(I), ...add, ...v128load(0), ...f32x4mul, ...f32x4add, ...set(A0),
            ...get(A1), ...get(XT), ...get(I), ...add, ...v128load(16), ...get(WO), ...get(I), ...add, ...v128load(16), ...f32x4mul, ...f32x4add, ...set(A1),
            ...get(I), ...i32(32), ...add, ...tee(I), ...get(N4), ...ltu, 0x0d, 0,
          ]),
          /* y[t*out + o] = sum of the lanes + b[o] */
          ...get(Y), ...get(TT), ...get(OUT), ...mul, ...get(O), ...add, ...i32(4), ...mul, ...add,
          ...get(A0), ...get(A1), ...f32x4add, ...tee(A0), ...lane(0), ...get(A0), ...lane(1), ...f32add, ...get(A0), ...lane(2), ...f32add, ...get(A0), ...lane(3), ...f32add,
          ...get(B), ...get(O), ...i32(4), ...mul, ...add, ...f32load, ...f32add,
          ...f32store,
          ...get(TT), ...i32(1), ...add, ...tee(TT), ...get(T), ...ltu, 0x0d, 0,
        ]),
        ...get(O), ...i32(1), ...add, ...tee(O), ...get(OUT), ...ltu, 0x0d, 0,
      ]),
    ];
    const locals = vec([[6, I32], [2, V128]].map(([k, t]) => [...uleb(k), t]));
    const body = [...locals, ...code, 0x0b];
    return [...uleb(body.length), ...body];
  }

  return new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...section(1, vec([[0x60, ...vec([I32, I32, I32, I32, I32, I32, I32].map((t) => [t])), 0]])),
    ...section(3, vec([[0]])),
    ...section(5, vec([[0x00, 1]])),
    ...section(7, vec([[...name("linear"), 0x00, 0], [...name("memory"), 0x02, 0]])),
    ...section(10, vec([linearBody()])),
  ]);
}

/**
 * The kernel, with a memory to hold the weights and the work, or null where WebAssembly SIMD is missing.
 * @returns {{ memory: WebAssembly.Memory, linear: (x: number, T: number, n: number, w: number, out: number, b: number, y: number) => void } | null}
 */
export function makeKernel() {
  try {
    if (typeof WebAssembly !== "object") return null;
    const bytes = kernelBytes();
    if (!WebAssembly.validate(bytes)) return null;
    const { exports } = new WebAssembly.Instance(new WebAssembly.Module(bytes));
    return { memory: /** @type {WebAssembly.Memory} */ (exports.memory), linear: /** @type {any} */ (exports.linear) };
  } catch (_e) {
    return null;
  }
}
