// SPDX-License-Identifier: Apache-2.0
// SCRAM-SHA-256 (RFC 5802, RFC 7677), the client's side, as PostgreSQL asks for it: the client-first message, then
// the client-final message from the server's first one, and the server signature the server's final message must
// carry. Without channel binding (gs2 header "n,,"). The password is taken as it is (no SASLprep: an ASCII password
// is its own SASLprep; others work when both sides keep them as typed). And md5, PostgreSQL's older password hash.

import { createHash, createHmac, pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";

const hmac = (key, data) => createHmac("sha256", key).update(data).digest();
const sha256 = (data) => createHash("sha256").update(data).digest();
const xor = (a, b) => Buffer.from(a.map((x, i) => x ^ b[i]));
/* a SCRAM message's attributes: r=…, s=…, i=… */
const attrs = (msg) => Object.fromEntries(msg.split(",").map((p) => [p[0], p.slice(2)]));

/**
 * The client's first message, and what the next step needs.
 * @param {string} [user] the name in the message (PostgreSQL takes the startup message's; RFC 7677's example says "user")
 * @param {string} [nonce] the client's nonce (random by default)
 */
export function scramStart(user = "", nonce = randomBytes(18).toString("base64")) {
  const bare = `n=${user.replace(/=/g, "=3D").replace(/,/g, "=2C")},r=${nonce}`;
  return { message: "n,," + bare, bare, nonce };
}

/**
 * The client's final message from the server's first, and the server signature to expect.
 * @param {{ bare: string, nonce: string }} start
 * @param {string} serverFirst
 * @param {string} password
 */
export function scramFinish(start, serverFirst, password) {
  const a = attrs(serverFirst);
  if (!a.r || !a.r.startsWith(start.nonce)) throw new Error("SCRAM: the server's nonce does not extend the client's");
  const iterations = Number(a.i);
  if (!a.s || !(iterations > 0)) throw new Error("SCRAM: the server's first message lacks its salt or iterations");
  const salted = pbkdf2Sync(Buffer.from(password, "utf8"), Buffer.from(a.s, "base64"), iterations, 32, "sha256");
  const clientKey = hmac(salted, "Client Key"), storedKey = sha256(clientKey);
  const withoutProof = `c=biws,r=${a.r}`;
  const auth = `${start.bare},${serverFirst},${withoutProof}`;
  const proof = xor(clientKey, hmac(storedKey, auth)).toString("base64");
  const serverSignature = hmac(hmac(salted, "Server Key"), auth).toString("base64");
  return { message: `${withoutProof},p=${proof}`, serverSignature };
}

/** Whether the server's final message carries the signature expected (`v=…`), compared in constant time. */
export function scramVerify(serverFinal, serverSignature) {
  const v = attrs(serverFinal).v || "";
  const a = Buffer.from(v), b = Buffer.from(serverSignature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** PostgreSQL's md5 password: "md5" + md5(md5(password + user) + salt), hex. */
export function md5Password(user, password, salt) {
  const inner = createHash("md5").update(password + user).digest("hex");
  return "md5" + createHash("md5").update(Buffer.concat([Buffer.from(inner), salt])).digest("hex");
}
