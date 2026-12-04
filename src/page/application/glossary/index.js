// SPDX-License-Identifier: Apache-2.0
// How the dictionary's terms are used in the documents read. Other modules import from here only.

export { ossieModel, toYaml } from "./ossie.js";
export { columnIndex, columnsOf, nearColumnsOf, nearestTerm, unknownColumns, usageOf } from "./usage.js";
