// SPDX-License-Identifier: Apache-2.0
// A term's 계산식 as a small expression the page can run over a table's columns. It is not SQL:
// - numbers, 'text', column names (a name of letters, digits and _, or any name in [brackets]: [예산(백만원)]);
// - arithmetic + - * / (also × ÷), comparisons = <> != < <= > >=, AND, OR, NOT, parentheses;
// - SUM, AVG, COUNT, MIN, MAX over a column or a row's expression, Σ x as SUM(x); IF(condition, then, else).
// A formula with an aggregate gives one value for the table; one without gives a value for each row.
// Errors name the place (the character the parser stopped at) and the cause, as a code and its values, for the page to
// say in its language.

const AGGREGATES = new Set(["SUM", "AVG", "COUNT", "MIN", "MAX"]);
const FUNCTIONS = new Set([...AGGREGATES, "IF"]);
const KEYWORDS = new Set(["AND", "OR", "NOT"]);

/** An error of a formula: a code (formula.err.*), its values, and where in the formula. */
export class FormulaError extends Error {
  /** @param {string} code @param {Record<string, any>} [params] @param {number} [at] */
  constructor(code, params = {}, at = -1) {
    super(code + " " + JSON.stringify(params) + (at >= 0 ? " at " + at : ""));
    this.code = code;
    this.params = params;
    this.at = at;
  }
}

/** The tokens of a formula, each with where it starts. */
function tokens(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    const at = i, rest = src.slice(i);
    /* Σ is a letter too: taken as the sum before names */
    if (c === "Σ" || c === "∑") { out.push({ t: "op", v: "Σ", at }); i++; continue; }
    /* a number; a comma only as a thousands separator (1,200), so IF(a > 400, …) keeps its comma */
    const num = /^(\d{1,3}(,\d{3})+|\d+)(\.\d+)?(?![\p{L}\d_])/u.exec(rest);
    if (num) { out.push({ t: "num", v: Number(num[0].replace(/,/g, "")), at }); i += num[0].length; continue; }
    const name = /^[\p{L}\d_][\p{L}\p{N}_]*/u.exec(rest);
    if (name) {
      const up = name[0].toUpperCase();
      out.push(KEYWORDS.has(up) ? { t: "op", v: up, at } : { t: "name", v: name[0], at });
      i += name[0].length;
      continue;
    }
    if (c === "[") {
      const end = src.indexOf("]", i);
      if (end < 0) throw new FormulaError("formula.err.bracket", {}, at);
      out.push({ t: "name", v: src.slice(i + 1, end).trim(), at, quoted: true });
      i = end + 1;
      continue;
    }
    if (c === "'" || c === "‘") {
      const close = c === "'" ? "'" : "’", end = src.indexOf(close, i + 1);
      if (end < 0) throw new FormulaError("formula.err.quote", {}, at);
      out.push({ t: "str", v: src.slice(i + 1, end), at });
      i = end + 1;
      continue;
    }
    const op = /^(<=|>=|<>|!=|[-+*/×÷=<>(),%])/.exec(rest);
    if (op) {
      const v = { "×": "*", "÷": "/" }[op[0]] || op[0];
      out.push({ t: "op", v, at });
      i += op[0].length;
      continue;
    }
    throw new FormulaError("formula.err.char", { char: c }, at);
  }
  out.push({ t: "end", v: "", at: src.length });
  return out;
}

const BINDING = { OR: 1, AND: 2, "=": 3, "<>": 3, "!=": 3, "<": 3, "<=": 3, ">": 3, ">=": 3, "+": 4, "-": 4, "*": 5, "/": 5 };

/**
 * A formula read into a tree.
 * @param {string} src
 * @returns {any} the tree: { k: "num" | "str" | "col" | "bin" | "not" | "neg" | "call", … , at }
 */
export function parseFormula(src) {
  const ts = tokens(String(src || ""));
  let p = 0;
  const peek = () => ts[p], next = () => ts[p++];
  const expect = (v) => { const t = next(); if (t.t !== "op" || t.v !== v) throw new FormulaError(t.t === "end" ? "formula.err.end" : "formula.err.expected", { want: v, got: t.v }, t.at); };
  const primary = () => {
    const t = next();
    if (t.t === "num") return { k: "num", v: t.v, at: t.at };
    if (t.t === "str") return { k: "str", v: t.v, at: t.at };
    if (t.t === "op" && t.v === "(") { const e = expr(0); expect(")"); return e; }
    if (t.t === "op" && t.v === "-") return { k: "neg", e: expr(6), at: t.at };
    if (t.t === "op" && t.v === "NOT") return { k: "not", e: expr(2), at: t.at };
    if (t.t === "op" && t.v === "Σ") return { k: "call", fn: "SUM", args: [expr(6)], at: t.at };
    if (t.t === "name") {
      const up = t.v.toUpperCase();
      if (!t.quoted && peek().t === "op" && peek().v === "(") {
        if (!FUNCTIONS.has(up)) throw new FormulaError("formula.err.function", { name: t.v }, t.at);
        next();
        const args = [];
        if (!(peek().t === "op" && peek().v === ")")) { args.push(expr(0)); while (peek().t === "op" && peek().v === ",") { next(); args.push(expr(0)); } }
        expect(")");
        const want = up === "IF" ? 3 : 1;
        if (args.length !== want) throw new FormulaError("formula.err.args", { name: up, want, got: args.length }, t.at);
        return { k: "call", fn: up, args, at: t.at };
      }
      return { k: "col", name: t.v, at: t.at };
    }
    throw new FormulaError(t.t === "end" ? "formula.err.end" : "formula.err.unexpected", { got: t.v }, t.at);
  };
  const expr = (min) => {
    let left = primary();
    for (;;) {
      const t = peek();
      if (t.t !== "op") {
        /* two values side by side: words, not a formula (부서별 배정액 합계) */
        if (t.t !== "end") throw new FormulaError("formula.err.words", { got: t.v }, t.at);
        return left;
      }
      if (t.v === "%") { next(); left = { k: "bin", op: "/", l: left, r: { k: "num", v: 100, at: t.at }, at: t.at }; continue; }
      const b = BINDING[t.v];
      if (!b || b <= min) return left;
      next();
      left = { k: "bin", op: t.v, l: left, r: expr(b), at: t.at };
    }
  };
  const tree = expr(0);
  if (peek().t !== "end") throw new FormulaError("formula.err.unexpected", { got: peek().v }, peek().at);
  return tree;
}

/** The column names a formula reads, in order, once each. */
export function formulaColumns(tree) {
  const out = [];
  const walk = (n) => {
    if (!n) return;
    if (n.k === "col") { if (!out.includes(n.name)) out.push(n.name); return; }
    for (const x of [n.l, n.r, n.e, ...(n.args || [])]) walk(x);
  };
  walk(tree);
  return out;
}

const hasAggregate = (n) => !!n && ((n.k === "call" && AGGREGATES.has(n.fn)) || [n.l, n.r, n.e, ...(n.args || [])].some(hasAggregate));

/* a cell as a number: thousands separators, spaces and currency signs aside; "" and "-" are blank */
const numberOf = (v) => {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v;
  const s = String(v).trim().replace(/[,\s₩$€£원]/g, "");
  if (s === "" || s === "-" || s === "—") return null;
  if (/^-?\d+(\.\d+)?%$/.test(s)) return Number(s.slice(0, -1)) / 100;
  return /^-?(\d+(\.\d*)?|\.\d+)(e[-+]?\d+)?$/i.test(s) ? Number(s) : NaN;
};

/**
 * A formula run over a table.
 * @param {any} tree from `parseFormula`
 * @param {{ columns: { name: string }[], rows: any[][] }} table
 * @param {(name: string) => number} columnOf the index of the column a name in the formula stands for, or -1
 * @returns {{ kind: "value", value: number | null } | { kind: "rows", values: (number | boolean | string | null)[], blank: number }}
 */
export function runFormula(tree, table, columnOf) {
  const at = new Map();
  for (const name of formulaColumns(tree)) {
    const j = columnOf(name);
    if (j < 0) throw new FormulaError("formula.err.noColumn", { name });
    at.set(name, j);
  }
  /* a row's value of an expression: null when a cell it needs is blank */
  const row = (n, r, i) => {
    switch (n.k) {
      case "num": case "str": return n.v;
      case "col": {
        const raw = r[at.get(n.name)], v = numberOf(raw);
        if (Number.isNaN(v)) throw new FormulaError("formula.err.text", { name: table.columns[at.get(n.name)].name, row: i + 1, value: String(raw) }, n.at);
        return v;
      }
      case "neg": { const v = row(n.e, r, i); return v === null ? null : -v; }
      case "not": { const v = row(n.e, r, i); return v === null ? null : !v; }
      case "call": {
        if (n.fn !== "IF") throw new FormulaError("formula.err.nested", { name: n.fn }, n.at);
        const c = row(n.args[0], r, i);
        return c === null ? null : row(n.args[c ? 1 : 2], r, i);
      }
      case "bin": return binary(n.op, row(n.l, r, i), row(n.r, r, i));
    }
    return null;
  };
  /* the table's value of an expression with aggregates */
  const whole = (n) => {
    switch (n.k) {
      case "num": case "str": return n.v;
      case "col": throw new FormulaError("formula.err.outside", { name: n.name }, n.at);
      case "neg": { const v = whole(n.e); return v === null ? null : -v; }
      case "not": { const v = whole(n.e); return v === null ? null : !v; }
      case "bin": return binary(n.op, whole(n.l), whole(n.r));
      case "call": {
        if (n.fn === "IF") { const c = whole(n.args[0]); return c === null ? null : whole(n.args[c ? 1 : 2]); }
        if (hasAggregate(n.args[0])) throw new FormulaError("formula.err.nested", { name: n.fn }, n.at);
        const vs = table.rows.map((r, i) => row(n.args[0], r, i)).filter((v) => v !== null);
        if (n.fn === "COUNT") return vs.length;
        if (!vs.length) return null;
        if (n.fn === "SUM") return vs.reduce((a, b) => a + b, 0);
        if (n.fn === "AVG") return vs.reduce((a, b) => a + b, 0) / vs.length;
        return n.fn === "MIN" ? Math.min(...vs) : Math.max(...vs);
      }
    }
    return null;
  };
  if (hasAggregate(tree)) return { kind: "value", value: whole(tree) };
  const values = table.rows.map((r, i) => row(tree, r, i));
  return { kind: "rows", values, blank: values.filter((v) => v === null).length };
}

function binary(op, a, b) {
  if (a === null || b === null) return op === "AND" ? (a === false || b === false ? false : null) : op === "OR" ? (a === true || b === true ? true : null) : null;
  switch (op) {
    case "+": return a + b;
    case "-": return a - b;
    case "*": return a * b;
    case "/": return b === 0 ? null : a / b;
    case "=": return a === b;
    case "<>": case "!=": return a !== b;
    case "<": return a < b;
    case "<=": return a <= b;
    case ">": return a > b;
    case ">=": return a >= b;
    case "AND": return !!a && !!b;
    case "OR": return !!a || !!b;
  }
  return null;
}
