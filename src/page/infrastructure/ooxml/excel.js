// SPDX-License-Identifier: Apache-2.0
// An Excel workbook (SpreadsheetML) as one section a sheet, each holding the sheet's cells as a table, in the order the
// workbook lists its sheets. A cell shows the value Excel last calculated, not its formula. A date is a number with a
// date format, found through styles.xml, and is shown as a date; a percentage is shown with its sign.
//
// A workbook can hold millions of cells. Reading stops at CELL_MAX cells a file, and the document says so.

import { Block, Unreadable } from "../../domain/vocabulary/index.js";
import { saxParse } from "../xml/index.js";
import { zipText } from "../zip/index.js";
import { relsOf } from "./package.js";

/** The most cells read from one workbook, all sheets together. */
export const CELL_MAX = 200000;

/** Excel's built-in number formats that are dates or times. */
const DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
const PERCENT_FORMATS = new Set([9, 10]);

/** Whether a format code shows a date or a time: a d, m, y, h or s outside quotes and brackets. */
function isDateCode(code) {
  const bare = code.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, "");
  return /[dmyhs]/i.test(bare) && !/^general$/i.test(bare.trim());
}

/** Each cell style's kind of number: "date", "percent" or "". */
async function numberKinds(zip, rels) {
  const rel = rels.find((r) => r.type === "styles" && !r.external);
  const kinds = [];
  if (!rel || !zip.byName.has(rel.target)) return kinds;
  const custom = new Map();
  let inXfs = false;
  saxParse(await zipText(zip, rel.target), {
    open(local, a) {
      if (local === "numFmt") custom.set(Number(a.numFmtId), String(a.formatCode || ""));
      else if (local === "cellXfs") inXfs = true;
      else if (local === "xf" && inXfs) {
        const id = Number(a.numFmtId || 0);
        const code = custom.get(id);
        kinds.push(code !== undefined ? (isDateCode(code) ? "date" : code.includes("%") ? "percent" : "") : DATE_FORMATS.has(id) ? "date" : PERCENT_FORMATS.has(id) ? "percent" : "");
      }
    },
    close(local) { if (local === "cellXfs") inXfs = false; },
  });
  return kinds;
}

/** The shared strings, each the text of its runs; phonetic guides (`rPh`) left out. */
async function sharedStrings(zip, rels) {
  const rel = rels.find((r) => r.type === "sharedStrings" && !r.external);
  const out = [];
  if (!rel || !zip.byName.has(rel.target)) return out;
  let cur = null, inT = 0, inPh = 0;
  saxParse(await zipText(zip, rel.target), {
    open(local) {
      if (local === "si") cur = "";
      else if (local === "rPh") inPh++;
      else if (local === "t") inT++;
    },
    close(local) {
      if (local === "si") { out.push(cur ?? ""); cur = null; } else if (local === "rPh") inPh--; else if (local === "t") inT--;
    },
    text(s) { if (cur !== null && inT && !inPh) cur += s; },
  });
  return out;
}

/** A column's index from a cell reference: `B7` is 1. */
function columnOf(ref) {
  let n = 0;
  for (let i = 0; i < ref.length; i++) {
    const c = ref.charCodeAt(i);
    if (c < 65 || c > 90) break;
    n = n * 26 + (c - 64);
  }
  return n - 1;
}

/** A date serial number as a date, and its time when it has one. */
export function serialDate(serial, date1904) {
  const ms = Math.round((serial + (date1904 ? 1462 : 0)) * 86400000) + Date.UTC(1899, 11, 30);
  if (!Number.isFinite(ms)) return String(serial);
  const iso = new Date(ms).toISOString();
  return serial % 1 ? iso.slice(0, 16).replace("T", " ") : iso.slice(0, 10);
}

/** A number as Excel would show it in General format: at most 10 significant digits after the point. */
function shortNumber(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  return Number.isInteger(n) ? String(n) : String(Number(n.toPrecision(12)));
}

/**
 * Reads a workbook's sheets.
 * @param {{ byName: Map<string, unknown> }} zip
 * @param {string} main
 */
export async function readExcel(zip, main) {
  const rels = await relsOf(zip, main);
  const byId = new Map(rels.map((r) => [r.id, r]));
  const sheets = [];
  let date1904 = false;
  saxParse(await zipText(zip, main), {
    open(local, a) {
      if (local === "sheet") sheets.push({ name: a.name || "", rel: a["r:id"] || Object.entries(a).find(([k]) => k.endsWith(":id"))?.[1] || "", hidden: (a.state || "visible") !== "visible" });
      else if (local === "workbookPr") date1904 = a.date1904 === "1" || a.date1904 === "true";
    },
  });
  const kinds = await numberKinds(zip, rels);
  const shared = await sharedStrings(zip, rels);
  const blocks = [], problems = [];
  let cells = 0, cut = false;
  for (const [i, s] of sheets.entries()) {
    const rel = byId.get(s.rel);
    if (!rel || rel.type !== "worksheet" || !zip.byName.has(rel.target)) continue;
    const rows = [];
    if (!cut) {
      let row = null, col = -1, cell = null, inV = 0, inIs = 0, inT = 0;
      saxParse(await zipText(zip, rel.target), {
        open(local, a) {
          if (local === "row") { row = []; col = -1; rows[Number(a.r || rows.length + 1) - 1] = row; } else if (local === "c" && row) {
            if (cells >= CELL_MAX) { cut = true; return false; }
            col = a.r ? columnOf(a.r) : col + 1;
            cell = { t: a.t || "n", s: Number(a.s || 0), v: "", is: "" };
          } else if (local === "v") inV++;
          else if (local === "is") inIs++;
          else if (local === "t" && inIs) inT++;
        },
        close(local) {
          if (local === "c" && cell && row) {
            let v = "";
            if (cell.t === "s") v = shared[Number(cell.v)] ?? "";
            else if (cell.t === "inlineStr") v = cell.is;
            else if (cell.t === "b") v = cell.v === "1" ? "TRUE" : "FALSE";
            else if (cell.t === "str" || cell.t === "e" || cell.t === "d") v = cell.v;
            else if (cell.v !== "") {
              const kind = kinds[cell.s] || "";
              v = kind === "date" ? serialDate(Number(cell.v), date1904) : kind === "percent" ? shortNumber(Number(cell.v) * 100) + "%" : shortNumber(cell.v);
            }
            if (v !== "") { row[col] = v; cells++; }
            cell = null;
          } else if (local === "v") inV--;
          else if (local === "is") inIs--;
          else if (local === "t" && inT) inT--;
          else if (local === "row") row = null;
        },
        text(t) {
          if (!cell) return;
          if (inV) cell.v += t;
          else if (inIs && inT) cell.is += t;
        },
      });
    }
    /* sparse cells filled with "", a run of empty rows shown as one (a stray cell at row 1,000,000 makes no million
       rows), trailing empty rows and columns dropped */
    let width = 0, prev = -1;
    const dense = [];
    for (const key of Object.keys(rows)) {
      const r = Number(key), src = rows[r];
      if (r > prev + 1 && dense.length) dense.push([]);
      prev = r;
      const d = [];
      for (let c = 0; c < src.length; c++) d.push(src[c] ?? "");
      while (d.length && d[d.length - 1] === "") d.pop();
      if (!d.length && dense.length && !dense[dense.length - 1].length) continue;
      width = Math.max(width, d.length);
      dense.push(d);
    }
    while (dense.length && !dense[dense.length - 1].length) dense.pop();
    for (const d of dense) while (d.length < width) d.push("");
    blocks.push({ type: Block.SECTION, role: "sheet", title: s.name, index: i + 1, hidden: s.hidden, blocks: dense.length ? [{ type: Block.TABLE, rows: dense, header: true }] : [] });
  }
  if (cut) problems.push({ why: Unreadable.TOO_LARGE, detail: "cells:" + CELL_MAX });
  return { blocks, problems, links: rels.filter((r) => r.type === "hyperlink" && r.external).map((r) => ({ target: r.target, text: "" })) };
}
