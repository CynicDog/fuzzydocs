// SPDX-License-Identifier: Apache-2.0
// A zip writer for the fixtures and the tests: each entry deflated (or stored), a fixed date, so the same entries make
// the same bytes. `zip64: true` writes the zip64 records as well, as an archive past 65,535 entries must; `encrypt`
// names entries to mark as encrypted (their bytes are left as they are), to test that they are refused.
import { crc32, deflateRawSync } from "node:zlib";

/**
 * @param {[string, string | Uint8Array][]} files
 * @param {{ store?: boolean, zip64?: boolean, encrypt?: string[] }} [o]
 * @returns {Buffer}
 */
export function zipFiles(files, o = {}) {
  const locals = [], central = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = typeof content === "string" ? Buffer.from(content, "utf8") : Buffer.from(content);
    const packed = o.store ? data : deflateRawSync(data);
    const method = o.store ? 0 : 8;
    const nameBytes = Buffer.from(name, "utf8");
    const flags = 0x0800 | ((o.encrypt || []).includes(name) ? 1 : 0);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(flags, 6); local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10); local.writeUInt16LE(0x5821, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBytes.length, 26); local.writeUInt16LE(0, 28);
    locals.push(local, nameBytes, packed);
    let extra = Buffer.alloc(0);
    if (o.zip64) {
      extra = Buffer.alloc(28);
      extra.writeUInt16LE(1, 0); extra.writeUInt16LE(24, 2);
      extra.writeBigUInt64LE(BigInt(data.length), 4); extra.writeBigUInt64LE(BigInt(packed.length), 12); extra.writeBigUInt64LE(BigInt(offset), 20);
    }
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(45, 4); c.writeUInt16LE(45, 6); c.writeUInt16LE(flags, 8); c.writeUInt16LE(method, 10);
    c.writeUInt16LE(0, 12); c.writeUInt16LE(0x5821, 14); c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(o.zip64 ? 0xffffffff : packed.length, 20); c.writeUInt32LE(o.zip64 ? 0xffffffff : data.length, 24);
    c.writeUInt16LE(nameBytes.length, 28); c.writeUInt16LE(extra.length, 30); c.writeUInt16LE(0, 32);
    c.writeUInt32LE(o.zip64 ? 0xffffffff : offset, 42);
    central.push(c, nameBytes, extra);
    offset += 30 + nameBytes.length + packed.length;
  }
  const cd = Buffer.concat(central), tail = [];
  if (o.zip64) {
    const z = Buffer.alloc(56);
    z.writeUInt32LE(0x06064b50, 0); z.writeBigUInt64LE(44n, 4); z.writeUInt16LE(45, 12); z.writeUInt16LE(45, 14);
    z.writeBigUInt64LE(BigInt(files.length), 24); z.writeBigUInt64LE(BigInt(files.length), 32);
    z.writeBigUInt64LE(BigInt(cd.length), 40); z.writeBigUInt64LE(BigInt(offset), 48);
    const loc = Buffer.alloc(20);
    loc.writeUInt32LE(0x07064b50, 0); loc.writeBigUInt64LE(BigInt(offset + cd.length), 8); loc.writeUInt32LE(1, 16);
    tail.push(z, loc);
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(o.zip64 ? 0xffff : files.length, 8); end.writeUInt16LE(o.zip64 ? 0xffff : files.length, 10);
  end.writeUInt32LE(o.zip64 ? 0xffffffff : cd.length, 12); end.writeUInt32LE(o.zip64 ? 0xffffffff : offset, 16);
  return Buffer.concat([...locals, cd, ...tail, end]);
}
