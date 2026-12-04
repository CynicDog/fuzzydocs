// SPDX-License-Identifier: Apache-2.0
// Writing a note into the folder opened. Where the folder was opened with the browser's folder picker (the File System
// Access API, in Chromium), the file is written in place, its folders made as needed, once the browser has given the
// page leave to write there (it asks the person the first time). Where it was opened by upload or by a drop, browsers
// give no way to write back: the note is saved as a download instead. Nothing goes anywhere else.

/**
 * Whether the browser lets the page write into a folder it was given.
 * @param {FileSystemDirectoryHandle | null} root
 */
export function canWriteIn(root) {
  return !!(root && typeof root.getDirectoryHandle === "function" && typeof root.getFileHandle === "function");
}

/** The folder handle at a path under the root, made when `make`; null when it is not there. */
async function folderAt(root, parts, make) {
  let dir = root;
  for (const p of parts) {
    try {
      dir = await dir.getDirectoryHandle(p, { create: make });
    } catch (e) {
      if (e && e.name === "NotFoundError") return null;
      throw e;
    }
  }
  return dir;
}

/**
 * Whether a file is at a path under the root.
 * @param {FileSystemDirectoryHandle} root
 * @param {string} path "folder/sub/name.md"
 */
export async function fileExists(root, path) {
  const parts = path.split("/");
  const dir = await folderAt(root, parts.slice(0, -1), false);
  if (!dir) return false;
  try {
    await dir.getFileHandle(parts[parts.length - 1], { create: false });
    return true;
  } catch (_e) {
    return false;
  }
}

/**
 * Asks for leave to write in the root, when the browser has not given it yet.
 * @param {FileSystemDirectoryHandle} root
 * @returns {Promise<boolean>}
 */
export async function askToWrite(root) {
  if (typeof root.queryPermission !== "function") return true;
  if ((await root.queryPermission({ mode: "readwrite" })) === "granted") return true;
  return (await root.requestPermission({ mode: "readwrite" })) === "granted";
}

/**
 * Writes text, as UTF-8, at a path under the root (its folders made as needed), replacing a file there.
 * @param {FileSystemDirectoryHandle} root
 * @param {string} path
 * @param {string} text
 * @returns {Promise<File>} the file as written
 */
export async function writeFileAt(root, path, text) {
  const parts = path.split("/");
  const dir = await folderAt(root, parts.slice(0, -1), true);
  const handle = await dir.getFileHandle(parts[parts.length - 1], { create: true });
  const w = await handle.createWritable();
  await w.write(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  await w.close();
  return handle.getFile();
}

/**
 * Saves text as a download, named as the note.
 * @param {string} name
 * @param {string} text
 */
export function downloadText(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
