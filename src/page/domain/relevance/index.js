// SPDX-License-Identifier: Apache-2.0
// How much a term says about a document (TF-IDF), and which documents are related (cosine similarity, and their own
// links), and the latent space of their words (LSA). Other modules import from here only.

export { placeOnAxes, principalAxes } from "./axes.js";
export { buildIndex, keywordsOf } from "./index-build.js";
export { buildLsa, fuseRanks, lsaDoc, lsaExplain, lsaNearest, lsaNearestByPassage, lsaNearTerms, lsaQuery, lsaTopics, project2d, projectAxes } from "./lsa.js";
export { linkEdges, NEAR_SAME, sharedTerms, similarEdges } from "./similar.js";
