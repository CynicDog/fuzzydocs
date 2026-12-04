// SPDX-License-Identifier: Apache-2.0
// The trace's sink: one console line a call, under a coloured badge with the producer's name and the milliseconds
// since the page started. Only strings, numbers, booleans and null are printed as they are; anything else prints as
// [object], so no document's content reaches the console by accident.

const SINK_COLOURS = { page: "#2a66d0", files: "#7d5c9e", read: "#1a7a4a", index: "#b3541e", search: "#0d6e8a", graph: "#8a4b1f", pool: "#55554f" };
const sinkStart = typeof performance !== "undefined" ? performance.now() : 0;

/**
 * Writes one trace line.
 * @param {"info"|"warn"|"error"} level
 * @param {string} name
 * @param {unknown[]} args
 */
export function consoleSink(level, name, args) {
  const ms = Math.round((typeof performance !== "undefined" ? performance.now() : 0) - sinkStart);
  const parts = args.map((a) => (a === null || ["string", "number", "boolean"].includes(typeof a) ? a : "[object]"));
  const badge = "background:" + (SINK_COLOURS[name] || "#55554f") + ";color:#fff;font-weight:700;border-radius:3px;padding:0 4px";
  const fn = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  fn("%c " + name + " %c +" + ms + "ms", badge, "color:inherit", ...parts);
}
