// SPDX-License-Identifier: Apache-2.0
// Sensitive data governance on the Terms page, beside Ossie and the schema: the company's registry files and what
// they mean for the folder open.
// - the files (sensitive, permission, schema), opened or replaced here as in Settings;
// - the folder's sensitive columns, each with its file, table, type and rule, how it was matched (by name, a near
//   name, its table's `*`, the dictionary) and a masked sample; those the employee's permissions unmask;
// - the near names, to be checked: a typo masked, or a column that only looks like one;
// - the suspects: columns whose values look sensitive but no entry names, saved as entries to add;
// - what the folder's queries expose: output columns whose lineage comes from a sensitive column;
// - entries naming a column the schema's table does not have.

import { queryExposures, staleEntries, suspectEntries } from "../../application/glossary/index.js";
import { keyOfName, maskByRule } from "../../domain/privacy/index.js";
import { esc, familyClass } from "../app/index.js";

/** @param {ReturnType<import("../app/app.js").createApp>} app */
export function governanceView(app) {
  const docLink = (i) => { const d = app.corpus.docs[i]; return `<button type="button" class="tdoc" data-doc="${i}" title="${esc(d.path)}"><span class="dot ${familyClass(d.family)}"></span>${esc(d.name)}</button>`; };
  const tableOf = (m) => { const t = app.corpus.docs[m.doc].tables[m.table]; return t.db ? t.db.name : [t.sheet, t.title || t.range].filter(Boolean).join(" · ") || "—"; };
  const typeRule = (encType, rule) => esc([encType, rule].filter(Boolean).join(" · ") || app.t("gov.dictionary"));
  const sampleOf = (m) => { const t = app.corpus.docs[m.doc].tables[m.table], v = (t.rows || []).map((r) => r[m.col]).find((x) => String(x ?? "").trim()); return v === undefined ? "" : maskByRule(String(v), m.encType, m.rule); };
  return {
    main() {
      const p = app.privacy, r = p.registry, c = app.corpus;
      const file = (kind) => { const f = r.files[kind]; return `<div class="trel"><b>${esc(app.t("registry." + kind))}</b><span class="trel-ev">${f ? esc(f.name) + " · " + esc(app.t("registry.entries", { n: f.entries.toLocaleString(app.lang) })) : "—"}</span><span class="grow"></span><button type="button" data-gov-open="${kind}">${esc(app.t(f ? "registry.replace" : "registry.open"))}</button></div>`; };
      let html = `<div class="tbar1"><h2>${esc(app.t("gov.title"))}</h2></div><p class="thint">${esc(app.t("gov.why"))}</p>` +
        `<section>${file("sensitive")}${file("permission")}${file("schema")}<p class="thint">${esc(app.t("gov.employee", { id: r.employeeId || "—", how: app.t(r.strict ? "registry.strict" : "registry.loose") }))}</p></section>` +
        `<input type="file" data-gov-file accept=".json,.csv,.tsv,.txt" hidden>`;
      if (!c) return html + `<p class="thint">${esc(app.t("terms.openFolder"))}</p>`;
      const matches = p.matches || [], near = matches.filter((m) => m.how === "near"), granted = matches.filter((m) => m.granted);
      const exposures = queryExposures(c.docs, (col, at) => app.cellRule(col, at));
      const stale = r.index ? staleEntries([...r.index.byName.values()].flat(), app.schema, keyOfName) : [];
      html += `<div class="tcards"><div class="tcard${matches.length ? " warn" : ""}"><b>${matches.length - granted.length}</b><span>${esc(app.t("gov.masked"))}</span></div><div class="tcard"><b>${near.length}</b><span>${esc(app.t("gov.near"))}</span></div>` +
        `<div class="tcard${p.suspects.length ? " warn" : ""}"><b>${p.suspects.length}</b><span>${esc(app.t("gov.suspects"))}</span></div><div class="tcard"><b>${exposures.length}</b><span>${esc(app.t("gov.exposed"))}</span></div><div class="tcard"><b>${granted.length}</b><span>${esc(app.t("gov.granted"))}</span></div></div>`;
      html += `<section><h3>${esc(app.t("gov.columns"))}</h3>` + (matches.length ? `<div class="ttable"><table><thead><tr><th>${esc(app.t("terms.c.file"))}</th><th>${esc(app.t("schema.table"))}</th><th>${esc(app.t("schema.column"))}</th><th>${esc(app.t("gov.type"))}</th><th>${esc(app.t("gov.how"))}</th><th>${esc(app.t("gov.sample"))}</th></tr></thead><tbody>` +
        matches.slice(0, 300).map((m) => `<tr class="${m.granted ? "off" : ""}"><td>${docLink(m.doc)}</td><td>${esc(tableOf(m))}</td><td><b>${esc(m.header)}</b></td><td>${typeRule(m.encType, m.rule)}</td><td>${esc(app.t("gov.how." + (m.from === "dictionary" ? "dictionary" : m.how)))}${m.granted ? " · " + esc(app.t("gov.grantedTo", { id: r.employeeId })) : ""}</td><td><code>${esc(m.granted ? "" : sampleOf(m))}</code></td></tr>`).join("") + "</tbody></table></div>" : `<p class="tnone">${esc(app.t(r.index || p.names.size ? "gov.noColumns" : "gov.noFile"))}</p>`) + "</section>";
      if (near.length) html += `<section><h3>${esc(app.t("gov.nearTitle"))}</h3><p class="thint">${esc(app.t("gov.nearWhy"))}</p>${near.map((m) => `<div class="trel">${docLink(m.doc)}<b>${esc(m.header)}</b><span class="trel-arrow">≈</span><b>${esc(m.entry ? m.entry.column : "")}</b><span class="trel-ev">${typeRule(m.encType, m.rule)}</span></div>`).join("")}</section>`;
      html += `<section><h3>${esc(app.t("gov.suspectsTitle"))}</h3><p class="thint">${esc(app.t("gov.suspectsWhy"))}</p>` + (p.suspects.length ? p.suspects.map((s, i) => `<div class="trel">${docLink(s.doc)}<b>${esc(s.header)}</b><span class="tchip">${esc(s.kind)}</span><span class="trel-ev">${esc(app.t("gov.share", { p: Math.round(s.share * 100) }))} · <code>${esc(maskByRule(s.sample, s.kind, ""))}</code></span><span class="grow"></span><button type="button" data-gov-mark="${i}">${esc(app.t("gov.mark"))}</button></div>`).join("") : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) + "</section>";
      html += `<section><h3>${esc(app.t("gov.exposedTitle"))}</h3><p class="thint">${esc(app.t("gov.exposedWhy"))}</p>` + (exposures.length ? exposures.slice(0, 200).map((x) => `<div class="trel">${docLink(x.doc)}<b>${esc(x.target || app.t("reader.sql.result", { n: x.statement + 1 }))}.${esc(x.output)}</b><span class="trel-arrow">←</span><code>${esc(x.from)}</code><span class="trel-ev">${typeRule(x.encType, x.rule)}</span></div>`).join("") : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) + "</section>";
      if (stale.length) html += `<section><h3>${esc(app.t("gov.staleTitle"))}</h3><p class="thint">${esc(app.t("gov.staleWhy"))}</p>${stale.slice(0, 100).map((e) => `<div class="trel"><code>${esc([e.schema, e.table, e.column].filter(Boolean).join("."))}</code><span class="trel-ev">${typeRule(e.encType, e.rule)}</span></div>`).join("")}</section>`;
      return html;
    },
    /** A suspect marked as personal data, in the page: by its table and the kind its values have. */
    markSuspect(i) { const s = app.privacy.suspects[i]; if (!s) return; const [e] = suspectEntries([s]); app.actions.markSensitive({ ...e, encType: e.enc_type }); },
  };
}
