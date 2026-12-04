// SPDX-License-Identifier: Apache-2.0
// The workers that read files, and what each does with one. Other modules import from here only.

export { startPool } from "./pool.js";
export { FILE_MAX, readOne, tooLarge } from "./read-one.js";
