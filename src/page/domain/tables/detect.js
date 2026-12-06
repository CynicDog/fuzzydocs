// SPDX-License-Identifier: Apache-2.0
// The tables in a sheet: a sheet often holds several, put "here and there", with a title above one, a note under
// another, a total row at the bottom. They are found by rules, no model, after these sources (docs/02-reading-documents.md):
// Excel's CurrentRegion (a block bounded by blank rows and columns); Chen and Cafarella's frame finder (each row a
// title, header, data or footnote); TableSense (AAAI 2019) for blank rows inside a table and total rows;
// SpreadsheetLLM's structural anchors and candidate filters; and TIRS for notes attached to the nearest table.
//
// 1. Excel's own tables (ListObjects, "Format as Table") are taken as Excel defines them.
// 2. Every other cell with a value, and every cell of a merged range, is occupied.
// 3. Islands: each row's runs of occupied cells are joined with the runs overlapping them in the next row (run-length
//    union-find), so a blank row or a blank column separates two islands.
// 4. Two islands one blank row apart are one table when their columns overlap by 80% or more, their types agree, and
//    the lower one does not begin with a header.
// 5. An island is split where a header-like row follows numeric rows (a second table stacked with no gap).
// 6. Its first rows are a title (one cell of text) and a header (distinct text over columns of consistent type, or
//    bold over plain); its last rows footnotes (one text cell, or "※", "Note"...); a last row reading 합계 or Total,
//    or of SUM formulas, is its total.
// 7. What is smaller than 2 by 2, or filled under 30%, is a note, attached to the nearest table.

/**
 * A cell of a sheet, at its real row and column (0-based).
 * @typedef {{ r: number, c: number, v: string, kind: "number" | "date" | "text" | "bool" | "error", bold?: boolean, sum?: boolean }} SheetCell
 * @typedef {{ r0: number, c0: number, r1: number, c1: number }} Box
 * @typedef {{ name: string, cells: SheetCell[], merges?: Box[], excelTables?: (Box & { name: string, headerRows: number, totalsRows: number, columns: string[] })[] }} Sheet
 * @typedef {{ source: string, sheet?: string, range?: string, box?: Box, title: string, columns: { name: string, type: string }[],
 *   rows: string[][], header: boolean, total: boolean, notes: string[], confidence: number, name?: string }} FoundTable
 */

const TOTAL_RE = /^\s*(합계|소계|총계|총합|계|누계|total|totals|sum|grand total|subtotal)\b/i;
const NOTE_RE = /^\s*(※|\*|주\s*[:)\d.]|주\)|note|notes|source|출처|비고|참고|단위\s*[:：])/i;

/** A column's letters: 0 is A, 26 is AA. */
export function columnName(c) {
  let s = "";
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
/** A box in A1 notation: "B3:F20". */
export function rangeOf(b) {
  return columnName(b.c0) + (b.r0 + 1) + (b.r1 > b.r0 || b.c1 > b.c0 ? ":" + columnName(b.c1) + (b.r1 + 1) : "");
}
/** A box from A1 notation; null when it is not one. */
export function boxOf(ref) {
  const m = String(ref).toUpperCase().match(/^\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/);
  if (!m) return null;
  const col = (letters) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  const b = { r0: Number(m[2]) - 1, c0: col(m[1]), r1: Number(m[4] || m[2]) - 1, c1: col(m[3] || m[1]) };
  return { r0: Math.min(b.r0, b.r1), c0: Math.min(b.c0, b.c1), r1: Math.max(b.r0, b.r1), c1: Math.max(b.c0, b.c1) };
}

const isNumberish = (k) => k === "number" || k === "date";

/** The sheet's cells by position, merged ranges filled with an empty, occupied cell. */
function gridOf(sheet) {
  const at = new Map();
  for (const cell of sheet.cells) if (String(cell.v).trim() !== "") at.set(cell.r + "," + cell.c, cell);
  for (const m of sheet.merges || []) {
    const anchor = at.get(m.r0 + "," + m.c0);
    for (let r = m.r0; r <= m.r1; r++) {
      for (let c = m.c0; c <= m.c1; c++) {
        const k = r + "," + c;
        if (!at.has(k)) at.set(k, { r, c, v: "", kind: "text", merged: true, bold: anchor ? anchor.bold : false });
      }
    }
  }
  return at;
}

/** The islands of occupied cells, by run-length union-find; each as its box. */
function islandsOf(at) {
  const rows = new Map();
  for (const cell of at.values()) {
    if (!rows.has(cell.r)) rows.set(cell.r, []);
    rows.get(cell.r).push(cell.c);
  }
  const runs = [], parent = [];
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
  const byRow = new Map();
  for (const r of [...rows.keys()].sort((a, b) => a - b)) {
    const cols = rows.get(r).sort((a, b) => a - b), here = [];
    for (let i = 0; i < cols.length;) {
      let j = i;
      while (j + 1 < cols.length && cols[j + 1] === cols[j] + 1) j++;
      const id = runs.length;
      runs.push({ r, c0: cols[i], c1: cols[j] });
      parent.push(id);
      here.push(id);
      for (const p of byRow.get(r - 1) || []) if (runs[p].c0 <= cols[j] && runs[p].c1 >= cols[i]) union(p, id);
      i = j + 1;
    }
    byRow.set(r, here);
  }
  const boxes = new Map();
  runs.forEach((run, i) => {
    const k = find(i);
    const b = boxes.get(k);
    if (!b) boxes.set(k, { r0: run.r, r1: run.r, c0: run.c0, c1: run.c1 });
    else { b.r0 = Math.min(b.r0, run.r); b.r1 = Math.max(b.r1, run.r); b.c0 = Math.min(b.c0, run.c0); b.c1 = Math.max(b.c1, run.c1); }
  });
  return [...boxes.values()].sort((a, b) => a.r0 - b.r0 || a.c0 - b.c0);
}

/** The cells of one row of a box, as a list (missing ones as null). */
function rowCells(at, b, r) {
  const out = [];
  for (let c = b.c0; c <= b.c1; c++) out.push(at.get(r + "," + c) || null);
  return out;
}
const filled = (cells) => cells.filter((x) => x && (x.v !== "" || x.merged));
const valued = (cells) => cells.filter((x) => x && x.v !== "");

/** Whether a row reads as a header: dense, all text, distinct. */
function headerLike(cells) {
  const v = valued(cells);
  if (v.length < 2 && cells.length > 1) return false;
  if (filled(cells).length < Math.ceil(cells.length * 0.5)) return false;
  if (v.some((x) => x.kind !== "text")) return false;
  const names = v.map((x) => x.v.trim().toLowerCase());
  return new Set(names).size === names.length && !TOTAL_RE.test(v[0].v);
}
/** For each column of the rows, its majority kind among the values, or "" with none. */
function columnKinds(rowsOfCells, width) {
  const out = [];
  for (let c = 0; c < width; c++) {
    const count = new Map();
    let n = 0;
    for (const row of rowsOfCells) {
      const x = row[c];
      if (!x || x.v === "") continue;
      n++;
      count.set(x.kind, (count.get(x.kind) || 0) + 1);
    }
    let best = "", bestN = 0;
    for (const [k, m] of count) if (m > bestN) { best = k; bestN = m; }
    out.push(n && bestN / n >= 0.6 ? best : n ? "text" : "");
  }
  return out;
}
/** Whether a header row stands over its data: a numeric column under text, or bold over plain. */
function headerOver(head, data) {
  if (!headerLike(head) || !data.length) return false;
  const kinds = columnKinds(data, head.length);
  if (kinds.some((k) => isNumberish(k))) return true;
  const headBold = valued(head).every((x) => x.bold);
  const dataBold = data.some((row) => valued(row).some((x) => x.bold));
  if (headBold && !dataBold) return true;
  /* a table of text only: its first row is its header when it has no empty cell, there are two rows or more under it,
     and none of its names comes back in its column below (a header names a column once) */
  if (data.length < 2 || valued(head).length !== head.length) return false;
  return head.every((h, c) => !data.some((row) => row[c] && row[c].v.trim().toLowerCase() === h.v.trim().toLowerCase()));
}
const isTitleRow = (cells, width) => {
  const v = valued(cells);
  return width > 1 && v.length === 1 && v[0].kind === "text";
};
const isNoteRow = (cells, width) => {
  const v = valued(cells);
  return v.length >= 1 && v[0].kind === "text" && (NOTE_RE.test(v[0].v) || (v.length === 1 && width > 2 && v[0].v.length > 12));
};

/** Two stacked islands one blank row apart that are one table (TableSense's blank row inside a table). */
function mergeAcrossBlank(at, boxes) {
  const out = [];
  for (const b of boxes) {
    const prev = out.find((p) => b.r0 === p.r1 + 2);
    if (prev) {
      const overlap = Math.min(prev.c1, b.c1) - Math.max(prev.c0, b.c0) + 1;
      const wide = Math.max(prev.c1 - prev.c0, b.c1 - b.c0) + 1;
      const top = rowCells(at, prev, prev.r1), first = rowCells(at, { ...b, c0: prev.c0, c1: prev.c1 }, b.r0);
      const agree = columnKinds([top], top.length).every((k, i) => !k || !columnKinds([first], first.length)[i] || k === columnKinds([first], first.length)[i]);
      if (overlap / wide >= 0.8 && agree && !headerLike(rowCells(at, b, b.r0)) && prev.r1 - prev.r0 >= 1) {
        prev.r1 = b.r1;
        prev.c0 = Math.min(prev.c0, b.c0);
        prev.c1 = Math.max(prev.c1, b.c1);
        continue;
      }
    }
    out.push({ ...b });
  }
  return out;
}

/** Unique, non-empty column names. */
function namesOf(cells, width) {
  const used = new Map();
  const out = [];
  for (let c = 0; c < width; c++) {
    let name = cells && cells[c] && cells[c].v ? cells[c].v.replace(/\s+/g, " ").trim() : "";
    if (!name) name = "column_" + (c + 1);
    const n = used.get(name) || 0;
    used.set(name, n + 1);
    out.push(n ? name + "_" + (n + 1) : name);
  }
  return out;
}

/**
 * Reads one island into a table, or into notes when it is not one.
 * @returns {{ tables: FoundTable[], notes: { box: Box, text: string }[] }}
 */
function readIsland(at, sheetName, b, merges) {
  const width = b.c1 - b.c0 + 1;
  let r0 = b.r0, r1 = b.r1;
  const notes = [];
  let title = "";
  /* a title: one cell of text over a wider block */
  if (r1 > r0 && isTitleRow(rowCells(at, b, r0), width)) {
    title = valued(rowCells(at, b, r0))[0].v.trim();
    r0++;
  }
  /* footnotes, from the bottom up */
  while (r1 > r0 + 1 && isNoteRow(rowCells(at, b, r1), width) && valued(rowCells(at, b, r1)).length === 1) {
    notes.unshift(valued(rowCells(at, b, r1))[0].v.trim());
    r1--;
  }
  const rows = [];
  for (let r = r0; r <= r1; r++) rows.push({ r, cells: rowCells(at, b, r) });
  const empty = { tables: [], notes: [] };
  /* split at a header-like row that follows numeric rows and stands over data */
  const parts = [];
  let start = 0;
  for (let i = 2; i < rows.length - 1; i++) {
    const before = rows[i - 1].cells;
    if (valued(before).some((x) => isNumberish(x.kind)) && headerOver(rows[i].cells, rows.slice(i + 1, i + 4).map((x) => x.cells))) {
      parts.push(rows.slice(start, i));
      start = i;
    }
  }
  parts.push(rows.slice(start));
  for (const [pi, part] of parts.entries()) {
    if (!part.length) continue;
    const box = { r0: part[0].r, r1: part[part.length - 1].r, c0: b.c0, c1: b.c1 };
    const cellsOfRows = part.map((x) => x.cells);
    const fill = cellsOfRows.reduce((s, row) => s + filled(row).length, 0) / (cellsOfRows.length * width);
    let headRows = 0;
    let names = null;
    /* a two-row header: merged cells across columns over a row of names */
    const spans = (merges || []).filter((m) => m.r0 === box.r0 && m.r1 === box.r0 && m.c1 > m.c0 && m.c0 >= b.c0 && m.c1 <= b.c1);
    if (spans.length && cellsOfRows.length > 2 && headerOver(cellsOfRows[1], cellsOfRows.slice(2))) {
      const top = cellsOfRows[0], second = cellsOfRows[1];
      const group = [];
      for (let c = 0; c < width; c++) {
        const m = spans.find((s) => s.c0 <= b.c0 + c && s.c1 >= b.c0 + c);
        group.push(m ? (at.get(m.r0 + "," + m.c0) || { v: "" }).v : top[c] ? top[c].v : "");
      }
      names = namesOf(second.map((x, c) => ({ v: [group[c], x ? x.v : ""].filter(Boolean).join(" / ") })), width);
      headRows = 2;
    } else if (cellsOfRows.length > 1 && headerOver(cellsOfRows[0], cellsOfRows.slice(1))) {
      names = namesOf(cellsOfRows[0], width);
      headRows = 1;
    }
    const data = cellsOfRows.slice(headRows);
    const kinds = columnKinds(data, width);
    const consistent = kinds.some((k) => isNumberish(k) || k === "bool");
    const big = cellsOfRows.length >= 2 && width >= 2;
    if (!big || fill < 0.3 || (!headRows && !consistent)) {
      for (const row of cellsOfRows) {
        const text = valued(row).map((x) => x.v.trim()).join("  ");
        if (text) empty.notes.push({ box, text });
      }
      if (title) empty.notes.unshift({ box, text: title });
      for (const n of notes) empty.notes.push({ box, text: n });
      title = "";
      notes.length = 0;
      continue;
    }
    const last = data[data.length - 1];
    const lastV = last ? valued(last) : [];
    const total = !!(data.length > 1 && lastV.length && (TOTAL_RE.test(lastV[0].v) || (lastV.some((x) => x.sum) && lastV.filter((x) => isNumberish(x.kind)).every((x) => x.sum))));
    const types = kinds.map((k) => k || "text");
    const headerScore = headRows ? 0.25 : 0;
    const typeScore = consistent ? 0.15 : 0;
    empty.tables.push({
      source: "sheet",
      sheet: sheetName,
      box,
      range: rangeOf(box),
      title: pi === 0 ? title : "",
      columns: (names || namesOf(null, width)).map((name, i) => ({ name, type: types[i] })),
      rows: data.map((row) => row.map((x) => (x ? x.v : ""))),
      header: headRows > 0,
      total,
      notes: pi === parts.length - 1 ? [...notes] : [],
      confidence: Math.round((0.45 + headerScore + typeScore + Math.min(0.15, fill * 0.15)) * 100) / 100,
    });
  }
  return empty;
}

/**
 * The tables of a sheet, in reading order (top to bottom, then left to right), and the notes that are no table's.
 * @param {Sheet} sheet
 * @returns {{ tables: FoundTable[], notes: string[] }}
 */
export function detectTables(sheet) {
  const tables = [];
  const excelCells = new Set();
  const all = gridOf(sheet);
  for (const t of sheet.excelTables || []) {
    const width = t.c1 - t.c0 + 1, headerRows = t.headerRows ?? 1, totalsRows = t.totalsRows || 0;
    const rows = [];
    for (let r = t.r0; r <= t.r1; r++) {
      const row = [];
      for (let c = t.c0; c <= t.c1; c++) {
        excelCells.add(r + "," + c);
        const x = all.get(r + "," + c);
        row.push(x ? x.v : "");
      }
      rows.push(row);
    }
    const head = headerRows ? rows[0] : null;
    const names = t.columns && t.columns.length === width ? namesOf(t.columns.map((v) => ({ v })), width) : namesOf(head && head.map((v) => ({ v })), width);
    const data = rows.slice(headerRows);
    const kinds = columnKinds(data.map((row, i) => row.map((_v, c) => all.get(t.r0 + headerRows + i + "," + (t.c0 + c)) || null)), width);
    tables.push({ source: "excel", sheet: sheet.name, name: t.name, box: { r0: t.r0, c0: t.c0, r1: t.r1, c1: t.c1 }, range: rangeOf(t), title: t.name || "", columns: names.map((name, i) => ({ name, type: kinds[i] || "text" })), rows: data, header: headerRows > 0, total: totalsRows > 0, notes: [], confidence: 1 });
  }
  const rest = new Map([...all].filter(([k]) => !excelCells.has(k)));
  const islands = mergeAcrossBlank(rest, islandsOf(rest));
  const loose = [];
  /* a title a blank row above an island, alone on its row, is that island's title */
  const used = new Set();
  for (const b of islands) {
    const got = readIsland(rest, sheet.name, b, sheet.merges);
    tables.push(...got.tables);
    loose.push(...got.notes);
  }
  for (const n of loose) {
    const below = tables.filter((t) => t.source === "sheet" && !t.title && t.box.r0 - n.box.r1 >= 1 && t.box.r0 - n.box.r1 <= 2 && n.box.c0 >= t.box.c0 - 1 && n.box.c0 <= t.box.c1)
      .sort((a, b) => a.box.r0 - b.box.r0)[0];
    if (below && n.box.r0 === n.box.r1 && !used.has(below)) {
      below.title = n.text;
      used.add(below);
      n.taken = true;
    }
  }
  const notes = [];
  for (const n of loose.filter((x) => !x.taken)) {
    /* a note right under a table (one or two rows down, over its columns) is that table's */
    const above = tables.filter((t) => t.box && n.box.r0 - t.box.r1 >= 1 && n.box.r0 - t.box.r1 <= 2 && n.box.c0 >= t.box.c0 - 1 && n.box.c0 <= t.box.c1)
      .sort((a, b) => b.box.r1 - a.box.r1)[0];
    if (above) above.notes.push(n.text);
    else notes.push(n.text);
  }
  tables.sort((a, b) => a.box.r0 - b.box.r0 || a.box.c0 - b.box.c0);
  return { tables, notes };
}

/**
 * A table's columns' types from its rows of text (for a Word, PowerPoint, Markdown or CSV table, whose cells are
 * text): number when 60% of a column's values read as numbers, date when as dates.
 * @param {string[][]} rows
 */
export function typesOfRows(rows) {
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
  const kindOf = (s) => {
    const t = String(s).trim();
    if (/^[-+(]?[\d,]*\.?\d+%?\)?$/.test(t.replace(/\s/g, ""))) return "number";
    if (/^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/.test(t)) return "date";
    if (/^(true|false)$/i.test(t)) return "bool";
    return "text";
  };
  return columnKinds(rows.map((r) => r.map((v) => ({ v: String(v ?? ""), kind: kindOf(v ?? "") }))), width).map((k) => k || "text");
}
