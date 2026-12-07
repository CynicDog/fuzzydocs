// SPDX-License-Identifier: Apache-2.0
// The repository kept in PostgreSQL: its migrations, its views, and the dictionaries and registry files as rows.
// Other modules import from here only.

export { postgresRepository } from "./postgres.js";
export { MIGRATIONS } from "./schema.js";
export { ident, viewSchemaName, viewStatements } from "./views.js";
