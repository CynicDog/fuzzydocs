// SPDX-License-Identifier: Apache-2.0
// The OCR's steps on images drawn here from a tiny bitmap font: the threshold, the lines, the atoms, and the reading of
// lines by the cheapest join of atoms into characters, light text on dark as well, and a character of two atoms.

import assert from "node:assert/strict";
import { test } from "node:test";
import { COARSE, describe, FINE, inkAtoms, inkLines, inkOf, otsu, readImage } from "../../../../src/page/domain/ocr/index.js";

/* a 5×7 font; "=" stands in for a glyph of two atoms side by side, as Hangul's often are */
const FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "11110", "10001", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "11110", "10000", "10000", "10000", "11111"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  "=": ["11011", "10010", "10011", "10010", "10010", "10010", "11011"],
};
const S = 4; /* each font pixel as S×S */
/** Draws lines of text into a grey image: dark ink on light, unless `light`. */
function draw(lines, light = false) {
  const w = 200, h = lines.length * 9 * S + 2 * S, gray = new Uint8Array(w * h).fill(light ? 20 : 235);
  lines.forEach((text, li) => {
    let x0 = 2 * S;
    for (const c of text) {
      if (c === " ") { x0 += 4 * S; continue; }
      for (const [y, row] of FONT[c].entries()) {
        for (const [x, v] of [...row].entries()) {
          if (v !== "1") continue;
          for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) gray[(S + li * 9 * S + y * S + dy) * w + x0 + x * S + dx] = light ? 230 : 15;
        }
      }
      x0 += 6 * S;
    }
  });
  return { gray, w, h };
}
/** The reference set: each glyph drawn alone and described as the reader describes a box. */
function glyphs() {
  return Object.keys(FONT).map((ch) => {
    const { gray, w, h } = draw([ch]), ink = inkOf(gray), line = inkLines(ink, w, h)[0];
    const atoms = inkAtoms(ink, w, line);
    const box = { left: atoms[0].left, right: atoms[atoms.length - 1].right, top: Math.min(...atoms.map((a) => a.top)), bottom: Math.max(...atoms.map((a) => a.bottom)) };
    const at = (x, y) => ink[y * w + x];
    return { ch, coarse: describe(at, box, line, COARSE), fine: describe(at, box, line, FINE) };
  });
}

test("Otsu's threshold splits dark from light; light text on dark is turned over", () => {
  const gray = Uint8Array.from([10, 12, 15, 240, 245, 250, 248, 251]);
  const t = otsu(gray);
  assert.ok(t >= 15 && t < 240, String(t));
  assert.deepEqual([...inkOf(gray)], [1, 1, 1, 0, 0, 0, 0, 0]);
  /* mostly dark: the light is the ink */
  assert.deepEqual([...inkOf(Uint8Array.from([15, 10, 245, 5, 7, 4, 243, 240]))], [0, 0, 1, 0, 0, 0, 1, 1]);
});

test("lines by the horizontal profile; atoms by blank columns; a glyph of two atoms is one", () => {
  const { gray, w, h } = draw(["ABC", "D=E"]);
  const ink = inkOf(gray), lines = inkLines(ink, w, h);
  assert.equal(lines.length, 2);
  assert.equal(inkAtoms(ink, w, lines[0]).length, 3);
  assert.equal(inkAtoms(ink, w, lines[1]).length, 4, "= stands as two atoms");
});

test("the lines read back, words apart, a two-atom glyph joined, light on dark alike", () => {
  const set = glyphs();
  const { gray, w, h } = draw(["ABC DE", "L=A"]);
  assert.deepEqual(readImage(gray, w, h, set), ["ABC DE", "L=A"]);
  const dark = draw(["BEAD"], true);
  assert.deepEqual(readImage(dark.gray, dark.w, dark.h, set), ["BEAD"]);
});
