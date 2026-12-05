// SPDX-License-Identifier: Apache-2.0
// Text read from an image by its shapes. Other modules import from here only.

export { correctText, nearestKnown, ocrDistance, ocrReach } from "./correct.js";
export { COARSE, describe, FINE, inkAtoms, inkLines, inkOf, nearest, otsu, readImage } from "./ocr.js";
