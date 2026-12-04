// SPDX-License-Identifier: Apache-2.0
// A presentation (PresentationML) as one section a slide, in the order the presentation lists them (not the order of
// the slide files' names, which moving a slide does not change). A slide's title is the text of its title placeholder;
// each other shape's paragraphs are a paragraph, or a list when there are more than one; a table is a table. The
// speaker notes are the notes slide's body placeholder. Slide numbers, dates and footers are left out.

import { Block } from "../../domain/vocabulary/index.js";
import { saxParse } from "../xml/index.js";
import { zipText } from "../zip/index.js";
import { relsOf } from "./package.js";

const NOISE = new Set(["sldNum", "dt", "ftr", "sldImg", "hdr"]);

/**
 * The shapes of one slide or notes slide: each with its placeholder type and its paragraphs, and the tables.
 * @param {string} xml
 * @returns {{ shapes: { ph: string | null, paras: string[] }[], tables: string[][][] }}
 */
export function slideShapes(xml) {
  const shapes = [], tables = [];
  let shape = null, para = null, inT = 0, skip = 0, table = null, row = null, cell = null;
  saxParse(xml, {
    open(local, a) {
      if (skip) { if (local === "Fallback") skip++; return; }
      switch (local) {
        case "Fallback": skip = 1; break;
        case "sp": shape = { ph: null, paras: [] }; break;
        case "ph": if (shape) shape.ph = a.type || "body"; break;
        case "p": para = ""; break;
        case "t": inT++; break;
        case "br": if (para !== null) para += "\n"; break;
        case "tbl": table = []; break;
        case "tr": row = []; break;
        case "tc": cell = []; break;
        default:
      }
    },
    close(local) {
      if (skip) { if (local === "Fallback") skip--; return; }
      switch (local) {
        case "t": inT = Math.max(0, inT - 1); break;
        case "p": {
          const text = (para || "").trim();
          if (text) {
            if (cell) cell.push(text);
            else if (shape) shape.paras.push(text);
          }
          para = null;
          break;
        }
        case "sp": if (shape) shapes.push(shape); shape = null; break;
        case "tc": if (row && cell) row.push(cell.join("\n")); cell = null; break;
        case "tr": if (table && row) table.push(row); row = null; break;
        case "tbl": if (table && table.length) tables.push(table); table = null; break;
        default:
      }
    },
    text(s) { if (!skip && inT && para !== null) para += s; },
  });
  return { shapes, tables };
}

/**
 * Reads a presentation's slides and their notes.
 * @param {{ byName: Map<string, unknown> }} zip
 * @param {string} main
 */
export async function readPowerPoint(zip, main) {
  const rels = await relsOf(zip, main);
  const byId = new Map(rels.map((r) => [r.id, r]));
  const order = [];
  saxParse(await zipText(zip, main), {
    open(local, a) {
      if (local === "sldId") order.push(a["r:id"] || Object.entries(a).find(([k]) => k.endsWith(":id"))?.[1] || "");
    },
  });
  const blocks = [], links = [];
  for (const [i, id] of order.entries()) {
    const rel = byId.get(id);
    if (!rel || rel.type !== "slide" || !zip.byName.has(rel.target)) continue;
    const { shapes, tables } = slideShapes(await zipText(zip, rel.target));
    const titleShape = shapes.find((s) => s.ph === "title" || s.ph === "ctrTitle");
    const title = titleShape ? titleShape.paras.join(" ") : "";
    const body = [];
    for (const s of shapes) {
      if (s === titleShape || NOISE.has(s.ph) || !s.paras.length) continue;
      body.push(s.paras.length > 1 ? { type: Block.LIST, items: s.paras } : { type: Block.PARAGRAPH, text: s.paras[0] });
    }
    for (const t of tables) body.push({ type: Block.TABLE, rows: t, header: true });
    const slideRels = await relsOf(zip, rel.target);
    let notes = "";
    const noteRel = slideRels.find((r) => r.type === "notesSlide" && !r.external && zip.byName.has(r.target));
    if (noteRel) {
      const n = slideShapes(await zipText(zip, noteRel.target));
      notes = n.shapes.filter((s) => s.ph === "body").flatMap((s) => s.paras).join("\n");
    }
    for (const r of slideRels) if (r.type === "hyperlink" && r.external) links.push({ target: r.target, text: "" });
    blocks.push({ type: Block.SECTION, role: "slide", title, index: i + 1, blocks: body, notes });
  }
  return { blocks, links };
}
