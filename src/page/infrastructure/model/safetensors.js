// SPDX-License-Identifier: Apache-2.0
// The safetensors file format, read and written: an 8-byte little-endian header length, a JSON header naming each
// tensor's dtype, shape and byte range, then the tensors' bytes. Read, each tensor is a typed array over the file's own
// bytes where its alignment allows (no copy), else a copy. Written, the header is padded with spaces so the data starts
// on an 8-byte boundary, as the reference writer does.

const SAFE_TYPES = { F32: Float32Array, F16: Uint16Array, I8: Int8Array, U8: Uint8Array, I32: Int32Array, I64: BigInt64Array };

/**
 * @typedef {{ dtype: string, shape: number[], data: Float32Array | Uint16Array | Int8Array | Uint8Array | Int32Array | BigInt64Array }} Tensor
 */

/**
 * @param {ArrayBuffer} buffer
 * @returns {{ tensors: Map<string, Tensor>, metadata: Record<string, string> }}
 */
export function readSafetensors(buffer) {
  if (buffer.byteLength < 8) throw new Error("not a safetensors file: too short");
  const view = new DataView(buffer);
  const n = Number(view.getBigUint64(0, true));
  if (n <= 0 || 8 + n > buffer.byteLength) throw new Error("not a safetensors file: bad header length");
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, n)));
  const base = 8 + n, tensors = new Map();
  for (const [name, t] of Object.entries(header)) {
    if (name === "__metadata__") continue;
    const Type = SAFE_TYPES[t.dtype];
    if (!Type) throw new Error("tensor " + name + " has a dtype not read here: " + t.dtype);
    const [a, b] = t.data_offsets, count = (b - a) / Type.BYTES_PER_ELEMENT;
    if (t.shape.reduce((x, y) => x * y, 1) !== count) throw new Error("tensor " + name + ": shape and size disagree");
    const at = base + a;
    const data = at % Type.BYTES_PER_ELEMENT === 0 ? new Type(buffer, at, count) : new Type(buffer.slice(at, base + b));
    tensors.set(name, { dtype: t.dtype, shape: t.shape, data });
  }
  return { tensors, metadata: header.__metadata__ || {} };
}

/**
 * @param {Map<string, Tensor>} tensors
 * @param {Record<string, string>} [metadata]
 * @returns {Uint8Array}
 */
export function writeSafetensors(tensors, metadata = {}) {
  const header = { __metadata__: metadata };
  let at = 0;
  for (const [name, t] of tensors) {
    const size = t.data.byteLength;
    header[name] = { dtype: t.dtype, shape: t.shape, data_offsets: [at, at + size] };
    at += size;
  }
  let json = JSON.stringify(header);
  json += " ".repeat((8 - ((8 + new TextEncoder().encode(json).length) % 8)) % 8);
  const head = new TextEncoder().encode(json);
  const out = new Uint8Array(8 + head.length + at);
  new DataView(out.buffer).setBigUint64(0, BigInt(head.length), true);
  out.set(head, 8);
  let p = 8 + head.length;
  for (const t of tensors.values()) {
    out.set(new Uint8Array(t.data.buffer, t.data.byteOffset, t.data.byteLength), p);
    p += t.data.byteLength;
  }
  return out;
}
