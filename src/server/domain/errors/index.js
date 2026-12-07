// SPDX-License-Identifier: Apache-2.0
// The errors the repository's callers are told of, each with the HTTP status the API answers with:
// - ShapeError (422): what was sent cannot be kept as it is (a field's type unknown, a list where one value belongs);
// - ConflictError (409): the dictionary changed since it was read (`revision`, the current one), or a new shape would
//   lose values (`rejected`, each of them);
// - NotFoundError (404).

export class ShapeError extends Error {
  constructor(message) { super(message); this.status = 422; }
}
export class ConflictError extends Error {
  constructor(message, extra = {}) { super(message); this.status = 409; Object.assign(this, extra); }
}
export class NotFoundError extends Error {
  constructor(message) { super(message); this.status = 404; }
}
