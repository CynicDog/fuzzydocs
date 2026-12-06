// SPDX-License-Identifier: Apache-2.0
// The Tree shape of the graph (after D3's indented tree and its arc diagram): every folder and file a row, down the
// page, indented by depth; folders first, then files, each by name. A folder can be folded: its files then sit at its
// row, hidden, and their relations are drawn to that row. Relations are arcs along a rail on the left of the rows.
// The levels are a document's folders by default; any other levels can be given (a document's business term under its
// subject area and subject), joined into a row's path by their own separator.

/** A row's height and a level's indent, in the graph's units. */
export const TREE_ROW = 26, TREE_INDENT = 18, TREE_RAIL = 0, TREE_LEFT = 30;

/**
 * @typedef {{ kind: "folder" | "file", path: string, name: string, depth: number, y: number, doc: number, count: number, folded?: boolean }} TreeRow
 */

/**
 * The rows of the tree and where each document sits.
 * @param {{ path: string, name: string }[]} docs
 * @param {Set<string>} folded folder paths shown folded
 * @param {(d: number) => boolean} [shown] whether a document is shown at all (the filters)
 * @param {{ partsOf?: (d: number) => string[], sep?: string, last?: string }} [o] a document's levels, outermost first
 *   (its folders by default); what joins them into a row's path ("/" by default); a name whose rows come after the
 *   others at its level (the documents of no term)
 * @returns {{ rows: TreeRow[], x: Float64Array, y: Float64Array, hidden: Uint8Array, rowOf: Int32Array }}
 */
export function treeLayout(docs, folded, shown = () => true, o = {}) {
  const partsOf = o.partsOf || ((i) => docs[i].path.split("/").slice(0, -1)), sep = o.sep ?? "/";
  const root = { name: "", path: "", folders: new Map(), files: [], count: 0 };
  docs.forEach((_d, i) => {
    if (!shown(i)) return;
    let at = root;
    at.count++;
    const parts = partsOf(i);
    parts.forEach((p, k) => {
      if (!at.folders.has(p)) at.folders.set(p, { name: p, path: parts.slice(0, k + 1).join(sep), folders: new Map(), files: [], count: 0 });
      at = at.folders.get(p);
      at.count++;
    });
    at.files.push(i);
  });
  const rows = [];
  const x = new Float64Array(docs.length), y = new Float64Array(docs.length), hidden = new Uint8Array(docs.length).fill(1), rowOf = new Int32Array(docs.length).fill(-1);
  const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const place = (node, depth, foldedAt) => {
    const folders = [...node.folders.values()].sort((a, b) => (a.name === o.last ? 1 : 0) - (b.name === o.last ? 1 : 0) || byName(a.name, b.name));
    const files = [...node.files].sort((a, b) => byName(docs[a].name, docs[b].name));
    for (const f of folders) {
      const isFolded = folded.has(f.path);
      let at = foldedAt;
      if (foldedAt < 0) {
        at = rows.length;
        rows.push({ kind: "folder", path: f.path, name: f.name, depth, y: rows.length * TREE_ROW, doc: -1, count: f.count, folded: isFolded });
      }
      place(f, depth + 1, foldedAt >= 0 ? foldedAt : isFolded ? at : -1);
    }
    for (const i of files) {
      if (foldedAt >= 0) {
        x[i] = TREE_LEFT + rows[foldedAt].depth * TREE_INDENT;
        y[i] = rows[foldedAt].y;
        rowOf[i] = foldedAt;
        continue;
      }
      rowOf[i] = rows.length;
      rows.push({ kind: "file", path: docs[i].path, name: docs[i].name, depth, y: rows.length * TREE_ROW, doc: i, count: 1 });
      x[i] = TREE_LEFT + depth * TREE_INDENT;
      y[i] = rows[rows.length - 1].y;
      hidden[i] = 0;
    }
  };
  place(root, 0, -1);
  return { rows, x, y, hidden, rowOf };
}

/**
 * An arc of the Tree shape: from one row to another along the rail, bulging left the farther apart they are, as a
 * cubic Bézier [x0, y0, c1x, c1y, c2x, c2y, x1, y1].
 * @param {number} ya
 * @param {number} yb
 */
export function railArc(ya, yb) {
  const bulge = Math.min(260, Math.abs(yb - ya) * 0.55 + 10);
  return [TREE_RAIL, ya, TREE_RAIL - bulge, ya, TREE_RAIL - bulge, yb, TREE_RAIL, yb];
}
