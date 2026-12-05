// SPDX-License-Identifier: Apache-2.0
// Who may see what: values the dictionary marks sensitive, masked where shown. Other modules import from here only.

export { masker, maskValue } from "./mask.js";
export { granted, keyOfName, matchColumn, readPermissions, readSensitive, registryRows, sensitiveIndex } from "./registry.js";
export { maskByRule } from "./rules.js";
