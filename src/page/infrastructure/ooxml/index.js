// SPDX-License-Identifier: Apache-2.0
// Office Open XML packages: Word, Excel and PowerPoint files as blocks. Other modules import from here only.

export { ELEMENTS_MAX, xmlElementRows } from "./elements.js";
export { CELL_MAX, readExcel, serialDate } from "./excel.js";
export { openPackage, relsOf, resolvePart } from "./package.js";
export { readPowerPoint, slideShapes } from "./powerpoint.js";
export { readWord, wordBlocks } from "./word.js";
