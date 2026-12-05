// SPDX-License-Identifier: Apache-2.0
// What the page says about its own work, to the DevTools console, when the person turns it on in Settings. A call site
// writes `t.on && t.info(...)`, so a switched-off producer builds no string. Warnings and errors always print. The
// sink (infrastructure/trace) is installed by bootstrap; before that, warnings and errors wait, up to 50.

/** The producers, each switched on and off by name. */
export const TRACE_PRODUCERS = Object.freeze(["page", "files", "read", "index", "search", "meaning", "graph", "pool"]);

const traceState = { mask: new Set(), sink: null, waiting: [], tracers: new Map() };

/**
 * The tracer of one producer.
 * @param {string} name
 * @returns {{ readonly on: boolean, info: (...a: unknown[]) => void, warn: (...a: unknown[]) => void, error: (...a: unknown[]) => void }}
 */
export function traceFor(name) {
  let t = traceState.tracers.get(name);
  if (t) return t;
  const say = (level, args) => {
    if (traceState.sink) traceState.sink(level, name, args);
    else if (level !== "info" && traceState.waiting.length < 50) traceState.waiting.push([level, name, args]);
  };
  t = {
    get on() { return traceState.mask.has(name); },
    info: (...a) => { if (traceState.mask.has(name)) say("info", a); },
    warn: (...a) => say("warn", a),
    error: (...a) => say("error", a),
  };
  traceState.tracers.set(name, t);
  return t;
}

/**
 * Which producers print: "on" or "*" for all, "off" or "" for none, else names joined by commas. An unknown name is
 * refused with the names there are.
 * @param {string} mask
 */
export function traceSet(mask) {
  const m = String(mask || "").trim().toLowerCase();
  const names = m === "on" || m === "*" ? TRACE_PRODUCERS : m === "off" || !m ? [] : m.split(",").map((s) => s.trim()).filter(Boolean);
  const unknown = names.filter((n) => !TRACE_PRODUCERS.includes(n));
  if (unknown.length) throw new Error("no trace producer " + unknown.join(", ") + "; there are " + TRACE_PRODUCERS.join(", "));
  traceState.mask = new Set(names);
}

/** Installs where trace lines go, and hands it what waited. */
export function traceInstall(sink) {
  traceState.sink = sink;
  for (const [level, name, args] of traceState.waiting.splice(0)) sink(level, name, args);
}
