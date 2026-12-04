// SPDX-License-Identifier: Apache-2.0
// Bytes of a text file as text. The encoding is its byte order mark's when it has one (UTF-8, UTF-16 LE or BE); else
// UTF-8 when the bytes are valid UTF-8; else EUC-KR, which the WHATWG Encoding standard reads as Windows code page
// 949, the encoding Korean Windows saves text and CSV files in. A file with NUL bytes in its first 8 KB and no UTF-16
// mark is not text.

import { ReadRefusal } from "../../domain/document/index.js";
import { Unreadable } from "../../domain/vocabulary/index.js";

/**
 * @param {Uint8Array} bytes
 * @returns {{ text: string, encoding: string }}
 */
export function decodeText(bytes) {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return { text: new TextDecoder("utf-8").decode(bytes.subarray(3)), encoding: "UTF-8" };
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder("utf-16le").decode(bytes.subarray(2)), encoding: "UTF-16LE" };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder("utf-16be").decode(bytes.subarray(2)), encoding: "UTF-16BE" };
  const head = bytes.subarray(0, 8192);
  if (head.includes(0)) throw new ReadRefusal(Unreadable.NOT_TEXT, "NUL bytes in the first 8 KB");
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "UTF-8" };
  } catch (_e) {
    return { text: new TextDecoder("euc-kr").decode(bytes), encoding: "EUC-KR" };
  }
}
