// SPDX-License-Identifier: Apache-2.0
// The company's data as the IT meta defines it, with the business terms left-joined to it, for every view of the Voca page
// page: each standard column with at most one term (application/semantic's proposals, the person's choices kept with
// the dictionary by the standard's physical name), a term with the standards it is (its key, its label, its values),
// and through the standards the tables of every server that have them (the schema measured against the meta). Made
// again only when the dictionary, its choices, the meta, the schema or the folder change.

import { assignStandards, bridgeIssues, conformance, proposeBridge } from "../../application/semantic/index.js";
import { typeKind } from "../../domain/glossary/index.js";

const ROLE_ORDER = { key: 0, label: 1, value: 2 };

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ glossary: () => { terms: any[] } | null, dictionary: () => any }} o the dictionary in use, and its record
 */
export function createSemantic(app, o) {
  let made = null, joined = null, conf = null;
  const keyOfTerm = (t) => String(t.record ?? t.name);
  /* the choices, by the standard's physical name; a dictionary of the earlier kind kept them by the term */
  const choices = () => {
    const d = o.dictionary();
    if (!d) return {};
    if (d.standards) return d.standards;
    if (!d.bridge) return {};
    const out = {};
    for (const [term, physical] of Object.entries(d.bridge)) if (physical) out[physical] = term;
    return out;
  };
  const proposals = () => {
    const g = o.glossary(), meta = app.meta;
    if (!g || !meta) return null;
    /* made again for another space of meaning too: its closeness is one of the proposals' grounds */
    const lsa = app.corpus ? app.corpus.lsa : null;
    if (made && made.g === g && made.meta === meta && made.corpus === app.corpus && made.lsa === lsa) return made;
    const meaning = app.corpus && app.corpus.closeness ? (names, logical) => app.corpus.closeness(logical, names) : null;
    const list = proposeBridge(g.terms, { columns: meta.columns, words: meta.words }, { docs: app.corpus ? app.corpus.docs : [], meaning });
    made = { g, meta, corpus: app.corpus, lsa, list };
    joined = null;
    return made;
  };
  /** Every standard column with its term, how it came to be, its candidates and its role. */
  const standards = () => {
    const p = proposals();
    if (!p) return [];
    const d = o.dictionary(), key = JSON.stringify((d && (d.standards || d.bridge)) || {});
    if (joined && joined.p === p && joined.key === key) return joined.rows;
    const byKey = new Map(p.g.terms.map((t) => [keyOfTerm(t), t]));
    joined = { p, key, rows: assignStandards(p.list, app.meta.columns, choices(), keyOfTerm, (k) => byKey.get(k) || null) };
    return joined.rows;
  };
  return {
    ready: () => !!proposals(),
    keyOfTerm,
    choices,
    standards,
    /** A standard column's row, by its physical name. */
    ofStandard(physical) { const up = String(physical).toUpperCase(); return standards().find((r) => r.column.physical.toUpperCase() === up) || null; },
    /** The standards a term is: its key first, then its label, then its values. */
    standardsOf(t) { return standards().filter((r) => r.term && r.term.id === t.id).sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]); },
    /** Standards with no term yet that this term may be: their candidates name it. */
    suggestionsFor(t) { return standards().filter((r) => !r.term && !r.declined && r.candidates.some((c) => c.term.id === t.id)); },
    /** The term each standard column is, by its physical name in upper case. */
    termByPhysical() { const out = new Map(); for (const r of standards()) if (r.term) out.set(r.column.physical.toUpperCase(), r.term); return out; },
    /** Where a term and its standards disagree on the type. */
    issues(t) { return this.standardsOf(t).flatMap((r) => bridgeIssues(t, r.column, typeKind)); },
    /** The schema measured against the meta. */
    conformance() {
      if (!app.schema || !app.schema.size || !app.meta) return null;
      if (!conf || conf.schema !== app.schema || conf.meta !== app.meta) conf = { schema: app.schema, meta: app.meta, value: conformance(app.schema, app.meta) };
      return conf.value;
    },
    /** The tables of every server that have a standard column: as named, or under a near, non-standard name. */
    usesOf(physical) {
      const c = this.conformance();
      if (!c) return [];
      const up = String(physical).toUpperCase();
      return c.columns.filter((x) => x.column.toUpperCase() === up || (x.near && x.near.physical.toUpperCase() === up));
    },
    /** The standard a page is choosing a term for, if any, and what is typed to find it. */
    asking: null,
    find: "",
    /** The terms of the dictionary in use. */
    terms() { const g = o.glossary(); return g ? g.terms : []; },
    forget() { made = null; joined = null; },
  };
}
