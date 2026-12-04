// SPDX-License-Identifier: Apache-2.0
// An XML reader that calls back on each element's start and end and on each run of text, without building a tree: a
// worksheet's XML can be tens of megabytes. It runs in workers, where DOMParser does not exist.
//
// It reads what Office writes: elements, attributes, text, CDATA, comments and processing instructions, the five named
// entities and numeric references. A DOCTYPE is refused, so no entity can be declared and none can expand.

import { ReadRefusal } from "../../domain/document/index.js";
import { Unreadable } from "../../domain/vocabulary/index.js";

const NAMED = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
/* written in two pieces: the page inlines this module in a script element, where the four characters together would
   start a comment state */
const COMMENT_OPEN = "<!" + "--";

/**
 * Text with its entity and character references replaced.
 * @param {string} s
 */
export function xmlDecode(s) {
  if (s.indexOf("&") < 0) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (m, ref) => {
    if (ref[0] === "#") {
      const code = ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }
    return NAMED[ref] ?? m;
  });
}

/**
 * Text made safe to put in XML or HTML.
 * @param {string} s
 */
export function xmlEscape(s) {
  return String(s).replace(/[&<>"']/g, (c) => "&" + { "&": "amp", "<": "lt", ">": "gt", '"': "quot", "'": "#39" }[c] + ";");
}

const ATTR_RE = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** An element's attributes, by qualified name, their values decoded. */
function attrsOf(body) {
  const attrs = {};
  if (body.indexOf("=") < 0) return attrs;
  ATTR_RE.lastIndex = 0;
  for (let m = ATTR_RE.exec(body); m; m = ATTR_RE.exec(body)) attrs[m[1]] = xmlDecode(m[2] ?? m[3] ?? "");
  return attrs;
}

/** A qualified name's local part: `w:t` is `t`. */
export function localName(qname) {
  const c = qname.indexOf(":");
  return c < 0 ? qname : qname.slice(c + 1);
}

/**
 * Reads `text`, calling `open(local, attrs, qname)` at each element's start, `close(local, qname)` at its end (an empty
 * element gets both) and `text(s)` for each run of text, decoded. A callback that returns `false` from `open` stops
 * the read early.
 * @param {string} text
 * @param {{ open?: (local: string, attrs: Record<string, string>, qname: string) => (void | boolean), close?: (local: string, qname: string) => void, text?: (s: string) => void }} on
 */
export function saxParse(text, on) {
  const open = on.open || (() => {}), close = on.close || (() => {}), onText = on.text || null;
  const n = text.length;
  let i = 0;
  while (i < n) {
    const lt = text.indexOf("<", i);
    if (lt < 0) {
      if (onText && i < n) onText(xmlDecode(text.slice(i)));
      break;
    }
    if (lt > i && onText) onText(xmlDecode(text.slice(i, lt)));
    const c = text.charCodeAt(lt + 1);
    if (c === 47) { /* </name> */
      const gt = text.indexOf(">", lt);
      if (gt < 0) throw new ReadRefusal(Unreadable.DAMAGED, "an end tag that does not close");
      const q = text.slice(lt + 2, gt).trim();
      close(localName(q), q);
      i = gt + 1;
    } else if (c === 63) { /* <? ... ?> */
      const e = text.indexOf("?>", lt);
      if (e < 0) throw new ReadRefusal(Unreadable.DAMAGED, "a processing instruction that does not close");
      i = e + 2;
    } else if (c === 33) { /* a comment, a CDATA section or a DOCTYPE */
      if (text.startsWith(COMMENT_OPEN, lt)) {
        const e = text.indexOf("-->", lt + 4);
        if (e < 0) throw new ReadRefusal(Unreadable.DAMAGED, "a comment that does not close");
        i = e + 3;
      } else if (text.startsWith("<![CDATA[", lt)) {
        const e = text.indexOf("]]>", lt + 9);
        if (e < 0) throw new ReadRefusal(Unreadable.DAMAGED, "a CDATA section that does not close");
        if (onText) onText(text.slice(lt + 9, e));
        i = e + 3;
      } else {
        throw new ReadRefusal(Unreadable.UNSUPPORTED, "a DOCTYPE, which this reader refuses");
      }
    } else {
      /* a start tag: its end is the first > outside a quoted attribute value */
      let j = lt + 1, quote = 0;
      for (; j < n; j++) {
        const ch = text.charCodeAt(j);
        if (quote) { if (ch === quote) quote = 0; } else if (ch === 34 || ch === 39) quote = ch; else if (ch === 62) break;
      }
      if (j >= n) throw new ReadRefusal(Unreadable.DAMAGED, "a start tag that does not close");
      const empty = text.charCodeAt(j - 1) === 47;
      const body = text.slice(lt + 1, empty ? j - 1 : j);
      let k = 0;
      while (k < body.length && !/\s/.test(body[k])) k++;
      const q = body.slice(0, k), local = localName(q);
      if (open(local, attrsOf(body.slice(k)), q) === false) return;
      if (empty) close(local, q);
      i = j + 1;
    }
  }
}

/**
 * The XML laid out one element a line, indented a level each, for a person to read. An element holding only text is one
 * line (`<v>42</v>`). Text longer than `cut` characters is shortened, and the outline stops after `max` lines, saying how
 * many more there were.
 * @param {string} text
 * @param {{ cut?: number, max?: number }} [o]
 * @returns {{ lines: { depth: number, kind: "open" | "close" | "empty" | "inline" | "text", name?: string, attrs?: Record<string, string>, text?: string }[], more: number }}
 */
export function xmlOutline(text, o = {}) {
  const cut = o.cut ?? 400, max = o.max ?? 4000, lines = [];
  let depth = 0, more = 0, pending = null;
  const push = (line) => { if (lines.length < max) lines.push(line); else more++; };
  const short = (t) => (t.length > cut ? t.slice(0, cut) + "…" : t);
  /* the element waiting to see whether it is empty, holds only text, or holds elements */
  const settle = () => {
    if (!pending) return;
    if (pending.kind === "inline") {
      push({ depth: pending.depth, kind: "open", name: pending.name, attrs: pending.attrs });
      push({ depth: pending.depth + 1, kind: "text", text: pending.text });
    } else push({ ...pending, kind: "open" });
    pending = null;
  };
  saxParse(text, {
    open(_local, attrs, qname) {
      settle();
      pending = { depth, kind: "empty", name: qname, attrs };
      depth++;
    },
    close(_local, qname) {
      depth--;
      if (pending && pending.name === qname && pending.depth === depth) { push(pending); pending = null; return; }
      settle();
      push({ depth, kind: "close", name: qname });
    },
    text(s) {
      const t = s.trim();
      if (!t) return;
      if (pending && pending.kind === "empty") { pending.kind = "inline"; pending.text = short(t); return; }
      settle();
      push({ depth, kind: "text", text: short(t) });
    },
  });
  settle();
  return { lines, more };
}
