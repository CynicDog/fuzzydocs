// SPDX-License-Identifier: Apache-2.0
// Small helpers every view uses to write HTML: text escaped, text with ranges marked, sizes and dates in the page's
// language.

/** Text made safe for HTML. */
export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/**
 * Text with the characters at `positions` (or the [start, end) `ranges`) wrapped in `tag`.
 * @param {string} text
 * @param {{ positions?: number[], ranges?: [number, number][], tag?: string }} o
 */
export function marked(text, o) {
  const s = String(text ?? ""), tag = o.tag || "b";
  const on = new Uint8Array(s.length);
  for (const p of o.positions || []) if (p >= 0 && p < s.length) on[p] = 1;
  for (const [a, b] of o.ranges || []) for (let i = Math.max(0, a); i < Math.min(s.length, b); i++) on[i] = 1;
  let out = "", open = false;
  for (let i = 0; i < s.length; i++) {
    if (on[i] && !open) { out += "<" + tag + ">"; open = true; }
    if (!on[i] && open) { out += "</" + tag + ">"; open = false; }
    out += esc(s[i]);
  }
  return out + (open ? "</" + tag + ">" : "");
}

/** A size in bytes as a person reads it. */
export function sizeText(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(bytes < 10240 ? 1 : 0) + " KB";
  return (bytes / 1024 / 1024).toFixed(bytes < 10485760 ? 1 : 0) + " MB";
}

/** A time as a date in a language, or "" when unknown. */
export function dateText(ms, lang) {
  if (!ms) return "";
  try {
    return new Intl.DateTimeFormat(lang, { year: "numeric", month: "short", day: "numeric" }).format(new Date(ms));
  } catch (_e) {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

/** A document's folder: its path without its name. */
export function folderOf(path) {
  const at = path.lastIndexOf("/");
  return at < 0 ? "" : path.slice(0, at);
}

/** The colour class of a family, for its dot. */
export function familyClass(family) {
  return "f-" + family;
}

/**
 * Fills the elements under `root` that name a message: `data-t` sets the text, `data-t-label` the label (aria-label
 * and title), `data-t-title` the title alone (a hint beside a visible name), `data-t-placeholder` the placeholder.
 * @param {ParentNode} root
 * @param {(key: string) => string} t
 */
export function applyMessages(root, t) {
  for (const el of root.querySelectorAll("[data-t]")) el.textContent = t(el.getAttribute("data-t"));
  for (const el of root.querySelectorAll("[data-t-label]")) {
    const text = t(el.getAttribute("data-t-label"));
    el.setAttribute("aria-label", text);
    if (!el.matches("dialog,aside,section,[role=group]")) el.title = text;
  }
  for (const el of root.querySelectorAll("[data-t-title]")) el.title = t(el.getAttribute("data-t-title"));
  for (const el of root.querySelectorAll("[data-t-placeholder]")) el.setAttribute("placeholder", t(el.getAttribute("data-t-placeholder")));
}
