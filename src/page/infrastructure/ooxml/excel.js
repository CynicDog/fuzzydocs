// SPDX-License-Identifier: Apache-2.0
// An Excel workbook (SpreadsheetML): each sheet's cells at their real rows and columns, with their kind (number, date,
// text, true/false, error), bold, merged ranges, SUM formulas and Excel's own tables; then the tables found in each
// sheet (domain/tables), shown as a section a sheet in the order the workbook lists them. A cell shows the value Excel
// last calculated, not its formula. A date is a number with a date format, found through styles.xml, and is shown as
// a date; a percentage is shown with its sign.
//
// A workbook can hold millions of cells. Reading stops at CELL_MAX cells a file, and the document says so.

import { boxOf, detectTables } from "../../domain/tables/index.js";
import { Block, Unreadable } from "../../domain/vocabulary/index.js";
import { saxParse } from "../xml/index.js";
import { zipText } from "../zip/index.js";
import { relsOf } from "./package.js";

/** The most cells read from one workbook, all sheets together. */
export const CELL_MAX = 200000;

/** Excel's built-in number formats that are dates or times. */
const DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
const PERCENT_FORMATS = new Set([9, 10]);
/** A cell's kind, as stored in the compact cell lists. */
export const CELL_KINDS = Object.freeze(["text", "number", "date", "bool", "error"]);

/** Whether a format code shows a date or a time: a d, m, y, h or s outside quotes and brackets. */
function isDateCode(code) {
  const bare = code.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, "");
  return /[dmyhs]/i.test(bare) && !/^general$/i.test(bare.trim());
}

/**
 * The workbook's cell formats (styles.xml's cellXfs) and fonts: for each format its kind of number ("date", "percent"
 * or ""), its number format, its font and whether that is bold.
 */
async function cellFormats(zip, rels) {
  const rel = rels.find((r) => r.type === "styles" && !r.external);
  const out = { formats: [], fonts: [] };
  if (!rel || !zip.byName.has(rel.target)) return out;
  const custom = new Map();
  let inXfs = false, inFonts = false, font = null;
  saxParse(await zipText(zip, rel.target), {
    open(local, a) {
      if (local === "numFmt") custom.set(Number(a.numFmtId), String(a.formatCode || ""));
      else if (local === "fonts") inFonts = true;
      else if (local === "font" && inFonts) font = { name: "", size: 0, bold: false, italic: false, color: "" };
      else if (font && local === "b") font.bold = a.val !== "0" && a.val !== "false";
      else if (font && local === "i") font.italic = a.val !== "0" && a.val !== "false";
      else if (font && local === "sz") font.size = Number(a.val) || 0;
      else if (font && local === "name") font.name = a.val || "";
      else if (font && local === "color") font.color = a.rgb || (a.theme !== undefined ? "theme " + a.theme : "");
      else if (local === "cellXfs") inXfs = true;
      else if (local === "xf" && inXfs) {
        const id = Number(a.numFmtId || 0);
        const code = custom.get(id);
        out.formats.push({
          numFmtId: id,
          numFmt: code ?? (id ? "builtin " + id : "General"),
          fontId: Number(a.fontId || 0),
          kind: code !== undefined ? (isDateCode(code) ? "date" : code.includes("%") ? "percent" : "") : DATE_FORMATS.has(id) ? "date" : PERCENT_FORMATS.has(id) ? "percent" : "",
        });
      }
    },
    close(local) {
      if (local === "cellXfs") inXfs = false;
      else if (local === "fonts") inFonts = false;
      else if (local === "font" && font) { out.fonts.push(font); font = null; }
    },
  });
  for (const f of out.formats) f.bold = !!(out.fonts[f.fontId] && out.fonts[f.fontId].bold);
  return out;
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

/** Excel's own tables (ListObjects) of a sheet, from its relationships: each with its range, name and columns. */
async function excelTablesOf(zip, sheetPart, ids) {
  if (!ids.length) return [];
  const rels = await relsOf(zip, sheetPart);
  const out = [];
  for (const id of ids) {
    const rel = rels.find((r) => r.id === id && r.type === "table" && !r.external);
    if (!rel || !zip.byName.has(rel.target)) continue;
    const t = { name: "", ref: "", headerRows: 1, totalsRows: 0, columns: [] };
    saxParse(await zipText(zip, rel.target), {
      open(local, a) {
        if (local === "table") {
          t.name = a.displayName || a.name || "";
          t.ref = a.ref || "";
          t.headerRows = a.headerRowCount === undefined ? 1 : Number(a.headerRowCount);
          t.totalsRows = Number(a.totalsRowCount || 0) || (a.totalsRowShown === "1" ? 0 : 0);
        } else if (local === "tableColumn") t.columns.push(a.name || "");
      },
    });
    const box = boxOf(t.ref);
    if (box) out.push({ ...box, name: t.name, headerRows: t.headerRows, totalsRows: t.totalsRows, columns: t.columns });
  }
  return out;
}

/** A sheet's cells as compact lists, the way they travel from a worker: typed arrays and one list of values. */
function compact(cells) {
  const n = cells.length;
  const out = { r: new Int32Array(n), c: new Int32Array(n), v: new Array(n), kind: new Uint8Array(n), num: new Float64Array(n), bold: new Uint8Array(n), style: new Int32Array(n) };
  cells.forEach((x, i) => {
    out.r[i] = x.r;
    out.c[i] = x.c;
    out.v[i] = x.v;
    out.kind[i] = CELL_KINDS.indexOf(x.kind);
    out.num[i] = x.num ?? Number.NaN;
    out.bold[i] = x.bold ? 1 : 0;
    out.style[i] = x.s;
  });
  return out;
}

/**
 * Reads a workbook: its sheets' cells, the tables found in them, and its cell formats and fonts.
 * @param {{ byName: Map<string, unknown> }} zip
 * @param {string} main
 */
export async function readExcel(zip, main) {
  const rels = await relsOf(zip, main);
  const byId = new Map(rels.map((r) => [r.id, r]));
  const list = [];
  let date1904 = false;
  saxParse(await zipText(zip, main), {
    open(local, a) {
      if (local === "sheet") list.push({ name: a.name || "", rel: a["r:id"] || Object.entries(a).find(([k]) => k.endsWith(":id"))?.[1] || "", hidden: (a.state || "visible") !== "visible" });
      else if (local === "workbookPr") date1904 = a.date1904 === "1" || a.date1904 === "true";
    },
  });
  const styles = await cellFormats(zip, rels);
  const shared = await sharedStrings(zip, rels);
  const blocks = [], problems = [], sheets = [], tables = [];
  let count = 0, cut = false;
  for (const [i, s] of list.entries()) {
    const rel = byId.get(s.rel);
    if (!rel || rel.type !== "worksheet" || !zip.byName.has(rel.target)) continue;
    const cells = [], merges = [], tableIds = [];
    if (!cut) {
      let row = -1, col = -1, cell = null, inV = 0, inIs = 0, inT = 0, inF = 0;
      const sharedSum = new Map();
      saxParse(await zipText(zip, rel.target), {
        open(local, a) {
          if (local === "row") { row = a.r ? Number(a.r) - 1 : row + 1; col = -1; } else if (local === "c") {
            if (count >= CELL_MAX) { cut = true; return false; }
            col = a.r ? columnOf(a.r) : col + 1;
            if (a.r) row = Number(a.r.replace(/^[A-Z]+/i, "")) - 1;
            cell = { t: a.t || "n", s: Number(a.s || 0), v: "", is: "", f: "", si: null };
          } else if (local === "v") inV++;
          else if (local === "is") inIs++;
          else if (local === "t" && inIs) inT++;
          else if (local === "f" && cell) { inF++; if (a.t === "shared" && a.si !== undefined) cell.si = a.si; } else if (local === "mergeCell" && a.ref) { const b = boxOf(a.ref); if (b) merges.push(b); } else if (local === "tablePart") tableIds.push(a["r:id"] || Object.entries(a).find(([k]) => k.endsWith(":id"))?.[1] || "");
        },
        close(local) {
          if (local === "c" && cell) {
            const fmt = styles.formats[cell.s] || { kind: "", bold: false };
            let v = "", kind = "text", num = null;
            if (cell.t === "s") v = shared[Number(cell.v)] ?? "";
            else if (cell.t === "inlineStr") v = cell.is;
            else if (cell.t === "b") { v = cell.v === "1" ? "TRUE" : "FALSE"; kind = "bool"; } else if (cell.t === "e") { v = cell.v; kind = "error"; } else if (cell.t === "str" || cell.t === "d") v = cell.v;
            else if (cell.v !== "") {
              num = Number(cell.v);
              kind = fmt.kind === "date" ? "date" : "number";
              v = fmt.kind === "date" ? serialDate(num, date1904) : fmt.kind === "percent" ? shortNumber(num * 100) + "%" : shortNumber(cell.v);
            }
            /* a SUM formula, written here or in the shared formula this cell follows */
            let sum = /^\s*SUM\s*\(/i.test(cell.f);
            if (cell.si !== null) {
              if (cell.f) sharedSum.set(cell.si, sum);
              else sum = !!sharedSum.get(cell.si);
            }
            if (v !== "") { cells.push({ r: row, c: col, v, kind, num, bold: fmt.bold, s: cell.s, sum }); count++; }
            cell = null;
          } else if (local === "v") inV--;
          else if (local === "is") inIs--;
          else if (local === "t" && inT) inT--;
          else if (local === "f") inF--;
        },
        text(t) {
          if (!cell) return;
          if (inV) cell.v += t;
          else if (inIs && inT) cell.is += t;
          else if (inF) cell.f += t;
        },
      });
    }
    const excelTables = await excelTablesOf(zip, rel.target, tableIds.filter(Boolean));
    const found = detectTables({ name: s.name, cells, merges, excelTables });
    const inner = [];
    for (const t of found.tables) {
      inner.push({ type: Block.TABLE, rows: t.header ? [t.columns.map((c) => c.name), ...t.rows] : t.rows, header: t.header, table: tables.length, title: t.title, range: t.range, total: t.total, notes: t.notes, source: t.source });
      tables.push(t);
    }
    for (const n of found.notes) inner.push({ type: Block.PARAGRAPH, text: n });
    sheets.push({ name: s.name, index: i + 1, hidden: s.hidden, cells: compact(cells), merges });
    blocks.push({ type: Block.SECTION, role: "sheet", title: s.name, index: i + 1, hidden: s.hidden, blocks: inner });
  }
  if (cut) problems.push({ why: Unreadable.TOO_LARGE, detail: "cells:" + CELL_MAX });
  return { blocks, problems, sheets, tables, styles, links: rels.filter((r) => r.type === "hyperlink" && r.external).map((r) => ({ target: r.target, text: "" })) };
}
