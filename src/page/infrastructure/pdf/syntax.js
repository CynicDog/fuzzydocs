// SPDX-License-Identifier: Apache-2.0
// The syntax of a PDF file (ISO 32000-1, section 7.3): numbers, names, strings (literal and hexadecimal), arrays,
// dictionaries, references, and streams; comments and white space skipped. A name is a JS string beginning with "/",
// a string its bytes (Uint8Array), a reference { ref: number }, a stream { dict, data }.

const isSpace = (c) => c === 0 || c === 9 || c === 10 || c === 12 || c === 13 || c === 32;
const isDelim = (c) => c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37;
const hexVal = (c) => (c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1);

/** Reads tokens and objects from `b`, from `pos`. */
export class PdfLexer {
  /**
   * @param {Uint8Array} b
   * @param {number} [pos]
   */
  constructor(b, pos = 0) {
    this.b = b;
    this.pos = pos;
  }

  skip() {
    const b = this.b;
    for (;;) {
      while (this.pos < b.length && isSpace(b[this.pos])) this.pos++;
      if (b[this.pos] !== 37) return;
      while (this.pos < b.length && b[this.pos] !== 10 && b[this.pos] !== 13) this.pos++;
    }
  }

  /** The next token: a number, a name ("/x"), a string (Uint8Array), "<<", ">>", "[", "]", "{", "}", or a keyword
   * as { kw }; null at the end. */
  token() {
    this.skip();
    const b = this.b;
    if (this.pos >= b.length) return null;
    const c = b[this.pos];
    if (c === 60 && b[this.pos + 1] === 60) { this.pos += 2; return "<<"; }
    if (c === 62 && b[this.pos + 1] === 62) { this.pos += 2; return ">>"; }
    if (c === 91 || c === 93 || c === 123 || c === 125) { this.pos++; return String.fromCharCode(c); }
    if (c === 47) {
      let s = "/";
      this.pos++;
      while (this.pos < b.length && !isSpace(b[this.pos]) && !isDelim(b[this.pos])) {
        if (b[this.pos] === 35 && hexVal(b[this.pos + 1]) >= 0 && hexVal(b[this.pos + 2]) >= 0) {
          s += String.fromCharCode(hexVal(b[this.pos + 1]) * 16 + hexVal(b[this.pos + 2]));
          this.pos += 3;
        } else s += String.fromCharCode(b[this.pos++]);
      }
      return s;
    }
    if (c === 40) return this.literal();
    if (c === 60) return this.hex();
    if ((c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46) {
      const start = this.pos;
      this.pos++;
      while (this.pos < b.length && ((b[this.pos] >= 48 && b[this.pos] <= 57) || b[this.pos] === 46)) this.pos++;
      const n = Number(String.fromCharCode(...b.subarray(start, this.pos)));
      return Number.isFinite(n) ? n : 0;
    }
    const start = this.pos;
    while (this.pos < b.length && !isSpace(b[this.pos]) && !isDelim(b[this.pos])) this.pos++;
    if (this.pos === start) { this.pos++; return { kw: String.fromCharCode(c) }; }
    return { kw: String.fromCharCode(...b.subarray(start, this.pos)) };
  }

  /** A literal string: balanced parentheses, backslash escapes, line endings as written. */
  literal() {
    const b = this.b, out = [];
    let depth = 1;
    this.pos++;
    while (this.pos < b.length) {
      let c = b[this.pos++];
      if (c === 92) {
        c = b[this.pos++];
        if (c === 110) out.push(10);
        else if (c === 114) out.push(13);
        else if (c === 116) out.push(9);
        else if (c === 98) out.push(8);
        else if (c === 102) out.push(12);
        else if (c === 13) { if (b[this.pos] === 10) this.pos++; }
        else if (c === 10) { /* a line continued */ }
        else if (c >= 48 && c <= 55) {
          let v = c - 48;
          for (let k = 0; k < 2 && b[this.pos] >= 48 && b[this.pos] <= 55; k++) v = v * 8 + (b[this.pos++] - 48);
          out.push(v & 255);
        } else out.push(c);
        continue;
      }
      if (c === 40) depth++;
      else if (c === 41 && --depth === 0) break;
      out.push(c);
    }
    return Uint8Array.from(out);
  }

  /** A hexadecimal string; an odd last digit is followed by 0. */
  hex() {
    const b = this.b, out = [];
    let hi = -1;
    this.pos++;
    while (this.pos < b.length && b[this.pos] !== 62) {
      const v = hexVal(b[this.pos++]);
      if (v < 0) continue;
      if (hi < 0) hi = v;
      else { out.push(hi * 16 + v); hi = -1; }
    }
    this.pos++;
    if (hi >= 0) out.push(hi * 16);
    return Uint8Array.from(out);
  }

  /** The next object, a reference read as one; a dictionary followed by `stream` read with its stream. */
  object() {
    const t = this.token();
    if (t === "<<") {
      const dict = {};
      for (;;) {
        const k = this.token();
        if (k === ">>" || k === null) break;
        if (typeof k !== "string" || k[0] !== "/") continue;
        dict[k.slice(1)] = this.object();
      }
      const save = this.pos;
      const next = this.token();
      if (next && next.kw === "stream") return { dict, data: this.stream(dict) };
      this.pos = save;
      return dict;
    }
    if (t === "[") {
      const arr = [];
      for (;;) {
        const save = this.pos;
        const k = this.token();
        if (k === "]" || k === null) break;
        this.pos = save;
        arr.push(this.object());
      }
      return arr;
    }
    if (typeof t === "number") {
      const save = this.pos;
      const g = this.token();
      if (typeof g === "number" && Number.isInteger(t) && Number.isInteger(g)) {
        const r = this.token();
        if (r && r.kw === "R") return { ref: t };
      }
      this.pos = save;
      return t;
    }
    if (t && t.kw) return t.kw === "true" ? true : t.kw === "false" ? false : t.kw === "null" ? null : t;
    return t;
  }

  /** A stream's bytes: its /Length when it is a number and ends there, else up to `endstream`. */
  stream(dict) {
    const b = this.b;
    if (b[this.pos] === 13) this.pos++;
    if (b[this.pos] === 10) this.pos++;
    const start = this.pos, len = dict.Length;
    if (typeof len === "number" && len >= 0 && start + len <= b.length && endsAt(b, start + len)) {
      this.pos = start + len;
    } else {
      let at = indexOf(b, ENDSTREAM, start);
      if (at < 0) at = b.length;
      let end = at;
      if (b[end - 1] === 10) end--;
      if (b[end - 1] === 13) end--;
      this.pos = at;
      return b.subarray(start, end);
    }
    const data = b.subarray(start, this.pos);
    const at = indexOf(b, ENDSTREAM, this.pos);
    if (at >= 0 && at - this.pos < 16) this.pos = at + ENDSTREAM.length;
    return data;
  }
}

const ENDSTREAM = [101, 110, 100, 115, 116, 114, 101, 97, 109];
function endsAt(b, at) {
  let p = at;
  while (p < b.length && isSpace(b[p])) p++;
  return ENDSTREAM.every((c, k) => b[p + k] === c);
}
/** Where `needle` (bytes) first occurs in `b` from `from`, or -1. */
export function indexOf(b, needle, from = 0) {
  const first = needle[0];
  outer: for (let i = b.indexOf(first, from); i >= 0 && i <= b.length - needle.length; i = b.indexOf(first, i + 1)) {
    for (let k = 1; k < needle.length; k++) if (b[i + k] !== needle[k]) continue outer;
    return i;
  }
  return -1;
}

/** A PDF text string as text: UTF-16BE with its mark, UTF-8 with its mark, else one byte a letter. */
export function textString(v) {
  if (!(v instanceof Uint8Array)) return typeof v === "string" ? v.replace(/^\//, "") : v == null ? "" : String(v);
  if (v[0] === 0xfe && v[1] === 0xff) {
    let s = "";
    for (let i = 2; i + 1 < v.length; i += 2) s += String.fromCharCode((v[i] << 8) | v[i + 1]);
    return s;
  }
  if (v[0] === 0xef && v[1] === 0xbb && v[2] === 0xbf) return new TextDecoder("utf-8").decode(v.subarray(3));
  return String.fromCharCode(...v);
}

/** A PDF date (D:YYYYMMDDHHmmSS...) as ISO text, or "". */
export function pdfDate(v) {
  const m = /D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?/.exec(textString(v));
  if (!m) return "";
  return `${m[1]}-${m[2] || "01"}-${m[3] || "01"}T${m[4] || "00"}:${m[5] || "00"}:${m[6] || "00"}Z`;
}
