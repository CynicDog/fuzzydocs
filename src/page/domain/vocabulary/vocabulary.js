// SPDX-License-Identifier: Apache-2.0
// The words the page compares and sends between its parts, registered once.

/**
 * A document's family: what it is for a person, and the colour it is drawn in.
 * @enum {string}
 */
export const Family = Object.freeze({
  WORD: "word",
  EXCEL: "excel",
  POWERPOINT: "powerpoint",
  TEXT: "text",
  DATA: "data",
  PDF: "pdf",
  CHAT: "chat",
  SQL: "sql",
  IMAGE: "image",
  NONE: "none",
});
/** Every family, in the order the page lists them. */
export const FAMILIES = Object.freeze([Family.WORD, Family.EXCEL, Family.POWERPOINT, Family.PDF, Family.TEXT, Family.DATA, Family.SQL, Family.CHAT, Family.IMAGE]);

/**
 * Why a file could not be read. Each has a message, in each language, that says what the person can do.
 * @enum {string}
 */
export const Unreadable = Object.freeze({
  DAMAGED: "damaged",
  ENCRYPTED: "encrypted",
  PROTECTED: "protected",
  LEGACY: "legacy",
  TOO_LARGE: "too-large",
  UNSUPPORTED: "unsupported",
  NOT_TEXT: "not-text",
  SCANNED: "scanned",
  NO_TEXT: "no-text",
});

/**
 * What a block of a document is.
 * @enum {string}
 */
export const Block = Object.freeze({
  HEADING: "heading",
  PARAGRAPH: "paragraph",
  LIST: "list",
  TABLE: "table",
  SECTION: "section",
  CODE: "code",
});
