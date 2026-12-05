// SPDX-License-Identifier: Apache-2.0
// A dictionary shown as code: JSON (as the page saves it) or YAML (Apache Ossie), coloured by its parts (keys, strings,
// numbers, true/false/null, comments), with Copy and Save in the block's corner.

import { esc } from "../app/index.js";

/** JSON text as HTML, its parts in spans. */
export function highlightJson(text) {
  return esc(text).replace(/(&quot;(?:[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)/g, (_m, str, colon, lit, num) => {
    if (str) return `<span class="${colon ? "ck" : "cs"}">${str}</span>${colon || ""}`;
    if (lit) return `<span class="cl">${lit}</span>`;
    return `<span class="cn">${num}</span>`;
  });
}

/** YAML text as HTML: comments, keys, strings, numbers and literals in spans, a line at a time. */
export function highlightYaml(text) {
  return text.split("\n").map((line) => {
    if (/^\s*#/.test(line)) return `<span class="cc">${esc(line)}</span>`;
    const m = /^(\s*(?:- )?)([^:\s"][^:]*?|"[^"]*")(:)(\s.*)?$/.exec(line);
    const value = (v) => {
      const t = v.trim();
      if (!t) return esc(v);
      const cls = /^".*"$/.test(t) ? "cs" : /^(true|false|null)$/.test(t) ? "cl" : /^-?\d+(\.\d+)?$/.test(t) ? "cn" : "cv";
      return esc(v.slice(0, v.indexOf(t))) + `<span class="${cls}">${esc(t)}</span>`;
    };
    if (m) return esc(m[1]) + `<span class="ck">${esc(m[2])}</span>${m[3]}${m[4] ? value(m[4]) : ""}`;
    const item = /^(\s*- )(.*)$/.exec(line);
    return item ? esc(item[1]) + value(item[2]) : esc(line);
  }).join("\n");
}

/**
 * The block: highlighted code with Copy and Save.
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ text: string, lang: "json" | "yaml", file: string }} o
 */
export function codeBlock(app, o) {
  const html = o.lang === "json" ? highlightJson(o.text) : highlightYaml(o.text);
  return `<div class="tcode"><div class="tcodeacts"><span class="tcodelang">${esc(o.file)}</span><button type="button" data-code="copy">${esc(app.t("code.copy"))}</button><button type="button" class="primary" data-code="save">${esc(app.t("code.save"))}</button></div><pre><code>${html}</code></pre></div>`;
}
