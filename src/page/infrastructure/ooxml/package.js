// SPDX-License-Identifier: Apache-2.0
// An Office Open XML package (ECMA-376 Part 2): a zip whose parts are found through relationship parts. The package's
// own relationships (`_rels/.rels`) name the main part; each part's relationships (`dir/_rels/name.rels`) name the parts
// it uses. Relationship types are matched by their last path segment, so the Transitional and Strict namespaces both
// read.

import { ReadRefusal } from "../../domain/document/index.js";
import { Unreadable } from "../../domain/vocabulary/index.js";
import { saxParse } from "../xml/index.js";
import { zipOpen, zipText } from "../zip/index.js";

/**
 * A part's relationship.
 * @typedef {{ id: string, type: string, target: string, external: boolean }} Rel
 */

/** A target resolved against the folder of the part that names it: `../media/a.png` from `ppt/slides`. */
export function resolvePart(fromPart, target) {
  if (target.startsWith("/")) return target.slice(1);
  const dir = fromPart.includes("/") ? fromPart.slice(0, fromPart.lastIndexOf("/")).split("/") : [];
  for (const seg of target.split("/")) {
    if (seg === "..") dir.pop();
    else if (seg && seg !== ".") dir.push(seg);
  }
  return dir.join("/");
}

/** The relationships part of a part: `word/_rels/document.xml.rels` for `word/document.xml`; `_rels/.rels` for "". */
function relsPathOf(part) {
  if (!part) return "_rels/.rels";
  const at = part.lastIndexOf("/");
  return (at < 0 ? "" : part.slice(0, at + 1)) + "_rels/" + part.slice(at + 1) + ".rels";
}

/**
 * A part's relationships; none when it has no relationships part.
 * @param {{ byName: Map<string, unknown> }} zip
 * @param {string} part "" for the package's own
 * @returns {Promise<Rel[]>}
 */
export async function relsOf(zip, part) {
  const path = relsPathOf(part);
  if (!zip.byName.has(path)) return [];
  const out = [];
  saxParse(await zipText(zip, path), {
    open(local, a) {
      if (local !== "Relationship") return;
      const external = (a.TargetMode || "").toLowerCase() === "external";
      const type = String(a.Type || "").split("/").pop();
      out.push({ id: a.Id || "", type, target: external ? a.Target || "" : resolvePart(part, a.Target || ""), external });
    },
  });
  return out;
}

/** The package's core properties (title, subject, creator, keywords, dates), each as text. */
async function corePropsOf(zip, rels) {
  const rel = rels.find((r) => r.type === "core-properties");
  const path = rel ? rel.target : "docProps/core.xml";
  if (!zip.byName.has(path)) return {};
  const meta = {}, keep = { title: "title", subject: "subject", creator: "creator", keywords: "keywords", description: "description", lastModifiedBy: "lastModifiedBy", created: "created", modified: "modified" };
  let at = null;
  saxParse(await zipText(zip, path), {
    open(local) { at = keep[local] || null; },
    close() { at = null; },
    text(s) { if (at && s.trim()) meta[at] = (meta[at] ? meta[at] : "") + s.trim(); },
  });
  return meta;
}

/** The content type of a part, from `[Content_Types].xml`: its override, else its extension's default. */
async function contentTypeOf(zip, part) {
  if (!zip.byName.has("[Content_Types].xml")) return "";
  let found = "", byExt = "";
  const ext = part.slice(part.lastIndexOf(".") + 1).toLowerCase();
  saxParse(await zipText(zip, "[Content_Types].xml"), {
    open(local, a) {
      if (local === "Override" && String(a.PartName || "").replace(/^\//, "") === part) found = a.ContentType || "";
      else if (local === "Default" && String(a.Extension || "").toLowerCase() === ext) byExt = a.ContentType || "";
    },
  });
  return found || byExt;
}

/**
 * Opens a package: its zip, its main part, what the main part is (by its content type: "word", "excel" or
 * "powerpoint"), its core properties and its parts' names and sizes.
 * @param {Uint8Array} bytes
 */
export async function openPackage(bytes) {
  const zip = zipOpen(bytes);
  const rels = await relsOf(zip, "");
  const main = rels.find((r) => r.type === "officeDocument" && !r.external);
  if (!main || !zip.byName.has(main.target)) throw new ReadRefusal(Unreadable.DAMAGED, "no main part: not an Office document");
  const type = await contentTypeOf(zip, main.target);
  const what = /wordprocessingml/.test(type) ? "word" : /spreadsheetml/.test(type) ? "excel" : /presentationml/.test(type) ? "powerpoint"
    : main.target.startsWith("word/") ? "word" : main.target.startsWith("xl/") ? "excel" : main.target.startsWith("ppt/") ? "powerpoint" : "";
  if (!what) throw new ReadRefusal(Unreadable.UNSUPPORTED, "a main part of type " + type);
  const meta = await corePropsOf(zip, rels);
  const parts = zip.entries.filter((e) => !e.name.endsWith("/")).map((e) => ({ name: e.name, size: e.size }));
  return { zip, main: main.target, what, meta, parts };
}
