// SPDX-License-Identifier: Apache-2.0
// The semantic layer: the bridge between the business dictionary and the IT meta, and the schema measured against
// the meta. Other modules import from here only.

export { assignStandards, bridgeIssues, cutWords, proposeBridge, roleOf } from "./bridge.js";
export { conformance } from "./conformance.js";
export { semanticModel } from "./model.js";
