// SPDX-License-Identifier: Apache-2.0
// What a SQL script says, made small: from metchurial-js's exact reading (its references and its neutral model) to what
// the page uses.
// - the dialect it reads in (the guess first; else the one with fewest errors) and how many errors remain;
// - the tables it reads and those it writes (INSERT, UPDATE, MERGE, CREATE … AS), its CTEs;
// - the columns it names, each resolved through the aliases and CTEs in scope to its table;
// - its joins, each with the columns on either side of each equality in its condition;
// - its aggregates (SUM, AVG, COUNT, MIN, MAX) with the column each is over and the name it is given;
// - the lineage of each output column of each statement: the source columns it comes from, through CTEs and subqueries.
//
// `summarizeSql` is one function with nothing outside it, on purpose: the page sends its text to the worker that runs
// metchurial-js (infrastructure/sql), and the tests call it directly with the bundle loaded.

/**
 * @param {any} M metchurial-js (`Metchurial`)
 * @param {string} sql
 * @param {string} [guess] a dialect to try first
 */
export function summarizeSql(M, sql, guess) {
  const ORDER = ["spark", "db2", "postgres", "tsql"];
  const errorsOf = (a) => a.diagnostics.filter((d) => d.severity === "error").length;
  let dialect = guess || "", a = null;
  if (guess) a = M.analyze(sql, { dialect: guess });
  if (!a || errorsOf(a)) {
    /* T-SQL's grammar is the slowest: tried only when it is guessed */
    for (const d of ORDER.filter((x) => x !== guess && x !== "tsql")) {
      const b = M.analyze(sql, { dialect: d });
      if (!a || errorsOf(b) < errorsOf(a)) { a = b; dialect = d; }
      if (!errorsOf(b)) break;
    }
  }
  const nameOf = (parts) => (parts || []).map((p) => (typeof p === "string" ? p : p.name)).join(".");
  const tables = new Map(), writes = new Set(), columns = new Map(), aggregates = [], joins = [], lineage = [];
  const ctes = new Set(a.refs.ctes || []);

  /* WITH … INSERT INTO t … (Spark, Postgres, T-SQL) is a form the neutral model does not hold; the same statement
     written INSERT INTO t … WITH … SELECT is, so it is read so */
  const insertFirst = (text) => {
    let depth = 0, q = "";
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === q) q = ""; continue; }
      if (c === "'" || c === '"' || c === "`") { q = c; continue; }
      if (c === "(") depth++;
      else if (c === ")") depth--;
      else if (depth === 0 && /^INSERT\b/i.test(text.slice(i, i + 7)) && /\s/.test(text[i - 1] || " ")) {
        const ins = /^INSERT\s+(INTO\s+)?[^\s(]+(\s*\([^)]*\))?/i.exec(text.slice(i));
        if (!ins) return null;
        return ins[0] + " " + text.slice(0, i).trim() + " " + text.slice(i + ins[0].length).trim();
      }
    }
    return null;
  };
  let models = [];
  try {
    for (const st of M.buildModels(sql, { dialect }).statements) {
      let m = st.model;
      if ((!m || st.unrepresentable) && st.range) {
        const text = sql.slice(st.range[0], st.range[1]);
        const again = /^\s*WITH\b/i.test(text) ? insertFirst(text) : null;
        if (again) { try { const r = M.buildModels(again, { dialect }).statements[0]; if (r && r.model && !r.unrepresentable) m = r.model; } catch (_e) { /* kept as it was */ } }
      }
      if (m) models.push(m);
    }
  } catch (_e) { models = []; }
  /* a CTE's output columns, each with its sources, for resolving what reads it */
  const cteCols = new Map();
  const useColumn = (table, column) => { if (!table || !column || column === "*") return; const k = table + "." + column; if (!columns.has(k)) columns.set(k, { table, column }); };

  /* the sources (table.column) an expression draws on, in a scope of aliases */
  const sourcesOf = (expr, scope, out = []) => {
    if (!expr || typeof expr !== "object") return out;
    if (Array.isArray(expr)) { for (const e of expr) sourcesOf(e, scope, out); return out; }
    if (expr.kind === "column") {
      const q = expr.qualifier && expr.qualifier.length ? expr.qualifier[expr.qualifier.length - 1] : "";
      const at = q ? scope.get(q) : scope.size === 1 ? [...scope.values()][0] : null;
      if (at && at.cte) { for (const s of (cteCols.get(at.cte) || new Map()).get(expr.name) || []) out.push(s); }
      else if (at && at.table) { useColumn(at.table, expr.name); out.push(at.table + "." + expr.name); }
      else if (!q && scope.size > 1) {
        /* unqualified among several: the one real table that could hold it is not known; kept unresolved */
        out.push("?." + expr.name);
      }
      return out;
    }
    if (expr.kind === "query" || expr.kind === "select" || expr.kind === "setop") { walkQuery(expr, scope); return out; }
    for (const [k, v] of Object.entries(expr)) if (k !== "range" && v && typeof v === "object") sourcesOf(v, scope, out);
    return out;
  };
  /* the aliases a FROM brings into scope, and its joins' equalities */
  const fromScope = (from, outer) => {
    const scope = new Map(outer);
    const visit = (f) => {
      if (!f) return;
      if (f.kind === "table") {
        const full = nameOf(f.name), alias = f.alias || (f.name && f.name.length ? f.name[f.name.length - 1].name : full);
        scope.set(alias, ctes.has(full) ? { cte: full } : { table: full });
        /* read: a table in a FROM, not a CTE */
        if (!ctes.has(full)) tables.set(full, { name: f.name[f.name.length - 1].name, full });
      } else if (f.kind === "subquery") {
        const inner = walkQuery(f.query, outer);
        if (f.alias) { cteCols.set("\u0001" + f.alias, inner); scope.set(f.alias, { cte: "\u0001" + f.alias }); }
      } else if (f.kind === "join") {
        visit(f.left);
        visit(f.right);
      }
    };
    for (const f of from || []) visit(f);
    /* the join conditions, now that every alias is known */
    const onOf = (f) => {
      if (!f || f.kind !== "join") return;
      onOf(f.left);
      onOf(f.right);
      const pairs = [];
      const eq = (e) => {
        if (!e || typeof e !== "object") return;
        if (e.kind === "binary" && e.op === "=" && e.left && e.right && e.left.kind === "column" && e.right.kind === "column") {
          const l = sourcesOf(e.left, scope)[0], r = sourcesOf(e.right, scope)[0];
          if (l && r) pairs.push([l, r]);
        } else if (e.kind === "binary" && /^and$/i.test(e.op)) { eq(e.left); eq(e.right); }
      };
      eq(f.on);
      const side = (x) => (x && x.kind === "table" ? nameOf(x.name) : x && x.kind === "subquery" ? "(" + (x.alias || "subquery") + ")" : "");
      if (pairs.length || f.on) joins.push({ type: f.joinType || "", left: side(f.left) || (pairs[0] ? pairs[0][0].split(".").slice(0, -1).join(".") : ""), right: side(f.right), on: pairs });
    };
    for (const f of from || []) onOf(f);
    return scope;
  };
  /* a query's output columns, each with its sources; aggregates noted on the way */
  function walkQuery(q, outer = new Map()) {
    if (!q) return new Map();
    if (q.kind === "query") {
      for (const c of q.ctes || []) { ctes.add(c.name); cteCols.set(c.name, walkQuery(c.query, outer)); }
      return walkQuery(q.body, outer);
    }
    if (q.kind === "setop") {
      const l = walkQuery(q.left, outer), r = walkQuery(q.right, outer), out = new Map(l);
      [...r.values()].forEach((src, i) => { const key = [...out.keys()][i]; if (key !== undefined) out.set(key, [...new Set([...out.get(key), ...src])]); });
      return out;
    }
    if (q.kind !== "select") { sourcesOf(q, outer); return new Map(); }
    const scope = fromScope(q.from, outer), out = new Map();
    for (const part of ["where", "groupBy", "having", "orderBy"]) if (q[part]) sourcesOf(q[part], scope);
    (q.items || []).forEach((item, i) => {
      const e = item.expr || item;
      if (e && e.kind === "star") { for (const [alias, at] of scope) if (at.table) out.set(alias + ".*", [at.table + ".*"]); return; }
      const src = [...new Set(sourcesOf(e, scope))];
      const name = item.alias || (e && e.kind === "column" ? e.name : "col" + (i + 1));
      out.set(name, src);
      if (e && e.kind === "call" && /^(sum|avg|count|min|max)$/i.test(e.name || "")) aggregates.push({ fn: String(e.name).toUpperCase(), over: src[0] || "", as: item.alias || "" });
    });
    return out;
  }

  models.forEach((m, n) => {
    let out = new Map(), target = "";
    if (m.kind === "query") out = walkQuery(m);
    else if (m.kind === "insert") { target = nameOf(m.table); out = walkQuery(m.source); }
    else if (m.kind === "createTable" || m.kind === "createView") { target = nameOf(m.name); out = walkQuery(m.query); }
    else if (m.kind === "update" || m.kind === "delete" || m.kind === "merge") {
      const t = m.table || m.target;
      target = t ? nameOf(t.name || t) : "";
      const scope = new Map(target ? [[t && t.alias ? t.alias : target.split(".").pop(), { table: target }]] : []);
      sourcesOf({ ...m, table: undefined, target: undefined }, scope);
      if (m.set) for (const s of m.set) useColumn(target, nameOf(s.column));
    } else sourcesOf(m, new Map());
    if (target) writes.add(target);
    /* an INSERT's listed columns name its output */
    const names = m.kind === "insert" && m.columns && m.columns.length ? m.columns : [...out.keys()];
    const outs = [...out.values()];
    if (outs.length) lineage.push({ statement: n, target, columns: names.map((name, i) => ({ name, from: outs[i] || [] })) });
  });
  return { dialect, errors: errorsOf(a), statements: a.statements.length, reads: [...tables.values()], writes: [...writes], ctes: [...ctes].filter((c) => !c.startsWith("\u0001")), columns: [...columns.values()], joins, aggregates, lineage };
}
