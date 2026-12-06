// SPDX-License-Identifier: Apache-2.0
// Office files as Word, Excel and PowerPoint write them, complete enough for Office to open (the shared fixture
// writers in tools/fixtures/make.mjs write only the parts the page reads). Written on the repository's own zip writer,
// with no library: every part Office requires is here.
// - docx: styles (Normal, Title, Heading 1–3, List Bullet, List Number, Table Grid), numbering for lists, a header with
//   the company and the document's classification, a footer with the page number, tables with borders and a bold
//   header row; a paragraph's **bold** as bold runs.
// - xlsx: a full stylesheet (fonts, fills, borders, number formats: thousands, two decimals, percentages, ISO dates), a
//   bold filled header row, column widths from the contents, the header frozen and filtered.
// - pptx: a theme, a slide master with three layouts (title, title and content, title only), slides on them with
//   their title, bullets and a table, and a notes master so that speaker notes are valid.

import { zipFiles } from "../zip.mjs";

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rels = (list) => XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + list.map(([id, type, target, external]) => `<Relationship Id="${id}" Type="${type.startsWith("http") ? type : `${REL}/${type}`}" Target="${esc(target)}"${external ? ' TargetMode="External"' : ""}/>`).join("") + "</Relationships>";
const types = (defaults, overrides) => XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + defaults.map(([e, t]) => `<Default Extension="${e}" ContentType="${t}"/>`).join("") + overrides.map(([p, t]) => `<Override PartName="${p}" ContentType="${t}"/>`).join("") + "</Types>";
const core = (m) => XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
  `<dc:title>${esc(m.title)}</dc:title><dc:subject>${esc(m.subject || "")}</dc:subject><dc:creator>${esc(m.creator)}</dc:creator><cp:keywords>${esc(m.keywords || "")}</cp:keywords><cp:lastModifiedBy>${esc(m.creator)}</cp:lastModifiedBy>` +
  `<dcterms:created xsi:type="dcterms:W3CDTF">${m.created}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${m.modified || m.created}</dcterms:modified></cp:coreProperties>`;
const app = (application, company = "Kestrelmoor Insurance DAC") => XML + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>${application}</Application><DocSecurity>0</DocSecurity><Company>${esc(company)}</Company><AppVersion>16.0000</AppVersion></Properties>`;
const CORE_TYPES = [["/docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml"], ["/docProps/app.xml", "application/vnd.openxmlformats-officedocument.extended-properties+xml"]];
const ROOT_RELS = (main, type = "officeDocument") => rels([["rId1", type, main], ["rId2", "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties", "docProps/core.xml"], ["rId3", "extended-properties", "docProps/app.xml"]]);

/* a run of text, with **bold** spans as bold runs */
const runs = (text, rPr = "") => String(text ?? "").split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((part) => {
  const bold = /^\*\*[^*]+\*\*$/.test(part), t = bold ? part.slice(2, -2) : part;
  return `<w:r>${bold || rPr ? `<w:rPr>${bold ? "<w:b/>" : ""}${rPr}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
}).join("");

/**
 * A Word document.
 * @param {(["h1"|"h2"|"h3"|"title"|"p"|"li"|"ol", string] | ["table", string[][]])[]} blocks
 * @param {{ title: string, creator: string, created: string, modified?: string, subject?: string, classification?: string }} meta
 */
export function docx(blocks, meta) {
  const ko = meta.lang === "ko";
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="' + REL + '"';
  const para = (style, text) => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${runs(text)}</w:p>`;
  let olRun = 0, inOl = false;
  const body = blocks.map((b) => {
    if (b[0] !== "ol") inOl = false;
    if (b[0] === "title") return para("Title", b[1]);
    if (b[0] === "h1") return para("Heading1", b[1]);
    if (b[0] === "h2") return para("Heading2", b[1]);
    if (b[0] === "h3") return para("Heading3", b[1]);
    if (b[0] === "li") return `<w:p><w:pPr><w:pStyle w:val="ListBullet"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>${runs(b[1])}</w:p>`;
    if (b[0] === "ol") { if (!inOl) { olRun++; inOl = true; } return `<w:p><w:pPr><w:pStyle w:val="ListNumber"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${1 + olRun}"/></w:numPr></w:pPr>${runs(b[1])}</w:p>`; }
    if (b[0] === "table") {
      const n = Math.max(...b[1].map((r) => r.length)), w = Math.floor(9360 / n);
      return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${Array.from({ length: n }, () => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>` +
        b[1].map((row, i) => `<w:tr>${i === 0 ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${Array.from({ length: n }, (_x, c) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${i === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="DCE6F0"/>' : ""}</w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${runs(row[c] ?? "", i === 0 ? "<w:b/>" : "")}</w:p></w:tc>`).join("")}</w:tr>`).join("") + "</w:tbl><w:p/>";
    }
    return `<w:p>${runs(b[1])}</w:p>`;
  }).join("");
  const sect = '<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1134" w:bottom="1418" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
  const font = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Malgun Gothic" w:cs="Calibri"/>';
  const styleP = (id, name, rPr, pPr = "", extra = "") => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>${extra}<w:qFormat/>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}<w:rPr>${rPr}</w:rPr></w:style>`;
  const styles = XML + `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${font}<w:sz w:val="22"/><w:szCs w:val="22"/>${ko ? '<w:lang w:val="en-IE" w:eastAsia="ko-KR"/>' : '<w:lang w:val="en-IE"/>'}</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    styleP("Title", "Title", '<w:b/><w:color w:val="1F3864"/><w:sz w:val="40"/>', '<w:spacing w:after="240"/>') +
    styleP("Heading1", "heading 1", '<w:b/><w:color w:val="1F3864"/><w:sz w:val="30"/>', '<w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/>') +
    styleP("Heading2", "heading 2", '<w:b/><w:color w:val="2E5395"/><w:sz w:val="26"/>', '<w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/>') +
    styleP("Heading3", "heading 3", '<w:b/><w:color w:val="404040"/><w:sz w:val="23"/>', '<w:keepNext/><w:spacing w:before="200" w:after="60"/><w:outlineLvl w:val="2"/>') +
    styleP("ListBullet", "List Bullet", "", '<w:spacing w:after="60"/><w:ind w:left="360" w:hanging="360"/>') + styleP("ListNumber", "List Number", "", '<w:spacing w:after="60"/><w:ind w:left="360" w:hanging="360"/>') +
    styleP("Header", "header", '<w:color w:val="808080"/><w:sz w:val="16"/>') + styleP("Footer", "footer", '<w:color w:val="808080"/><w:sz w:val="16"/>') +
    '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
    '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:left w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:right w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/></w:tblBorders></w:tblPr><w:rPr><w:sz w:val="19"/></w:rPr></w:style></w:styles>';
  const abstract = (id, fmt, text) => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr>${fmt === "bullet" ? '<w:rPr><w:rFonts w:ascii="Symbol" w:hAnsi="Symbol" w:hint="default"/></w:rPr>' : ""}</w:lvl></w:abstractNum>`;
  const numbering = XML + `<w:numbering ${W}>${abstract(0, "bullet", "")}${abstract(1, "decimal", "%1.")}<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>` +
    Array.from({ length: olRun }, (_x, i) => `<w:num w:numId="${2 + i}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join("") + "</w:numbering>";
  const header = XML + `<w:hdr ${W}><w:p><w:pPr><w:pStyle w:val="Header"/><w:tabs><w:tab w:val="right" w:pos="9638"/></w:tabs></w:pPr>${runs("Kestrelmoor Insurance DAC")}<w:r><w:tab/></w:r>${runs(meta.classification || "Internal")}</w:p></w:hdr>`;
  const footer = XML + `<w:ftr ${W}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:tabs><w:tab w:val="right" w:pos="9638"/></w:tabs></w:pPr>${runs(meta.title)}<w:r><w:tab/></w:r>${runs(ko ? "- " : "Page ")}<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>${ko ? runs(" -") : ""}</w:p></w:ftr>`;
  const settings = XML + `<w:settings ${W}><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;
  const main = "application/vnd.openxmlformats-officedocument.wordprocessingml";
  return zipFiles([
    ["[Content_Types].xml", types([], [["/word/document.xml", `${main}.document.main+xml`], ["/word/styles.xml", `${main}.styles+xml`], ["/word/numbering.xml", `${main}.numbering+xml`], ["/word/settings.xml", `${main}.settings+xml`], ["/word/header1.xml", `${main}.header+xml`], ["/word/footer1.xml", `${main}.footer+xml`], ...CORE_TYPES])],
    ["_rels/.rels", ROOT_RELS("word/document.xml")],
    ["docProps/core.xml", core(meta)], ["docProps/app.xml", app("Microsoft Office Word")],
    ["word/document.xml", XML + `<w:document ${W}><w:body>${body}${sect}</w:body></w:document>`],
    ["word/styles.xml", styles], ["word/numbering.xml", numbering], ["word/settings.xml", settings], ["word/header1.xml", header], ["word/footer1.xml", footer],
    ["word/_rels/document.xml.rels", rels([["rId1", "styles", "styles.xml"], ["rId2", "numbering", "numbering.xml"], ["rId3", "settings", "settings.xml"], ["rIdH", "header", "header1.xml"], ["rIdF", "footer", "footer1.xml"]])],
  ]);
}

/**
 * An Excel workbook. A cell is a string, a number, a { date: "YYYY-MM-DD" }, or { pct: 0.123 }; the first row of each
 * sheet is its header.
 * @param {[string, any[][]][]} sheets
 * @param {{ title: string, creator: string, created: string, modified?: string, subject?: string }} meta
 */
export function xlsx(sheets, meta) {
  const S = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + REL + '"';
  const shared = [], index = new Map();
  const si = (s) => { s = String(s); if (!index.has(s)) { index.set(s, shared.length); shared.push(s); } return index.get(s); };
  const colName = (n) => { let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
  const serial = (iso) => Math.round((Date.parse(iso + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 86400000);
  /* styles: 0 normal, 1 header, 2 thousands, 3 two decimals, 4 date, 5 percent */
  const styleOf = (v) => (typeof v === "number" ? (Number.isInteger(v) ? 2 : 3) : v && v.date ? 4 : v && v.pct !== undefined ? 5 : 0);
  const sheetXml = (rows) => {
    const n = Math.max(1, ...rows.map((r) => r.length));
    const width = Array.from({ length: n }, (_x, c) => Math.min(60, Math.max(8, ...rows.slice(0, 200).map((r) => { const v = r[c]; return v === null || v === undefined ? 0 : v.date ? 11 : v.pct !== undefined ? 8 : String(v).length + 2; }))));
    const data = rows.map((row, r) => `<row r="${r + 1}">` + row.map((v, c) => {
      const ref = colName(c) + (r + 1);
      if (v === null || v === undefined || v === "") return "";
      const s = r === 0 ? 1 : styleOf(v);
      if (typeof v === "number") return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
      if (v.date) return `<c r="${ref}" s="${s}"><v>${serial(v.date)}</v></c>`;
      if (v.pct !== undefined) return `<c r="${ref}" s="${s}"><v>${v.pct}</v></c>`;
      return `<c r="${ref}" s="${s}" t="s"><v>${si(v)}</v></c>`;
    }).join("") + "</row>").join("");
    const last = colName(n - 1) + Math.max(1, rows.length);
    return XML + `<worksheet ${S}><dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0"${rows.length > 1 ? ' tabSelected="0"' : ""}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>` +
      `<cols>${width.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${data}</sheetData>${rows.length > 1 ? `<autoFilter ref="A1:${last}"/>` : ""}<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>`;
  };
  const names = sheets.map(([name], i) => (String(name).replace(/[\\/?*[\]:]/g, " ").slice(0, 31).trim() || `Sheet${i + 1}`));
  const files = sheets.map(([, rows], i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(rows)]);
  const styles = XML + `<styleSheet ${S}><numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts>` +
    (meta.lang === "ko" ? '<fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/><family val="2"/><charset val="129"/></font><font><b/><sz val="11"/><color rgb="FF1F3864"/><name val="맑은 고딕"/><family val="2"/><charset val="129"/></font></fonts>' : '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FF1F3864"/><name val="Calibri"/><family val="2"/></font></fonts>') +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCE6F0"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF8EA9C8"/></bottom><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const main = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  return zipFiles([
    ["[Content_Types].xml", types([], [["/xl/workbook.xml", `${main}.sheet.main+xml`], ...sheets.map((_s, i) => [`/xl/worksheets/sheet${i + 1}.xml`, `${main}.worksheet+xml`]), ["/xl/styles.xml", `${main}.styles+xml`], ["/xl/sharedStrings.xml", `${main}.sharedStrings+xml`], ...CORE_TYPES])],
    ["_rels/.rels", ROOT_RELS("xl/workbook.xml")],
    ["docProps/core.xml", core(meta)], ["docProps/app.xml", app("Microsoft Excel")],
    ["xl/workbook.xml", XML + `<workbook ${S}><bookViews><workbookView activeTab="0"/></bookViews><sheets>` + names.map((name, i) => `<sheet name="${esc(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + "</sheets>" +
      `<definedNames>${sheets.map(([, rows], i) => (rows.length > 1 ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(names[i]).replace(/'/g, "''")}'!$A$1:$${colName(Math.max(1, ...rows.map((r) => r.length)) - 1)}$${rows.length}</definedName>` : "")).join("")}</definedNames></workbook>`],
    ["xl/_rels/workbook.xml.rels", rels([...sheets.map((_s, i) => [`rId${i + 1}`, "worksheet", `worksheets/sheet${i + 1}.xml`]), ["rIdS", "styles", "styles.xml"], ["rIdT", "sharedStrings", "sharedStrings.xml"]])],
    ...files,
    ["xl/styles.xml", styles],
    ["xl/sharedStrings.xml", XML + `<sst ${S} count="${shared.length}" uniqueCount="${shared.length}">` + shared.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join("") + "</sst>"],
  ]);
}

/* a theme: Office's colour, font and format schemes, complete */
const THEME = XML + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Kestrelmoor"><a:themeElements>' +
  '<a:clrScheme name="Kestrelmoor"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F3864"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="2E5395"/></a:accent1><a:accent2><a:srgbClr val="2F8F83"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="C9A227"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme>' +
  '<a:fontScheme name="Kestrelmoor"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
  '<a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:tint val="50000"/></a:schemeClr></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:shade val="80000"/></a:schemeClr></a:solidFill></a:fillStyleLst>' +
  '<a:lnStyleLst><a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln><a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln><a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln></a:lnStyleLst>' +
  '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
  '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:tint val="95000"/></a:schemeClr></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:shade val="90000"/></a:schemeClr></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';

/**
 * A PowerPoint presentation: the first slide a title slide, then slides with bullets, a table, notes.
 * @param {{ title: string, subtitle?: string, bullets?: string[], table?: string[][], notes?: string }[]} slides
 * @param {{ title: string, creator: string, created: string, modified?: string, subject?: string }} meta
 */
export function pptx(slides, meta) {
  const LANG = meta.lang === "ko" ? "ko-KR" : "en-IE", theme = meta.lang === "ko" ? THEME.replace(/<a:ea typeface=""\/>/g, '<a:ea typeface="맑은 고딕"/>') : THEME;
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="' + REL + '" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const CX = 12192000, CY = 6858000, EMU = (x) => Math.round(x);
  const xfrm = (x, y, w, h) => `<a:xfrm><a:off x="${EMU(x)}" y="${EMU(y)}"/><a:ext cx="${EMU(w)}" cy="${EMU(h)}"/></a:xfrm>`;
  const txt = (paras, size) => paras.map((t) => `<a:p><a:r><a:rPr lang="${LANG}" dirty="0"${size ? ` sz="${size}"` : ""}/><a:t>${esc(t)}</a:t></a:r></a:p>`).join("") || `<a:p><a:endParaRPr lang="${LANG}"/></a:p>`;
  const ph = (id, name, type, idx, paras, size) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph${type ? ` type="${type}"` : ""}${idx !== undefined ? ` idx="${idx}"` : ""}/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${txt(paras, size)}</p:txBody></p:sp>`;
  const tree = (inner) => `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${inner}</p:spTree></p:cSld>`;
  /* the master and its layouts: positioned placeholders */
  const phPos = (id, name, type, idx, x, y, w, h, extra = "") => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph${type ? ` type="${type}"` : ""}${idx !== undefined ? ` idx="${idx}"` : ""}/></p:nvPr></p:nvSpPr><p:spPr>${xfrm(x, y, w, h)}</p:spPr><p:txBody><a:bodyPr${extra}/><a:lstStyle/><a:p><a:endParaRPr lang="${LANG}"/></a:p></p:txBody></p:sp>`;
  const lvl = (n, sz, bullet) => `<a:lvl${n}pPr marL="${228600 * n}" indent="-228600"${bullet ? "" : ' algn="l"'}>${bullet ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : "<a:buNone/>"}<a:defRPr sz="${sz}"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl${n}pPr>`;
  const master = XML + `<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>` +
    phPos(2, "Title Placeholder 1", "title", undefined, 838200, 365125, 10515600, 1325563, ' anchor="ctr"') + phPos(3, "Text Placeholder 2", "body", 1, 838200, 1825625, 10515600, 4351338) +
    `</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/><p:sldLayoutId id="2147483650" r:id="rId2"/><p:sldLayoutId id="2147483651" r:id="rId3"/></p:sldLayoutIdLst>` +
    `<p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="3600" b="1"><a:solidFill><a:schemeClr val="tx2"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle>${lvl(1, 2000, true)}${lvl(2, 1800, true)}</p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1400"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>`;
  const layout = (type, name, inner) => XML + `<p:sldLayout ${NS} type="${type}" preserve="1">${tree(inner).replace("<p:cSld>", `<p:cSld name="${name}">`)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  const layouts = [
    layout("title", "Title Slide", phPos(2, "Title 1", "ctrTitle", undefined, 1524000, 1122363, 9144000, 2387600, ' anchor="b"') + phPos(3, "Subtitle 2", "subTitle", 1, 1524000, 3602038, 9144000, 1655762)),
    layout("obj", "Title and Content", phPos(2, "Title 1", "title", undefined, 838200, 365125, 10515600, 1325563) + phPos(3, "Content Placeholder 2", undefined, 1, 838200, 1825625, 10515600, 4351338)),
    layout("titleOnly", "Title Only", phPos(2, "Title 1", "title", undefined, 838200, 365125, 10515600, 1325563)),
  ];
  /* the slides */
  const table = (rows, y, h) => {
    const n = Math.max(...rows.map((r) => r.length)), w = 10515600, cw = Math.floor(w / n), rh = Math.min(370840, Math.floor(h / rows.length));
    return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="4" name="Table 3"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="838200" y="${y}"/><a:ext cx="${cw * n}" cy="${rh * rows.length}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${Array.from({ length: n }, () => `<a:gridCol w="${cw}"/>`).join("")}</a:tblGrid>` +
      rows.map((r, i) => `<a:tr h="${rh}">${Array.from({ length: n }, (_x, c) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="${LANG}" sz="${n > 6 || rows.length > 10 ? 1000 : 1200}"${i === 0 ? ' b="1"' : ""} dirty="0"/><a:t>${esc(r[c] ?? "")}</a:t></a:r></a:p></a:txBody><a:tcPr><a:lnL w="6350"><a:solidFill><a:srgbClr val="A6A6A6"/></a:solidFill></a:lnL><a:lnR w="6350"><a:solidFill><a:srgbClr val="A6A6A6"/></a:solidFill></a:lnR><a:lnT w="6350"><a:solidFill><a:srgbClr val="A6A6A6"/></a:solidFill></a:lnT><a:lnB w="6350"><a:solidFill><a:srgbClr val="A6A6A6"/></a:solidFill></a:lnB>${i === 0 ? '<a:solidFill><a:srgbClr val="DCE6F0"/></a:solidFill>' : ""}</a:tcPr></a:tc>`).join("")}</a:tr>`).join("") + "</a:tbl></a:graphicData></a:graphic></p:graphicFrame>";
  };
  const files = [];
  const notesMaster = XML + `<p:notesMaster ${NS}>${tree(phPos(2, "Slide Image Placeholder 1", "sldImg", undefined, 1143000, 685800, 4572000, 3429000) + phPos(3, "Notes Placeholder 2", "body", 1, 685800, 4400550, 5486400, 3600450))}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:notesStyle><a:lvl1pPr><a:defRPr sz="1200"/></a:lvl1pPr></p:notesStyle></p:notesMaster>`;
  slides.forEach((s, i) => {
    const n = i + 1, first = i === 0;
    const bullets = s.bullets || [];
    let inner = ph(2, "Title 1", first ? "ctrTitle" : "title", undefined, [s.title]);
    if (first) inner += ph(3, "Subtitle 2", "subTitle", 1, [s.subtitle || "", ...bullets].filter(Boolean));
    else if (s.table) inner += (bullets.length ? `<p:sp><p:nvSpPr><p:cNvPr id="3" name="TextBox 2"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(838200, 1600200, 10515600, 914400)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr><a:lstStyle/>${txt(bullets.slice(0, 3), 1400)}</p:txBody></p:sp>` : "") + table(s.table, bullets.length ? 2590800 : 1825625, bullets.length ? 3900000 : 4500000);
    else inner += ph(3, "Content Placeholder 2", undefined, 1, bullets, bullets.length > 8 ? 1400 : undefined);
    const layoutId = first ? 1 : s.table ? 3 : 2;
    files.push([`ppt/slides/slide${n}.xml`, XML + `<p:sld ${NS}>${tree(inner)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`]);
    files.push([`ppt/slides/_rels/slide${n}.xml.rels`, rels([["rId1", "slideLayout", `../slideLayouts/slideLayout${layoutId}.xml`], ...(s.notes ? [["rId2", "notesSlide", `../notesSlides/notesSlide${n}.xml`]] : [])])]);
    if (s.notes) {
      files.push([`ppt/notesSlides/notesSlide${n}.xml`, XML + `<p:notes ${NS}>${tree(`<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>` + ph(3, "Notes Placeholder 2", "body", 1, [s.notes]))}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`]);
      files.push([`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`, rels([["rId1", "notesMaster", "../notesMasters/notesMaster1.xml"], ["rId2", "slide", `../slides/slide${n}.xml`]])]);
    }
  });
  const main = "application/vnd.openxmlformats-officedocument.presentationml";
  const hasNotes = slides.some((s) => s.notes);
  return zipFiles([
    ["[Content_Types].xml", types([], [["/ppt/presentation.xml", `${main}.presentation.main+xml`], ["/ppt/slideMasters/slideMaster1.xml", `${main}.slideMaster+xml`], ...[1, 2, 3].map((k) => [`/ppt/slideLayouts/slideLayout${k}.xml`, `${main}.slideLayout+xml`]), ["/ppt/theme/theme1.xml", "application/vnd.openxmlformats-officedocument.theme+xml"], ...(hasNotes ? [["/ppt/notesMasters/notesMaster1.xml", `${main}.notesMaster+xml`], ["/ppt/theme/theme2.xml", "application/vnd.openxmlformats-officedocument.theme+xml"]] : []), ...slides.map((_s, i) => [`/ppt/slides/slide${i + 1}.xml`, `${main}.slide+xml`]), ...slides.flatMap((s, i) => (s.notes ? [[`/ppt/notesSlides/notesSlide${i + 1}.xml`, `${main}.notesSlide+xml`]] : [])), ["/ppt/presProps.xml", `${main}.presProps+xml`], ["/ppt/viewProps.xml", `${main}.viewProps+xml`], ["/ppt/tableStyles.xml", `${main}.tableStyles+xml`], ...CORE_TYPES])],
    ["_rels/.rels", ROOT_RELS("ppt/presentation.xml")],
    ["docProps/core.xml", core(meta)], ["docProps/app.xml", app("Microsoft Office PowerPoint")],
    ["ppt/presentation.xml", XML + `<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rIdM"/></p:sldMasterIdLst>${hasNotes ? '<p:notesMasterIdLst><p:notesMasterId r:id="rIdN"/></p:notesMasterIdLst>' : ""}<p:sldIdLst>` + slides.map((_s, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join("") + `</p:sldIdLst><p:sldSz cx="${CX}" cy="${CY}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:defaultTextStyle></p:presentation>`],
    ["ppt/_rels/presentation.xml.rels", rels([...slides.map((_s, i) => [`rId${i + 1}`, "slide", `slides/slide${i + 1}.xml`]), ["rIdM", "slideMaster", "slideMasters/slideMaster1.xml"], ...(hasNotes ? [["rIdN", "notesMaster", "notesMasters/notesMaster1.xml"]] : []), ["rIdT", "theme", "theme/theme1.xml"], ["rIdP", "presProps", "presProps.xml"], ["rIdV", "viewProps", "viewProps.xml"], ["rIdS", "tableStyles", "tableStyles.xml"]])],
    ["ppt/slideMasters/slideMaster1.xml", master],
    ["ppt/slideMasters/_rels/slideMaster1.xml.rels", rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "slideLayout", "../slideLayouts/slideLayout2.xml"], ["rId3", "slideLayout", "../slideLayouts/slideLayout3.xml"], ["rId4", "theme", "../theme/theme1.xml"]])],
    ...layouts.map((x, k) => [`ppt/slideLayouts/slideLayout${k + 1}.xml`, x]),
    ...layouts.map((_x, k) => [`ppt/slideLayouts/_rels/slideLayout${k + 1}.xml.rels`, rels([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]])]),
    ["ppt/theme/theme1.xml", theme],
    ...(hasNotes ? [["ppt/notesMasters/notesMaster1.xml", notesMaster], ["ppt/notesMasters/_rels/notesMaster1.xml.rels", rels([["rId1", "theme", "../theme/theme2.xml"]])], ["ppt/theme/theme2.xml", theme]] : []),
    ...files,
    ["ppt/presProps.xml", XML + `<p:presentationPr ${NS}/>`],
    ["ppt/viewProps.xml", XML + `<p:viewPr ${NS}><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>`],
    ["ppt/tableStyles.xml", XML + '<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>'],
  ]);
}
