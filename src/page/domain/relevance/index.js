// SPDX-License-Identifier: Apache-2.0
// How much a term says about a document (TF-IDF), and which documents are related (cosine similarity, and their own
// links). Other modules import from here only.

export { buildIndex, keywordsOf } from "./index-build.js";
export { linkEdges, NEAR_SAME, sharedTerms, similarEdges } from "./similar.js";
