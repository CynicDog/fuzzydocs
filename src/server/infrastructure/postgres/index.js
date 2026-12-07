// SPDX-License-Identifier: Apache-2.0
// A small PostgreSQL client of the server's own (no package): the protocol, SCRAM, a connection, a pool, and the
// settings read from the environment. Other modules import from here only.

export { databaseConfig, safeConfig } from "./config.js";
export { connect, serverError } from "./connection.js";
export { createPool } from "./pool.js";
export { bindMessage, decodeMessage, messageReader, parseMessage, queryMessage, startupMessage } from "./protocol.js";
export { md5Password, scramFinish, scramStart, scramVerify } from "./scram.js";
export { paramText, parseValue } from "./types.js";
