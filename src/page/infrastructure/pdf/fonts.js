// SPDX-License-Identifier: Apache-2.0
// How a font's codes become text (ISO 32000-1, section 9.10): by its ToUnicode map when it has one (bfchar and bfrange,
// codes of one to four bytes as its codespace says); else, for a simple font, by its encoding (WinAnsi, or a base with
// Differences naming glyphs, read by the Adobe Glyph List's common names and uniXXXX). A composite font with no
// ToUnicode map cannot be read as text, and says so.

import { PdfLexer } from "./syntax.js";

/* WinAnsiEncoding (Windows-1252) where it differs from Latin-1 */
const WIN_ANSI = { 128: 0x20ac, 130: 0x201a, 131: 0x0192, 132: 0x201e, 133: 0x2026, 134: 0x2020, 135: 0x2021, 136: 0x02c6, 137: 0x2030, 138: 0x0160, 139: 0x2039, 140: 0x0152, 142: 0x017d, 145: 0x2018, 146: 0x2019, 147: 0x201c, 148: 0x201d, 149: 0x2022, 150: 0x2013, 151: 0x2014, 152: 0x02dc, 153: 0x2122, 154: 0x0161, 155: 0x203a, 156: 0x0153, 158: 0x017e, 159: 0x0178 };
/* the glyph names fonts name most, beyond single letters */
const GLYPHS = {
  space: " ", exclam: "!", quotedbl: '"', numbersign: "#", dollar: "$", percent: "%", ampersand: "&", quotesingle: "'", quoteright: "’", quoteleft: "‘",
  parenleft: "(", parenright: ")", asterisk: "*", plus: "+", comma: ",", hyphen: "-", minus: "−", period: ".", slash: "/", colon: ":", semicolon: ";",
  less: "<", equal: "=", greater: ">", question: "?", at: "@", bracketleft: "[", backslash: "\\", bracketright: "]", asciicircum: "^", underscore: "_",
  grave: "`", braceleft: "{", bar: "|", braceright: "}", asciitilde: "~", bullet: "•", endash: "–", emdash: "—", quotedblleft: "“", quotedblright: "”",
  ellipsis: "…", trademark: "™", copyright: "©", registered: "®", degree: "°", fi: "fi", fl: "fl", ff: "ff", ffi: "ffi", ffl: "ffl", Euro: "€", section: "§",
  paragraph: "¶", periodcentered: "·", multiply: "×", divide: "÷", nbspace: " ",
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};

/** The text a glyph name stands for: a single letter, a known name, uniXXXX or uXXXX[XX]; "" when unknown. */
export function glyphText(name) {
  const n = String(name).replace(/^\//, "").replace(/\..*$/, "");
  if (/^[A-Za-z]$/.test(n)) return n;
  if (GLYPHS[n] !== undefined) return GLYPHS[n];
  let m = /^uni([0-9A-Fa-f]{4,})$/.exec(n);
  if (m) return m[1].match(/.{4}/g).map((h) => String.fromCharCode(parseInt(h, 16))).join("");
  m = /^u([0-9A-Fa-f]{4,6})$/.exec(n);
  if (m) return String.fromCodePoint(parseInt(m[1], 16));
  return "";
}

const utf16 = (bytes) => {
  let s = "";
  for (let i = 0; i + 1 < bytes.length; i += 2) s += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
  return s;
};
const codeOf = (bytes) => bytes.reduce((v, b) => v * 256 + b, 0);

/**
 * A ToUnicode CMap read: its codes by length, each to its text.
 * @param {Uint8Array} data
 * @returns {{ lengths: number[], map: Map<string, string> }} keys are `${length}:${code}`
 */
export function parseCMap(data) {
  const lx = new PdfLexer(data), map = new Map(), lengths = new Set();
  const put = (len, code, text) => map.set(len + ":" + code, text);
  for (let t = lx.token(); t !== null; t = lx.token()) {
    if (!t.kw) continue;
    if (t.kw === "begincodespacerange") {
      for (let a = lx.token(); a && !(a.kw === "endcodespacerange"); a = lx.token()) if (a instanceof Uint8Array) lengths.add(a.length);
    } else if (t.kw === "beginbfchar") {
      for (;;) {
        const src = lx.token();
        if (!src || src.kw === "endbfchar") break;
        const dst = lx.token();
        if (src instanceof Uint8Array && dst instanceof Uint8Array) { lengths.add(src.length); put(src.length, codeOf(src), utf16(dst)); }
      }
    } else if (t.kw === "beginbfrange") {
      for (;;) {
        const lo = lx.token();
        if (!lo || lo.kw === "endbfrange") break;
        const hi = lx.token();
        const save = lx.pos, dst = lx.token();
        if (!(lo instanceof Uint8Array) || !(hi instanceof Uint8Array)) continue;
        lengths.add(lo.length);
        const a = codeOf(lo), z = Math.min(codeOf(hi), a + 65535);
        if (dst === "[") {
          lx.pos = save;
          const list = lx.object();
          for (let c = a; c <= z; c++) { const d = list[c - a]; if (d instanceof Uint8Array) put(lo.length, c, utf16(d)); }
        } else if (dst instanceof Uint8Array) {
          /* the last unit counts up through the range */
          const base = Uint8Array.from(dst);
          for (let c = a; c <= z; c++) {
            const d = Uint8Array.from(base);
            let add = c - a;
            for (let k = d.length - 1; k >= 0 && add; k--) { const v = d[k] + add; d[k] = v & 255; add = v >> 8; }
            put(lo.length, c, utf16(d));
          }
        }
      }
    }
  }
  return { lengths: [...lengths].sort((x, y) => y - x), map };
}

/**
 * A font's decoder: string bytes to text.
 * @param {object} font the font dictionary
 * @param {(v: unknown) => unknown} resolve
 * @param {(s: unknown) => Promise<Uint8Array | null>} bytesOf a stream's decoded bytes
 * @returns {Promise<{ decode: (b: Uint8Array) => string, width: (b: Uint8Array) => number, readable: boolean }>}
 *   width: how far a string moves the pen, in thousandths of the font's size
 */
export async function fontDecoder(font, resolve, bytesOf) {
  const sub = resolve(font && font.Subtype), composite = sub === "/Type0";
  /* glyph widths: a simple font's /Widths from /FirstChar; a composite's /W ranges in its descendant, /DW the rest */
  const widths = new Map();
  let fallback = 500;
  if (composite) {
    const desc = resolve((resolve(font.DescendantFonts) || [])[0]) || {};
    fallback = resolve(desc.DW) ?? 1000;
    const w = resolve(desc.W) || [];
    for (let i = 0; i < w.length;) {
      const a = resolve(w[i]), b = resolve(w[i + 1]);
      if (Array.isArray(b)) { for (const [k, v] of b.entries()) widths.set(a + k, resolve(v)); i += 2; }
      else { const v = resolve(w[i + 2]); for (let c = a; c <= b && c - a < 65536; c++) widths.set(c, v); i += 3; }
    }
  } else {
    const first = resolve(font && font.FirstChar) || 0, list = resolve(font && font.Widths) || [];
    for (const [k, v] of list.entries()) widths.set(first + k, resolve(v));
    const fd = resolve(font && font.FontDescriptor);
    fallback = (fd && resolve(fd.MissingWidth)) || (list.length ? 500 : 550);
  }
  const step = composite ? 2 : 1;
  const width = (b) => { let w = 0; for (let i = 0; i + step <= b.length; i += step) w += widths.get(step === 2 ? (b[i] << 8) | b[i + 1] : b[i]) ?? fallback; return w; };
  let cmap = null;
  const tu = resolve(font && font.ToUnicode);
  if (tu && tu.data) { const d = await bytesOf(tu); if (d) cmap = parseCMap(d); }
  if (cmap && cmap.map.size) {
    const lengths = cmap.lengths.length ? cmap.lengths : composite ? [2] : [1];
    return {
      readable: true,
      width,
      decode: (b) => {
        let s = "";
        for (let i = 0; i < b.length;) {
          let hit = false;
          for (const len of lengths) {
            if (i + len > b.length) continue;
            const v = cmap.map.get(len + ":" + codeOf(b.subarray(i, i + len)));
            if (v !== undefined) { s += v; i += len; hit = true; break; }
          }
          if (!hit) i += composite ? 2 : 1;
        }
        return s;
      },
    };
  }
  if (composite) return { readable: false, width, decode: () => "" };
  /* a simple font: its encoding, its differences */
  const table = new Array(256);
  for (let c = 0; c < 256; c++) table[c] = c < 32 ? "" : String.fromCharCode(WIN_ANSI[c] || c);
  const enc = resolve(font && font.Encoding);
  const diffs = enc && typeof enc === "object" && !Array.isArray(enc) ? resolve(enc.Differences) : null;
  if (Array.isArray(diffs)) {
    let code = 0;
    for (const d of diffs) {
      if (typeof d === "number") code = d;
      else if (typeof d === "string") { const g = glyphText(d); if (g && code < 256) table[code] = g; code++; }
    }
  }
  return { readable: true, width, decode: (b) => { let s = ""; for (const c of b) s += table[c]; return s; } };
}
