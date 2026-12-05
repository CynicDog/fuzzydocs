// SPDX-License-Identifier: Apache-2.0
// A file read into a document, whatever its format. Its first bytes decide how, before its extension does: a zip
// (`PK\3\4`) is an Office Open XML package; an OLE compound file (`D0 CF 11 E0`) is an old binary Office file, or an
// Office Open XML file under a password, which Office stores in an OLE container; anything else under an Office
// extension is a container written by a document security program (DRM). Each of these is refused by name, so the page
// can say what the person can do.

import { emptyDoc, kindOf, markdownBlocks, ReadRefusal, textBlocks, textOf } from "../../domain/document/index.js";
import { guessDialect, sqlBlocks } from "../../domain/sql/index.js";
import { collectTables } from "../../domain/tables/index.js";
import { Family, Unreadable } from "../../domain/vocabulary/index.js";
import { readChat } from "../chat/index.js";
import { canOcr, ocrImage } from "../ocr/index.js";
import { openPackage, readExcel, readPowerPoint, readWord } from "../ooxml/index.js";
import { readPdf } from "../pdf/index.js";
import { decodeText, delimitedBlocks } from "../plain/index.js";

/** The most text kept from one document for the index; the reader still shows every block. */
export const TEXT_MAX = 2000000;

const isZip = (b) => b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5) && (b[3] === 4 || b[3] === 6);
const isOle = (b) => b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;

const FAMILY_OF = { word: Family.WORD, excel: Family.EXCEL, powerpoint: Family.POWERPOINT };

/**
 * Reads one file. Never throws for a file it cannot read: the document comes back with `unreadable` set.
 * @param {{ path: string, name: string, size: number, modified: number, bytes: Uint8Array }} file
 * @returns {Promise<import("../../domain/document/model.js").Doc | null>} null when the page does not list the file
 */
export async function extractFile(file) {
  const kind = kindOf(file.name);
  if (!kind) return null;
  const doc = emptyDoc(file, kind);
  const b = file.bytes;
  try {
    if (kind.how === "legacy") throw new ReadRefusal(Unreadable.LEGACY, kind.ext);
    if (kind.how === "ooxml") {
      if (isOle(b)) throw new ReadRefusal(Unreadable.PROTECTED, "an OLE container under " + kind.ext);
      /* neither a zip nor OLE: plain text under an Office name is mislabelled; anything else is a security program's wrapping */
      if (!isZip(b)) throw new ReadRefusal(!b.length || looksText(b) ? Unreadable.DAMAGED : Unreadable.ENCRYPTED, !b.length ? "empty" : looksText(b) ? "text, not " + kind.ext : "neither zip nor OLE");
      const pkg = await openPackage(b);
      doc.meta = pkg.meta;
      doc.parts = pkg.parts;
      doc.family = FAMILY_OF[pkg.what] || doc.family;
      const read = pkg.what === "word" ? await readWord(pkg.zip, pkg.main) : pkg.what === "excel" ? await readExcel(pkg.zip, pkg.main) : await readPowerPoint(pkg.zip, pkg.main);
      doc.blocks = read.blocks;
      doc.links = read.links || [];
      doc.problems.push(...(read.problems || []));
      if (read.sheets) doc.sheets = read.sheets;
      if (read.styles) doc.styles = read.styles;
      doc.tables = collectTables(doc.blocks, pkg.what, read.tables || []);
    } else if (kind.how === "image") {
      /* the text in an image, by the page's own OCR, where the browser can draw off screen */
      if (!canOcr()) throw new ReadRefusal(Unreadable.UNSUPPORTED, "no canvas off screen");
      const lines = await ocrImage(b);
      if (lines === null) throw new ReadRefusal(Unreadable.TOO_LARGE, "image");
      doc.blocks = lines.map((text) => ({ type: "paragraph", text }));
      if (!lines.length) doc.problems.push({ why: Unreadable.NO_TEXT, detail: "image" });
    } else if (kind.how === "chat") {
      /* a .json or .jsonl that is not a conversation is not one the page lists */
      const read = readChat(decodeText(b).text, kind.ext);
      if (!read) return null;
      doc.blocks = read.blocks;
      doc.meta = read.meta;
      doc.chat = read.chat;
    } else if (kind.how === "sql") {
      /* statements as code, comments as text; the exact reading (metchurial-js) comes after, on the page's side */
      const { text, encoding } = decodeText(b);
      doc.encoding = encoding;
      const read = sqlBlocks(text);
      doc.blocks = read.blocks;
      doc.sqlSource = text;
      doc.sqlScript = { ...guessDialect(text), statements: read.statements.length };
    } else if (kind.how === "pdf") {
      const read = await readPdf(b);
      doc.blocks = read.blocks;
      doc.meta = read.meta;
      doc.problems.push(...read.problems);
    } else {
      const { text, encoding } = decodeText(b);
      doc.encoding = encoding;
      if (kind.ext === ".csv" || kind.ext === ".tsv") {
        const d = delimitedBlocks(text, kind.ext === ".tsv" ? "\t" : ",");
        doc.blocks = d.blocks;
        if (d.cut) doc.problems.push({ why: Unreadable.TOO_LARGE, detail: "cells" });
      } else if (kind.ext === ".md" || kind.ext === ".markdown") {
        const m = markdownBlocks(text);
        doc.blocks = m.blocks;
        doc.links = m.links;
      } else doc.blocks = textBlocks(text);
    }
    if (kind.how === "plain") doc.tables = collectTables(doc.blocks, kind.ext.slice(1) === "md" || kind.ext === ".markdown" ? "markdown" : kind.ext.slice(1));
    doc.text = textOf(doc.blocks, doc.meta);
    if (doc.text.length > TEXT_MAX) {
      doc.text = doc.text.slice(0, TEXT_MAX);
      doc.problems.push({ why: Unreadable.TOO_LARGE, detail: "text" });
    }
  } catch (e) {
    doc.blocks = [];
    doc.tables = [];
    doc.text = "";
    doc.unreadable = e instanceof ReadRefusal ? { why: e.why, detail: e.detail } : { why: Unreadable.DAMAGED, detail: String((e && e.message) || e) };
  }
  return doc;
}

/** Whether the first bytes read as text: no control byte but tab, line feed and carriage return. */
function looksText(b) {
  for (let i = 0, n = Math.min(b.length, 512); i < n; i++) if (b[i] < 9 || (b[i] > 13 && b[i] < 32)) return false;
  return true;
}
