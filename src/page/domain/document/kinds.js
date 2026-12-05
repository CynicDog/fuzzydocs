// SPDX-License-Identifier: Apache-2.0
// Which files the page lists, by extension, and the family each belongs to. A file whose extension is not here is not
// listed at all; one listed but not readable (the old binary Office formats) is shown with the reason.

import { Family } from "../vocabulary/index.js";

/** Office Open XML: a zip of XML parts, read by infrastructure/ooxml. */
const OOXML = {
  ".docx": Family.WORD, ".docm": Family.WORD, ".dotx": Family.WORD, ".dotm": Family.WORD,
  ".xlsx": Family.EXCEL, ".xlsm": Family.EXCEL, ".xltx": Family.EXCEL, ".xltm": Family.EXCEL,
  ".pptx": Family.POWERPOINT, ".pptm": Family.POWERPOINT, ".ppsx": Family.POWERPOINT, ".ppsm": Family.POWERPOINT,
  ".potx": Family.POWERPOINT, ".potm": Family.POWERPOINT,
};
/** Plain text, read by infrastructure/plain. */
const PLAIN = { ".txt": Family.TEXT, ".md": Family.TEXT, ".markdown": Family.TEXT, ".csv": Family.DATA, ".tsv": Family.DATA };
/** Conversations with AI assistants (Claude Code, Codex, ChatGPT and Claude.ai exports), read by infrastructure/chat;
 * a .json or .jsonl that holds none is not listed. */
const CHAT = { ".jsonl": Family.CHAT, ".json": Family.CHAT };
/** SQL scripts: statements and comments read by domain/sql, the exact reading by metchurial-js (infrastructure/sql). */
const SQL = { ".sql": Family.SQL };
/** Images, their text read by the page's own OCR (infrastructure/ocr). */
const IMAGE = { ".png": Family.IMAGE, ".jpg": Family.IMAGE, ".jpeg": Family.IMAGE, ".webp": Family.IMAGE, ".gif": Family.IMAGE, ".bmp": Family.IMAGE };
/** PDF, read for its text by infrastructure/pdf. */
const PDF = { ".pdf": Family.PDF };
/** The old binary Office formats (an OLE compound file): listed, not read yet. */
const LEGACY = { ".doc": Family.WORD, ".dot": Family.WORD, ".xls": Family.EXCEL, ".xlt": Family.EXCEL, ".ppt": Family.POWERPOINT, ".pps": Family.POWERPOINT, ".pot": Family.POWERPOINT };

/**
 * A file name's extension, lower-cased, with its dot; "" when it has none.
 * @param {string} name
 */
export function extensionOf(name) {
  const base = String(name).split(/[\\/]/).pop() || "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot).toLowerCase() : "";
}

/**
 * How the page treats a file, by its name: its family and how it is read ("ooxml", "plain" or "legacy"), or null when
 * it is not one the page lists. Office's owner files (`~$name.docx`, left while a document is open) and hidden files
 * are not listed.
 * @param {string} name
 * @returns {{ family: string, how: "ooxml" | "plain" | "pdf" | "chat" | "sql" | "image" | "legacy", ext: string } | null}
 */
export function kindOf(name) {
  const base = String(name).split(/[\\/]/).pop() || "";
  if (base.startsWith("~$") || base.startsWith(".")) return null;
  const ext = extensionOf(base);
  if (OOXML[ext]) return { family: OOXML[ext], how: "ooxml", ext };
  if (PLAIN[ext]) return { family: PLAIN[ext], how: "plain", ext };
  if (PDF[ext]) return { family: PDF[ext], how: "pdf", ext };
  if (CHAT[ext]) return { family: CHAT[ext], how: "chat", ext };
  if (SQL[ext]) return { family: SQL[ext], how: "sql", ext };
  if (IMAGE[ext]) return { family: IMAGE[ext], how: "image", ext };
  if (LEGACY[ext]) return { family: LEGACY[ext], how: "legacy", ext };
  return null;
}

/** Every extension the page lists, for the file picker and for Home's list of what it reads. */
export const LISTED_EXTENSIONS = Object.freeze({ read: Object.freeze([...Object.keys(OOXML), ...Object.keys(PDF), ...Object.keys(PLAIN), ...Object.keys(CHAT), ...Object.keys(SQL), ...Object.keys(IMAGE)]), legacy: Object.freeze(Object.keys(LEGACY)) });
