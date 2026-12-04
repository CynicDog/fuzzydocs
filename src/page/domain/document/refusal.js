// SPDX-License-Identifier: Apache-2.0
// A file that cannot be read is refused by name: why (one of `Unreadable`), and a detail for the trace.

import { Unreadable } from "../vocabulary/index.js";

/** A file, or a part of one, that cannot be read, and why. */
export class ReadRefusal extends Error {
  /**
   * @param {string} why one of `Unreadable`
   * @param {string} [detail]
   */
  constructor(why, detail = "") {
    super(why + (detail ? ": " + detail : ""));
    this.name = "ReadRefusal";
    this.why = Object.values(Unreadable).includes(why) ? why : Unreadable.DAMAGED;
    this.detail = detail;
  }
}
