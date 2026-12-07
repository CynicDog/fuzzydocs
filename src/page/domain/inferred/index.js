// SPDX-License-Identifier: Apache-2.0
// Inferred mentions: the forms a term may be written in that its dictionary does not list, and whether a place is the
// term, apart from the exact names. Other modules import from here only.

export { CONTEXT_MIN, FORM_KINDS, INFERRED_SHOW, INFERRED_WEIGHTS, inferredConfidence, inferredFeatures, placeContext } from "./decide.js";
export { abbreviationForm, inflects, initialsOf, koreanTypo, nameWords, shortening, typoEdits } from "./forms.js";
