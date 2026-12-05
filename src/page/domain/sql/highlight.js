// SPDX-License-Identifier: Apache-2.0
// SQL text as tokens, for colouring it in the reader: comments, strings, quoted names, numbers, keywords, functions
// (a name before a parenthesis), operators and the rest, in the order they come, every character of the text in one.
// It reads text, not grammar: a dialect's keyword it does not know is a name.

const SQL_KEYWORDS = new Set(("select from where and or not in is null as on join inner left right full outer cross natural using group by order " +
  "having limit offset fetch first next rows row only union all intersect except distinct insert into values update set delete merge when matched " +
  "then else end case create replace view table temporary temp with recursive drop alter add column index primary key foreign references unique " +
  "default check constraint if exists between like ilike similar asc desc nulls last over partition window range preceding following unbounded " +
  "current lateral returning truncate grant revoke begin commit rollback declare cursor for while loop return returns function procedure call " +
  "exec execute go top percent pivot unpivot qualify cast convert interval true false any some escape collate within filter").split(" "));

/**
 * @param {string} text
 * @returns {{ kind: "comment" | "string" | "name" | "number" | "keyword" | "function" | "operator" | "text", text: string }[]}
 */
export function sqlTokens(text) {
  const out = [], s = String(text || "");
  const re = /(--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|('(?:[^']|'')*'?)|("(?:[^"]|"")*"?|`[^`]*`?|\[[^\]\n]*\]?)|(\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)|([A-Za-z_가-힣][\w$#가-힣]*)|([<>=!|+\-*/%^&~:;,.()]+)|(\s+|.)/gy;
  for (let m = re.exec(s); m && m[0]; m = re.exec(s)) {
    const [t, comment, str, quoted, num, word, op] = m;
    if (comment) out.push({ kind: "comment", text: t });
    else if (str) out.push({ kind: "string", text: t });
    else if (quoted) out.push({ kind: "name", text: t });
    else if (num) out.push({ kind: "number", text: t });
    else if (word) {
      const next = s.slice(re.lastIndex).match(/^\s*\(/);
      out.push({ kind: SQL_KEYWORDS.has(word.toLowerCase()) ? "keyword" : next ? "function" : "text", text: t });
    } else if (op) out.push({ kind: "operator", text: t });
    else out.push({ kind: "text", text: t });
  }
  return out;
}
