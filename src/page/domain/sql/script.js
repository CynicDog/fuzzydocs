// SPDX-License-Identifier: Apache-2.0
// A SQL file read as a document, before any parser: its statements, its comments and its dialect's marks.
// - Statements are cut at semicolons outside quotes ('…', "…", `…`, […]), comments (-- … and /* … */) and dollar-quoted
//   bodies ($$ … $$, $tag$ … $tag$), and at T-SQL's GO on a line of its own.
// - Comments are text: what a person wrote about the query, searched and indexed as any document's words.
// - The dialect is guessed from marks only one dialect has (GO, TOP, [names], FETCH FIRST … ROWS ONLY with WITH UR,
//   backticks, ::casts, ILIKE, …); the guess says which marks it went by, and "" when nothing marks it.
// The exact reading (tables, columns, joins, the model) is metchurial-js's, in infrastructure/sql.

/**
 * @typedef {{ text: string, start: number, line: number }} Statement
 */

/**
 * @param {string} sql
 * @returns {{ statements: Statement[], comments: { text: string, line: number }[] }}
 */
export function splitScript(sql) {
  const s = String(sql || ""), n = s.length, statements = [], comments = [];
  /* a statement starts at its first character that is neither space nor comment */
  let start = -1, i = 0, line = 1, startLine = 1;
  const begin = () => { if (start < 0) { start = i; startLine = line; } };
  const push = (end) => {
    if (start >= 0) {
      const text = s.slice(start, end).trim();
      if (text && /[^\s;]/.test(text)) statements.push({ text, start, line: startLine });
    }
    start = -1;
  };
  const lineAt = (from, to) => { for (let k = from; k < to; k++) if (s.charCodeAt(k) === 10) line++; };
  while (i < n) {
    const c = s[i], c2 = s.slice(i, i + 2);
    if (c2 === "--") {
      const end = s.indexOf("\n", i) < 0 ? n : s.indexOf("\n", i);
      comments.push({ text: s.slice(i + 2, end).trim(), line, start: i });
      i = end;
      continue;
    }
    if (c2 === "/*") {
      const end = s.indexOf("*/", i + 2) < 0 ? n : s.indexOf("*/", i + 2) + 2;
      comments.push({ text: s.slice(i + 2, end - 2).replace(/^\s*\*+/gm, "").trim(), line, start: i });
      lineAt(i, end);
      i = end;
      continue;
    }
    if (c === "'" || c === '"' || c === "`" || c === "[") {
      begin();
      const close = c === "[" ? "]" : c;
      let k = i + 1;
      while (k < n && !(s[k] === close && s[k + 1] !== close)) k += s[k] === close ? 2 : 1;
      lineAt(i, k + 1);
      i = k + 1;
      continue;
    }
    if (c === "$") {
      const tag = /^\$[A-Za-z_]*\$/.exec(s.slice(i, i + 40));
      if (tag) {
        begin();
        const end = s.indexOf(tag[0], i + tag[0].length);
        const to = end < 0 ? n : end + tag[0].length;
        lineAt(i, to);
        i = to;
        continue;
      }
    }
    if (c === ";") { push(i); i++; continue; }
    if (c === "\n") {
      line++;
      i++;
      /* GO alone on its line ends a T-SQL batch */
      const go = /^[ \t]*GO[ \t]*(\d+)?[ \t]*(\r?\n|$)/i.exec(s.slice(i, i + 20));
      if (go) { push(i); i += go[0].length; if (go[2]) line++; }
      continue;
    }
    if (!/\s/.test(c)) begin();
    i++;
  }
  push(n);
  return { statements, comments: comments.filter((x) => x.text) };
}

/* each dialect's marks: a pattern and what it is */
const DIALECT_MARKS = {
  tsql: [[/^[ \t]*GO[ \t]*$/im, "GO"], [/\bSELECT\s+TOP\s*\(?\d+/i, "TOP n"], [/\[[^\]\n]+\]\.\[[^\]\n]+\]/, "[name]"], [/@@\w+|\bDECLARE\s+@\w+/i, "@variables"], [/\bNOLOCK\b|\bWITH\s*\(\s*NOLOCK/i, "NOLOCK"], [/\bISNULL\s*\(|\bGETDATE\s*\(/i, "ISNULL/GETDATE"], [/#\w+/, "#temp"], [/\bEXEC(?:UTE)?\s+(?:sys\.)?sp_\w+/i, "EXEC sp_"], [/\bN'/, "N'unicode'"], [/\bNVARCHAR\b|\bDATETIME2\b|\bUNIQUEIDENTIFIER\b/i, "T-SQL types"], [/\b(?:CROSS|OUTER)\s+APPLY\b/i, "APPLY"]],
  db2: [[/\bWITH\s+UR\b|\bWITH\s+CS\b|\bWITH\s+RR\b/i, "WITH UR"], [/\bFETCH\s+FIRST\s+\d+\s+ROWS?\s+ONLY\b/i, "FETCH FIRST"], [/\bCURRENT\s+(DATE|TIMESTAMP)\b/i, "CURRENT DATE"], [/\bSYSIBM\.\w+|\bSYSCAT\.\w+/i, "SYSIBM"], [/\bVALUE\s*\(|\bPOSSTR\s*\(|\bDAYS\s*\(/i, "Db2 functions"], [/^\s*CONNECT\s+(?:TO\s+\w+|RESET)\s*;/im, "CONNECT TO"]],
  spark: [[/`[^`\n]+`/, "`backticks`"], [/\bLATERAL\s+VIEW\b|\bEXPLODE\s*\(/i, "LATERAL VIEW"], [/\bUSING\s+(DELTA|PARQUET|CSV|JSON)\b/i, "USING delta"], [/\bDISTRIBUTE\s+BY\b|\bCLUSTER\s+BY\b|\bSORT\s+BY\b/i, "DISTRIBUTE BY"], [/\bdate_format\s*\(|\bcollect_list\s*\(/i, "Spark functions"], [/\bCREATE\s+(OR\s+REPLACE\s+)?TEMP(ORARY)?\s+VIEW\b/i, "TEMP VIEW"]],
  postgres: [[/::\s*\w+/, "::cast"], [/\bILIKE\b/i, "ILIKE"], [/\$\$|\$[A-Za-z_]+\$/, "$$ body"], [/\bRETURNING\b/i, "RETURNING"], [/\bON\s+CONFLICT\b/i, "ON CONFLICT"], [/\bSERIAL\b|\bJSONB\b|\bTEXT\[\]/i, "Postgres types"], [/\bDISTINCT\s+ON\s*\(/i, "DISTINCT ON"]],
};

/**
 * The dialect a script is likely written in, by the marks only one dialect has.
 * @param {string} sql
 * @returns {{ dialect: string, marks: string[] }} dialect "" when nothing marks it
 */
export function guessDialect(sql) {
  const s = String(sql || "").replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, " ");
  let best = "", marks = [];
  for (const [d, list] of Object.entries(DIALECT_MARKS)) {
    const found = list.filter(([re]) => re.test(s)).map(([, name]) => name);
    if (found.length > marks.length) { best = d; marks = found; }
  }
  return { dialect: best, marks };
}

/**
 * The document's blocks: the script's comments as paragraphs, each statement as code, in the order they come.
 * @param {string} sql
 */
export function sqlBlocks(sql) {
  const { statements, comments } = splitScript(sql);
  const items = [...comments.map((c) => ({ at: c.start, block: { type: "paragraph", text: c.text } })), ...statements.map((st) => ({ at: st.start, block: { type: "code", text: st.text, lang: "sql" } }))];
  items.sort((a, b) => a.at - b.at);
  return { blocks: items.map((x) => x.block), statements, comments };
}
