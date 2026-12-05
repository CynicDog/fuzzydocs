// SPDX-License-Identifier: Apache-2.0
// Where a fact came from, said in a few words:
// - `placeText`: where a passage is in its file ("Slide 3 · 비용과 예산", "Page 2", "Sheet 1 · A3:C6", "§ 예산 배분 원칙",
//   "line 12");
// - `sourceText`: when its file was last changed and by whom ("2026-03-09 · 재무팀").

import { dateText } from "./html.js";

/**
 * @param {ReturnType<import("./app.js").createApp>} app
 * @param {import("../../domain/document/passages.js").PassagePlace} place
 */
export function placeText(app, place) {
  if (!place) return "";
  const parts = [];
  if (place.kind === "page") parts.push(app.t("reader.page", { n: place.n }));
  else if (place.kind === "slide") parts.push(app.t("reader.slide", { n: place.n }));
  else if (place.kind === "notes") parts.push(app.t("reader.slide", { n: place.n }) + " · " + app.t("reader.notes"));
  else if (place.kind === "sheet") parts.push(app.t("reader.sheet", { n: place.n }) + (place.range ? " · " + place.range : ""));
  else if (place.kind === "chat" && place.title) parts.push(place.title);
  if (place.heading) parts.push("§ " + place.heading);
  else if (place.kind === "slide" && place.title) parts.push(place.title);
  if (!parts.length) parts.push(app.t("place.line", { n: place.line }));
  return parts.join(" · ");
}

/**
 * @param {ReturnType<import("./app.js").createApp>} app
 * @param {{ modified?: number, meta?: { modified?: string, created?: string, lastModifiedBy?: string, creator?: string } }} doc
 */
export function sourceText(app, doc) {
  const m = doc.meta || {}, when = Date.parse(m.modified || "") || doc.modified || Date.parse(m.created || "");
  return [Number.isFinite(when) && when ? dateText(when, app.lang) : "", m.lastModifiedBy || m.creator || ""].filter(Boolean).join(" · ");
}
