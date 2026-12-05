// SPDX-License-Identifier: Apache-2.0
// A document's text in passages, each with its place: what search, Ask and the export answer with, rather than a whole
// file. A passage is:
// - the text under a heading, up to about PASSAGE_MAX characters (a long one is cut between blocks, and a block longer
//   than that between sentences);
// - a table: its title and its rows as "a | b | c" (the first PASSAGE_ROWS);
// - a slide, a page or a chat turn at most: a section's passages never run into the next section's; a slide's notes
//   are a passage of their own.
// Its place says where it is: the page, slide, sheet (with the table's range) or chat it is in, the heading it is under,
// its first line (as `linesOf` numbers them) and the path of its first block (`at`: "3", or "3.1" inside a section),
// which the reader scrolls to.

import { Block } from "../vocabulary/index.js";

const PASSAGE_MAX = 1200;
const PASSAGE_ROWS = 30;

/**
 * @typedef {{ kind: "page" | "slide" | "sheet" | "chat" | "notes" | "", n?: number, title?: string, heading?: string, range?: string, line: number }} PassagePlace
 * @typedef {{ at: string, text: string, place: PassagePlace }} Passage
 */

/**
 * @param {{ blocks: any[] }} doc
 * @returns {Passage[]}
 */
export function passagesOf(doc) {
  const out = [];
  /* a section's title, put at the head of its first passage */
  let line = 0, buf = null, pending = "";
  /* lines counted as linesOf counts them, so a passage's line is the one "mentioned at name:line" means */
  const count = (text) => { for (const l of String(text ?? "").split("\n")) if (l.trim()) line++; };
  const flush = () => { if (buf && buf.parts.length) out.push({ at: buf.at, text: buf.parts.join("\n").trim(), place: buf.place }); buf = null; };
  const open = (at, ctx) => {
    buf = { at, parts: [], size: 0, place: { kind: ctx.kind, ...(ctx.n ? { n: ctx.n } : {}), ...(ctx.title ? { title: ctx.title } : {}), ...(ctx.heading ? { heading: ctx.heading } : {}), line: line + 1 } };
    if (pending) { buf.parts.push(pending); buf.size += pending.length; buf.place.line = line; pending = ""; }
  };
  const add = (at, ctx, text) => {
    const t = String(text ?? "").trim();
    if (!t) return;
    if (buf && buf.size + t.length > PASSAGE_MAX && buf.parts.length) flush();
    if (!buf) open(at, ctx);
    if (t.length > PASSAGE_MAX) {
      /* a block longer than a passage: cut between sentences */
      let piece = "";
      for (const s of t.split(/(?<=[.!?。다요])\s+/)) {
        if (piece && piece.length + 1 + s.length > PASSAGE_MAX) { buf.parts.push(piece); buf.size += piece.length; flush(); open(at, ctx); piece = ""; }
        piece += (piece ? " " : "") + s;
      }
      buf.parts.push(piece);
      buf.size += piece.length;
    } else { buf.parts.push(t); buf.size += t.length; }
    count(t);
  };
  const walk = (blocks, prefix, ctx) => {
    blocks.forEach((b, i) => {
      const at = prefix + i;
      if (b.type === Block.HEADING) {
        flush();
        ctx = { ...ctx, heading: b.text };
        add(at, ctx, b.text);
      } else if (b.type === Block.PARAGRAPH || b.type === Block.CODE) add(at, ctx, b.text);
      else if (b.type === Block.LIST) add(at, ctx, b.items.join("\n"));
      else if (b.type === Block.TABLE) {
        flush();
        open(at, { ...ctx, title: b.title || ctx.title });
        if (b.range) buf.place.range = b.range;
        const rows = b.rows.slice(0, PASSAGE_ROWS).map((r) => r.join(" | "));
        buf.parts.push(...[b.title, ...rows, ...(b.notes || [])].filter(Boolean));
        count([b.title, ...b.rows.map((r) => r.join(" | ")), ...(b.notes || [])].filter(Boolean).join("\n"));
        flush();
      } else if (b.type === Block.SECTION) {
        flush();
        const kind = ["page", "slide", "sheet", "chat"].includes(b.role) ? b.role : ctx.kind;
        const inner = { kind, n: b.index || ctx.n, title: b.title || "", heading: "" };
        if (b.title) { pending = b.title; count(b.title); }
        walk(b.blocks || [], at + ".", inner);
        /* a section of a title only */
        if (pending) { open(at, inner); }
        flush();
        if (b.notes) { open(at, { ...inner, kind: "notes" }); add(at, { ...inner, kind: "notes" }, b.notes); flush(); }
      }
    });
  };
  walk(doc.blocks || [], "", { kind: "", heading: "" });
  flush();
  return out;
}
