// SPDX-License-Identifier: Apache-2.0
// The files of a folder the person gives the page, in each of the three ways a browser can give one: the folder picker
// of the File System Access API (`showDirectoryPicker`, in Chromium), a file input with `webkitdirectory` (every
// browser), and a folder dropped on the page (`webkitGetAsEntry`). Each walks every subfolder and keeps only the files
// the page lists (domain/document's `kindOf`); folders whose names start with "." or "$" (system folders such as
// $RECYCLE.BIN) are not walked. A file's path is relative to the folder given, with "/" between its parts.
// A file or folder the browser refuses while the folder is walked is left out and named, and the walk goes on: on
// Windows, Chromium refuses a path longer than its 260 characters (EncodingError, "A URI supplied to the API was
// malformed"), and a OneDrive file not kept on the computer (NotFoundError, NotReadableError).
// The drop walk began as paris-parquet's `entriesFromDrop` (PROVENANCE.md).

import { kindOf } from "../../domain/document/index.js";

/** The most files listed from one folder; past it the walk stops and says so. */
export const FILES_MAX = 20000;

/**
 * @typedef {{ path: string, name: string, size: number, modified: number, file: File }} FileRecord
 * @typedef {{ path: string, why: string }} Refused a file or folder the browser would not give, and its error
 * @typedef {{ root: string, records: FileRecord[], skipped: number, cut: boolean, refused: Refused[] }} Folder
 */

const skipDir = (name) => name.startsWith(".") || name.startsWith("$") || name === "node_modules";

function record(file, path) {
  return { path, name: file.name, size: file.size, modified: file.lastModified || 0, file };
}

/** A browser's error as a person reads it: its name and message. */
const whyOf = (e) => (e && e.name && e.message ? `${e.name}: ${e.message}` : String((e && e.message) || e));

/**
 * The files of a file input (with `webkitdirectory`, each knows its path under the folder picked).
 * @param {FileList | File[]} list
 * @returns {Folder}
 */
export function folderFromInput(list) {
  const records = [];
  let skipped = 0, root = "";
  for (const f of Array.from(list)) {
    const full = f.webkitRelativePath || f.name;
    const parts = full.split("/");
    if (!root && parts.length > 1) root = parts[0];
    const rel = parts.length > 1 ? parts.slice(1).join("/") : full;
    if (parts.slice(0, -1).some(skipDir) || !kindOf(f.name)) { skipped++; continue; }
    if (records.length >= FILES_MAX) return { root, records, skipped, cut: true };
    records.push(record(f, rel));
  }
  return { root, records, skipped, cut: false, refused: [] };
}

/**
 * The files under a directory handle (`showDirectoryPicker`).
 * @param {FileSystemDirectoryHandle} handle
 * @returns {Promise<Folder>}
 */
export async function folderFromHandle(handle) {
  const records = [], refused = [];
  let skipped = 0, cut = false;
  const walk = async (dir, prefix) => {
    try {
      for await (const entry of dir.values()) {
        if (cut) return;
        if (entry.kind === "directory") {
          if (!skipDir(entry.name)) await walk(entry, prefix + entry.name + "/");
        } else if (!kindOf(entry.name)) skipped++;
        else if (records.length >= FILES_MAX) cut = true;
        else {
          try { records.push(record(await entry.getFile(), prefix + entry.name)); } catch (e) { refused.push({ path: prefix + entry.name, why: whyOf(e) }); }
        }
      }
    } catch (e) {
      /* a folder that cannot be listed (or stops being listable midway): what it gave is kept */
      refused.push({ path: prefix || dir.name, why: whyOf(e) });
    }
  };
  await walk(handle, "");
  return { root: handle.name, records, skipped, cut, refused };
}

/** Every entry of a directory entry: `readEntries` gives them in batches, until a batch is empty. */
function readAll(reader) {
  return new Promise((resolve, reject) => {
    const out = [];
    const next = () => reader.readEntries((batch) => { if (!batch.length) resolve(out); else { out.push(...batch); next(); } }, reject);
    next();
  });
}

/**
 * The files of a drop: a folder dropped is walked; files dropped are taken as they are.
 * @param {DataTransfer} dt
 * @returns {Promise<Folder>}
 */
export async function folderFromDrop(dt) {
  const entries = [];
  for (const item of Array.from(dt.items || [])) {
    const e = item.kind === "file" && item.webkitGetAsEntry ? item.webkitGetAsEntry() : null;
    if (e) entries.push(e);
  }
  if (!entries.length) return folderFromInput(dt.files || []);
  const records = [], refused = [];
  let skipped = 0, cut = false;
  const root = entries.length === 1 && entries[0].isDirectory ? entries[0].name : "";
  /* the one folder dropped is the root: its files' paths start below it */
  const walk = async (entry, prefix, isRoot) => {
    if (cut) return;
    if (entry.isDirectory) {
      if (!isRoot && skipDir(entry.name)) return;
      const inner = isRoot && root ? "" : prefix + entry.name + "/";
      let children;
      try { children = await readAll(entry.createReader()); } catch (e) { refused.push({ path: inner || entry.name, why: whyOf(e) }); return; }
      for (const child of children) await walk(child, inner, false);
    } else if (!kindOf(entry.name)) skipped++;
    else if (records.length >= FILES_MAX) cut = true;
    else {
      try { records.push(record(await new Promise((res, rej) => entry.file(res, rej)), prefix + entry.name)); } catch (e) { refused.push({ path: prefix + entry.name, why: whyOf(e) }); }
    }
  };
  for (const e of entries) await walk(e, "", true);
  return { root, records, skipped, cut, refused };
}

/** Whether this browser has the folder picker of the File System Access API. */
export function canPickFolder() {
  return typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";
}

/**
 * Asks the person for a folder with the File System Access API; null when they cancel.
 * @returns {Promise<FileSystemDirectoryHandle | null>}
 */
export async function pickFolder() {
  try {
    return await window.showDirectoryPicker({ mode: "read", id: "fuzzydocs" });
  } catch (e) {
    if (e && e.name === "AbortError") return null;
    throw e;
  }
}
