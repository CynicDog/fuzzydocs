// SPDX-License-Identifier: Apache-2.0
// PDF files for the tests, written from the specification: pages of lines, a line in Helvetica (WinAnsi) when it is
// Latin-1, else in a composite font (Identity-H) whose ToUnicode map gives its text, as Korean PDFs carry it. Options:
// content compressed or not, the objects packed in an object stream with a cross-reference stream (PDF 1.5), a TJ
// with a wide gap, an encrypted file's trailer, a page with no text (a scan).
import { deflateSync } from "node:zlib";

const hex4 = (n) => n.toString(16).toUpperCase().padStart(4, "0");
const utf16hex = (s) => [...s].map((c) => { const v = c.codePointAt(0); return v > 0xffff ? hex4(0xd800 + ((v - 0x10000) >> 10)) + hex4(0xdc00 + ((v - 0x10000) & 0x3ff)) : hex4(v); }).join("");
const lit = (s) => "(" + s.replace(/[\\()]/g, (c) => "\\" + c) + ")";

/**
 * @param {(string[] | null)[]} pages each a list of lines ("" a blank line, a paragraph's end), or null for a page
 *   with no text
 * @param {{ title?: string, author?: string, compress?: boolean, objstm?: boolean, encrypt?: boolean, tj?: boolean }} [o]
 * @returns {Buffer}
 */
export function pdf(pages, o = {}) {
  const cids = new Map();
  const cidOf = (c) => { if (!cids.has(c)) cids.set(c, cids.size + 1); return cids.get(c); };
  const contents = pages.map((lines) => {
    if (!lines) return "q 100 0 0 100 72 600 cm Q";
    const ops = ["BT", "/F1 12 Tf", "14 TL", "72 760 Td"];
    for (const [k, line] of lines.entries()) {
      if (k) ops.push("T*");
      if (!line) continue;
      if ([...line].every((c) => c.codePointAt(0) < 256)) {
        if (o.tj && line.includes(" ")) ops.push("/F1 12 Tf", "[" + line.split(" ").map(lit).join(" -300 ") + "] TJ");
        else ops.push("/F1 12 Tf", lit(line) + " Tj");
      } else ops.push("/F2 12 Tf", "<" + [...line].map((c) => hex4(cidOf(c))).join("") + "> Tj");
    }
    ops.push("ET");
    return ops.join("\n");
  });
  const cmap = ["/CIDInit /ProcSet findresource begin", "12 dict begin", "begincmap", "/CMapName /Adobe-Identity-UCS def", "/CMapType 2 def", "1 begincodespacerange", "<0000> <FFFF>", "endcodespacerange",
    `${cids.size} beginbfchar`, ...[...cids].map(([c, id]) => `<${hex4(id)}> <${utf16hex(c)}>`), "endbfchar", "endcmap", "CMapName currentdict /CMap defineresource pop", "end", "end"].join("\n");
  /* objects: 1 catalog, 2 pages, 3 Helvetica, 4 the composite font, 5 its descendant, 6 its ToUnicode, 7 info,
     then a page and its content each */
  const objs = new Map();
  const n = pages.length, pageNum = (k) => 8 + k * 2, contentNum = (k) => 9 + k * 2;
  objs.set(1, "<< /Type /Catalog /Pages 2 0 R >>");
  objs.set(2, `<< /Type /Pages /Kids [${pages.map((_p, k) => pageNum(k) + " 0 R").join(" ")}] /Count ${n} /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`);
  objs.set(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objs.set(4, "<< /Type /Font /Subtype /Type0 /BaseFont /MalgunGothic /Encoding /Identity-H /DescendantFonts [5 0 R] /ToUnicode 6 0 R >>");
  objs.set(5, "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /MalgunGothic /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> >>");
  const streams = new Map([[6, cmap]]);
  objs.set(7, `<< /Title <FEFF${utf16hex(o.title || "")}> /Author ${lit(o.author || "")} /CreationDate (D:20260304101500) /ModDate (D:20260310090000) >>`);
  pages.forEach((_p, k) => {
    objs.set(pageNum(k), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentNum(k)} 0 R >>`);
    streams.set(contentNum(k), contents[k]);
  });
  const streamObj = (s) => {
    const raw = Buffer.from(s, "latin1");
    const data = o.compress === false ? raw : deflateSync(raw);
    return Buffer.concat([Buffer.from(`<< /Length ${data.length}${o.compress === false ? "" : " /Filter /FlateDecode"} >>\nstream\n`, "latin1"), data, Buffer.from("\nendstream", "latin1")]);
  };
  const parts = [Buffer.from("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  const offsets = new Map();
  let size = parts[0].length;
  const put = (num, body) => {
    offsets.set(num, size);
    const buf = Buffer.concat([Buffer.from(`${num} 0 obj\n`, "latin1"), Buffer.isBuffer(body) ? body : Buffer.from(body, "latin1"), Buffer.from("\nendobj\n", "latin1")]);
    parts.push(buf);
    size += buf.length;
  };
  for (const [num, s] of streams) put(num, streamObj(s));
  const plain = [...objs].sort((a, b) => a[0] - b[0]);
  const last = Math.max(...objs.keys(), ...streams.keys());
  if (o.objstm) {
    /* the dictionaries packed in one compressed object stream; a cross-reference stream as the trailer */
    let head = "", body = "";
    for (const [num, s] of plain) { head += `${num} ${body.length} `; body += s + "\n"; }
    const data = deflateSync(Buffer.from(head + body, "latin1"));
    put(last + 1, Buffer.concat([Buffer.from(`<< /Type /ObjStm /N ${plain.length} /First ${head.length} /Length ${data.length} /Filter /FlateDecode >>\nstream\n`, "latin1"), data, Buffer.from("\nendstream", "latin1")]));
    put(last + 2, Buffer.concat([Buffer.from(`<< /Type /XRef /Size ${last + 3} /Root 1 0 R /Info 7 0 R /W [1 2 1] /Length 0 >>\nstream\n`, "latin1"), Buffer.from("\nendstream", "latin1")]));
    parts.push(Buffer.from(`startxref\n${offsets.get(last + 2)}\n%%EOF\n`, "latin1"));
    return Buffer.concat(parts);
  }
  for (const [num, s] of plain) put(num, s);
  if (o.encrypt) put(last + 1, "<< /Filter /Standard /V 2 /R 3 /O <00> /U <00> /P -4 >>");
  const xref = size, count = (o.encrypt ? last + 1 : last) + 1;
  let table = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let k = 1; k < count; k++) table += `${String(offsets.get(k) || 0).padStart(10, "0")} 00000 n \n`;
  parts.push(Buffer.from(table + `trailer\n<< /Size ${count} /Root 1 0 R /Info 7 0 R${o.encrypt ? ` /Encrypt ${last + 1} 0 R` : ""} >>\nstartxref\n${xref}\n%%EOF\n`, "latin1"));
  return Buffer.concat(parts);
}
