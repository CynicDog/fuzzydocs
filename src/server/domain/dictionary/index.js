// SPDX-License-Identifier: Apache-2.0
// A dictionary as the repository's typed rows: the mapping, and its shape's strict edits. Other modules import from
// here only.

export { dictionaryFromRows, dictionaryRows, isIsoDate, TYPES, VALUE_TABLES } from "./rows.js";
export { castValue, reshapeStrict } from "./shape.js";
