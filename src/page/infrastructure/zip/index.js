// SPDX-License-Identifier: Apache-2.0
// Zip archives, read from their central directory. Other modules import from here only.

export { inflateRaw, ZIP_ENTRY_MAX, zipOpen, zipRead, zipText } from "./zip.js";
