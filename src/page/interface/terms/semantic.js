// SPDX-License-Identifier: Apache-2.0
// The company's terms joined to its data, for every view of the Terms page: each business term with the IT meta's
// standard column it is (application/semantic's proposals, the person's choices kept with the dictionary), and through
// the standard, the tables of every server that have the column (the schema measured against the meta). Made again
// only when the dictionary, its choices, the meta, the schema or the folder change.

import { bridgeIssues, conformance, proposeBridge } from "../../application/semantic/index.js";
import { typeKind } from "../../domain/glossary/index.js";

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ glossary: () => { terms: any[] } | null, dictionary: () => any }} o the dictionary in use, and its record
 */
export function createSemantic(app, o) {
  let made = null, conf = null;
  const keyOfTerm = (t) => String(t.record ?? t.name);
  const proposals = () => {
    const g = o.glossary(), meta = app.meta;
    if (!g || !meta) return null;
    if (made && made.g === g && made.meta === meta && made.corpus === app.corpus) return made;
    const meaning = app.corpus && app.corpus.closeness ? (names, logical) => app.corpus.closeness(logical, names) : null;
    const list = proposeBridge(g.terms, { columns: meta.columns, words: meta.words }, { docs: app.corpus ? app.corpus.docs : [], meaning });
    made = { g, meta, corpus: app.corpus, list, byTerm: new Map(list.map((b) => [b.term.id, b])) };
    return made;
  };
  const choices = () => { const d = o.dictionary(); return (d && d.bridge) || {}; };
  /**
   * A term's standard column, and how it came to be: chosen by a person, sure by itself, to be chosen among candidates
   * (ask), or none.
   */
  const linkOf = (t) => {
    const p = proposals(), b = p && p.byTerm.get(t.id);
    if (!b) return { column: null, how: "none", candidates: [] };
    const chosen = choices()[keyOfTerm(t)];
    if (chosen === "") return { column: null, how: "none", candidates: b.links, declined: true };
    if (chosen) { const l = b.links.find((x) => x.column.physical === chosen); const c = l ? l.column : app.meta.physical(chosen); if (c) return { column: c, how: "chosen", link: l, candidates: b.links }; }
    if (b.sure) return { column: b.links[0].column, how: "sure", link: b.links[0], candidates: b.links };
    return { column: null, how: b.links.length ? "ask" : "none", candidates: b.links };
  };
  return {
    ready: () => !!proposals(),
    keyOfTerm,
    linkOf,
    /** Every term with its link, in the dictionary's order. */
    all() { const p = proposals(); return p ? p.list.map((b) => ({ term: b.term, ...linkOf(b.term) })) : []; },
    /** The term each standard column is, by its physical name in upper case. */
    termByPhysical() { const out = new Map(); for (const x of this.all()) if (x.column) out.set(x.column.physical.toUpperCase(), x.term); return out; },
    /** Where a term and its standard disagree: personal data on one side only, the types. */
    issues(t) { const l = linkOf(t); return l.column ? bridgeIssues(t, l.column, typeKind) : []; },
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
    forget() { made = null; },
  };
}
