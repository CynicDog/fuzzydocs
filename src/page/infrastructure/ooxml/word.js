// SPDX-License-Identifier: Apache-2.0
// A Word document (WordprocessingML) as blocks: its body's headings, paragraphs, lists and tables in order, then its
// headers and footers, footnotes, endnotes and comments, each as a section when it has text.
//
// A heading is found by its style, through styles.xml: a style named "heading N" or "Title", or one with an outline
// level. Style ids cannot be trusted: Korean Word names the first heading style "1", not "Heading1". A list item is a
// paragraph with numbering. Text inside `mc:Fallback` is skipped: it repeats the `mc:Choice` beside it.

import { Block } from "../../domain/vocabulary/index.js";
import { saxParse } from "../xml/index.js";
import { zipText } from "../zip/index.js";
import { relsOf } from "./package.js";

/**
 * The document's styles, from styles.xml: each with its id, type (paragraph, character, table, numbering), name, the
 * style it is based on, its outline level, font, size in points, bold and italic, and its heading level (1 to 9), which
 * a style based on a heading has too.
 */
async function wordStyles(zip, rels) {
  const rel = rels.find((r) => r.type === "styles" && !r.external);
  const levels = new Map(), list = [];
  if (!rel || !zip.byName.has(rel.target)) return { levels, list };
  const styles = new Map();
  let cur = null, inRun = 0;
  saxParse(await zipText(zip, rel.target), {
    open(local, a) {
      if (local === "style") cur = { id: a["w:styleId"] || "", type: a["w:type"] || "", name: "", outline: null, basedOn: "", font: "", size: null, bold: false, italic: false };
      else if (!cur) return;
      else if (local === "name") cur.name = String(a["w:val"] || "");
      else if (local === "outlineLvl") cur.outline = Number(a["w:val"]);
      else if (local === "basedOn") cur.basedOn = a["w:val"] || "";
      else if (local === "rPr") inRun++;
      else if (inRun && local === "rFonts") cur.font = a["w:eastAsia"] || a["w:ascii"] || a["w:hAnsi"] || cur.font;
      else if (inRun && local === "sz") cur.size = Number(a["w:val"]) / 2;
      else if (inRun && local === "b") cur.bold = a["w:val"] !== "0" && a["w:val"] !== "false";
      else if (inRun && local === "i") cur.italic = a["w:val"] !== "0" && a["w:val"] !== "false";
    },
    close(local) {
      if (local === "rPr") inRun = Math.max(0, inRun - 1);
      if (local === "style" && cur) { styles.set(cur.id, cur); cur = null; }
    },
  });
  const own = (s) => {
    const m = s.name.toLowerCase().match(/^heading\s*(\d)$/);
    if (m) return Number(m[1]);
    if (s.name.toLowerCase() === "title") return 1;
    if (s.outline !== null && s.outline >= 0 && s.outline < 9) return s.outline + 1;
    return 0;
  };
  for (const s of styles.values()) {
    let level = 0;
    for (let x = s, hops = 0; x && hops < 10 && !level; x = styles.get(x.basedOn), hops++) level = own(x);
    if (level) levels.set(s.id, level);
    list.push({ ...s, heading: level });
  }
  return { levels, list };
}

/**
 * The blocks of one WordprocessingML part (the body, a header, the footnotes...).
 * @param {string} xml
 * @param {Map<string, number>} levels
 * @returns {import("../../domain/document/model.js").DocBlock[]}
 */
export function wordBlocks(xml, levels) {
  const blocks = [], paras = [], tables = [];
  let inText = 0, inRun = 0, inProps = 0, skip = 0;
  const emit = (b) => {
    if (tables.length) {
      const t = tables[tables.length - 1];
      if (t.cell) t.cell.push(b.text ?? (b.items ? b.items.join("\n") : ""));
      return;
    }
    const last = blocks[blocks.length - 1];
    if (b.type === Block.LIST && last && last.type === Block.LIST) last.items.push(...b.items);
    else blocks.push(b);
  };
  saxParse(xml, {
    open(local, a, q) {
      if (skip) { if (local === "Fallback") skip++; return; }
      if (local === "Fallback") { skip = 1; return; }
      if (q.startsWith("m:")) return;
      switch (local) {
        case "p": paras.push({ text: "", style: "", outline: null, list: false }); break;
        case "pPr": case "rPr": inProps++; break;
        case "pStyle": if (paras.length && inProps) paras[paras.length - 1].style = a["w:val"] || ""; break;
        case "outlineLvl": if (paras.length && inProps) paras[paras.length - 1].outline = Number(a["w:val"]); break;
        case "numPr": if (paras.length && inProps) paras[paras.length - 1].list = true; break;
        case "r": inRun++; break;
        case "t": if (inRun || !inProps) inText++; break;
        case "tab": if (inRun && !inProps && paras.length) paras[paras.length - 1].text += "\t"; break;
        case "br": case "cr": if (inRun && !inProps && paras.length) paras[paras.length - 1].text += "\n"; break;
        case "noBreakHyphen": if (inRun && paras.length) paras[paras.length - 1].text += "-"; break;
        case "tbl": tables.push({ rows: [], row: null, cell: null }); break;
        case "tr": if (tables.length) tables[tables.length - 1].row = []; break;
        case "tc": if (tables.length) tables[tables.length - 1].cell = []; break;
        default:
      }
    },
    close(local, q) {
      if (skip) { if (local === "Fallback") skip--; return; }
      if (q.startsWith("m:")) return;
      switch (local) {
        case "pPr": case "rPr": inProps = Math.max(0, inProps - 1); break;
        case "r": inRun = Math.max(0, inRun - 1); break;
        case "t": inText = Math.max(0, inText - 1); break;
        case "p": {
          const p = paras.pop();
          if (!p) break;
          const text = p.text.replace(/[ \t]+$/g, "").replace(/^\n+|\n+$/g, "");
          if (!text.trim()) break;
          const level = levels.get(p.style) || (p.outline !== null && p.outline < 9 ? p.outline + 1 : 0);
          if (level) emit({ type: Block.HEADING, level: Math.min(level, 6), text: text.replace(/\s+/g, " ") });
          else if (p.list) emit({ type: Block.LIST, items: [text] });
          else emit({ type: Block.PARAGRAPH, text });
          break;
        }
        case "tc": {
          const t = tables[tables.length - 1];
          if (t && t.row && t.cell) t.row.push(t.cell.join("\n"));
          if (t) t.cell = null;
          break;
        }
        case "tr": {
          const t = tables[tables.length - 1];
          if (t && t.row) t.rows.push(t.row);
          if (t) t.row = null;
          break;
        }
        case "tbl": {
          const t = tables.pop();
          if (!t || !t.rows.length) break;
          /* a table inside a table cell becomes that cell's text, a row a line */
          if (tables.length) emit({ type: Block.PARAGRAPH, text: t.rows.map((r) => r.join(" | ")).join("\n") });
          else emit({ type: Block.TABLE, rows: t.rows, header: true });
          break;
        }
        default:
      }
    },
    text(s) {
      if (!skip && inText && paras.length) paras[paras.length - 1].text += s;
    },
  });
  return blocks;
}

/** The roles of a document's other parts, in the order the reader shows them. */
const OTHER_PARTS = [["header", "headers"], ["footer", "headers"], ["footnotes", "footnotes"], ["endnotes", "endnotes"], ["comments", "comments"]];

/**
 * Reads a Word document's main part and the parts it names.
 * @param {{ byName: Map<string, unknown> }} zip
 * @param {string} main
 * @returns {Promise<{ blocks: import("../../domain/document/model.js").DocBlock[], links: { target: string, text: string }[] }>}
 */
export async function readWord(zip, main) {
  const rels = await relsOf(zip, main);
  const { levels, list: styles } = await wordStyles(zip, rels);
  const blocks = wordBlocks(await zipText(zip, main), levels);
  const extra = new Map();
  for (const [type, role] of OTHER_PARTS) {
    for (const r of rels.filter((x) => x.type === type && !x.external && zip.byName.has(x.target))) {
      const got = wordBlocks(await zipText(zip, r.target), levels);
      if (got.length) extra.set(role, [...(extra.get(role) || []), ...got]);
    }
  }
  for (const [role, list] of extra) blocks.push({ type: Block.SECTION, role, title: "", blocks: list });
  const links = rels.filter((r) => r.type === "hyperlink" && r.external).map((r) => ({ target: r.target, text: "" }));
  return { blocks, links, styles: { word: styles } };
}
