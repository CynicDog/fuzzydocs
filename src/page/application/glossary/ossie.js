// SPDX-License-Identifier: Apache-2.0
// YAML for an Apache Ossie semantic model (formerly Open Semantic Interchange, OSI; core-spec 0.1.1), the vendor-neutral
// file a semantic layer, a BI tool or an AI agent reads. The model itself is made from the IT meta (application/
// semantic's semanticModel).

/** A value as YAML: maps and lists in block style, strings quoted when they need to be. */
export function toYaml(v, indent = 0) {
  const pad = " ".repeat(indent);
  const scalar = (x) => {
    if (x === null || x === undefined) return "null";
    if (typeof x === "number" || typeof x === "boolean") return String(x);
    const s = String(x);
    return /^[\p{L}\p{N}_][\p{L}\p{N}_ .\-/]*$/u.test(s) && !/^(true|false|null|yes|no|on|off|~)$/i.test(s) && !/^[\d.-]+$/.test(s) && !/\s$/.test(s) ? s : JSON.stringify(s);
  };
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    return v.map((x) => {
      if (x && typeof x === "object" && !Array.isArray(x)) {
        const body = toYaml(x, indent + 2);
        return pad + "- " + body.slice(indent + 2);
      }
      return pad + "- " + (Array.isArray(x) ? "\n" + toYaml(x, indent + 2) : scalar(x));
    }).join("\n");
  }
  if (v && typeof v === "object") {
    return Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => {
      if (x && typeof x === "object" && (!Array.isArray(x) || x.length)) return `${pad}${k}:\n${toYaml(x, indent + 2)}`;
      return `${pad}${k}: ${Array.isArray(x) ? "[]" : scalar(x)}`;
    }).join("\n");
  }
  return pad + scalar(v);
}
