// SPDX-License-Identifier: Apache-2.0
// What a worker does with one file: reads its bytes, reads them into a document, and cuts its text into terms. A file
// larger than FILE_MAX is not read; it is listed with the reason.

import { emptyDoc, kindOf } from "../../domain/document/index.js";
import { termsOf } from "../../domain/text/index.js";
import { Unreadable } from "../../domain/vocabulary/index.js";
import { extractFile } from "../extract/index.js";

/** The largest file read. */
export const FILE_MAX = 300 * 1024 * 1024;

/**
 * @param {{ path: string, name: string, size: number, modified: number, file: Blob }} f
 * @returns {Promise<{ doc: import("../../domain/document/model.js").Doc, terms: string[] } | null>}
 */
export async function readOne(f) {
  const kind = kindOf(f.name);
  if (!kind) return null;
  if (f.size > FILE_MAX) {
    const doc = emptyDoc(f, kind);
    doc.unreadable = { why: Unreadable.TOO_LARGE, detail: "file:" + f.size };
    return { doc, terms: [] };
  }
  const bytes = new Uint8Array(await f.file.arrayBuffer());
  const doc = await extractFile({ path: f.path, name: f.name, size: f.size, modified: f.modified, bytes });
  if (!doc) return null;
  return { doc, terms: termsOf(doc.text) };
}
