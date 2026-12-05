// SPDX-License-Identifier: Apache-2.0
// Folders opened one after another into one view. A page cannot see where a folder sits on the disk, only its name and
// what is in it, so a folder newly opened is placed among those already open by both:
// - **same**: an open folder of its name holding at least half the same files (by their paths in it): it is read
//   again, only what is new or changed;
// - **inside**: an open folder has a folder of its name, at some depth, holding mostly the same files: it is already
//   there, and nothing is added;
// - **contains**: it has a folder of an open folder's name holding mostly that folder's files: the open folder becomes
//   part of it (its files keep what was read);
// - **new**: none of these: it is added beside the others.
// "Mostly" is at least 80% of the files of the larger of the two, by their paths, so a few files added, removed or
// changed since do not make a folder a stranger; a folder of the same name needs only half.
//
// With more than one folder open, each document's path starts with its folder's name (made unique by a number when two
// folders share a name); with one, paths are as they are in it.

const SHARE = 0.8, SAME_SHARE = 0.5;

/**
 * @typedef {{ path: string, size: number, modified: number }} Rec
 * @typedef {{ name: string, records: Rec[] }} Root
 */

/** How many of b's paths are a's, against the larger of the two. */
function overlap(aPaths, bPaths) {
  if (!aPaths.size || !bPaths.size) return 0;
  let n = 0;
  for (const p of bPaths) if (aPaths.has(p)) n++;
  return n / Math.max(aPaths.size, bPaths.size);
}
/** The paths of a root's files under its folder `at` ("" for all), relative to it. */
function pathsUnder(root, at) {
  const out = new Set(), pre = at ? at + "/" : "";
  for (const r of root.records) if (!pre || r.path.startsWith(pre)) out.add(r.path.slice(pre.length));
  return out;
}
/** The folders of a root named `name`, by their paths in it. */
function foldersNamed(root, name) {
  const out = new Set();
  for (const r of root.records) {
    const parts = r.path.split("/").slice(0, -1);
    parts.forEach((p, i) => { if (p === name) out.add(parts.slice(0, i + 1).join("/")); });
  }
  return out;
}

/**
 * Where a folder newly opened stands among those open.
 * @param {Root[]} roots
 * @param {Root} next
 * @returns {{ kind: "new" } | { kind: "same", root: number } | { kind: "inside", root: number, at: string } | { kind: "contains", within: { root: number, at: string }[] }}
 */
export function placeFolder(roots, next) {
  if (!next.name) return { kind: "new" };
  const mine = pathsUnder(next, "");
  for (let i = 0; i < roots.length; i++) if (roots[i].name === next.name && overlap(pathsUnder(roots[i], ""), mine) >= SAME_SHARE) return { kind: "same", root: i };
  for (let i = 0; i < roots.length; i++) {
    for (const at of foldersNamed(roots[i], next.name)) if (overlap(pathsUnder(roots[i], at), mine) >= SHARE) return { kind: "inside", root: i, at };
  }
  const within = [];
  roots.forEach((r, i) => {
    for (const at of foldersNamed(next, r.name)) if (overlap(pathsUnder(next, at), pathsUnder(r, "")) >= SHARE) { within.push({ root: i, at }); return; }
  });
  return within.length ? { kind: "contains", within } : { kind: "new" };
}

/**
 * The open folders' names as the page shows them: each unique (a second "2025" is "2025 (2)").
 * @param {Root[]} roots
 */
export function rootLabels(roots) {
  const seen = new Map();
  return roots.map((r) => {
    const base = r.name || "…", n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} (${n})`;
  });
}

/**
 * Every file of the open folders, with the path the page gives it: under its folder's label when more than one is open.
 * @template {Rec} R
 * @param {{ name: string, records: R[] }[]} roots
 * @returns {{ rec: R, root: number, path: string }[]}
 */
export function allRecords(roots) {
  const labels = rootLabels(roots), many = roots.length > 1;
  return roots.flatMap((r, i) => r.records.map((rec) => ({ rec, root: i, path: many ? labels[i] + "/" + rec.path : rec.path })));
}
