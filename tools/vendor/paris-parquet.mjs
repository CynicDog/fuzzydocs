#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Vendors a tagged release of metchurial/paris-parquet (Apache-2.0): its SQL engine and the PostgreSQL front-end it
// carries under vendor/metchurial. Only what runs is copied (LICENSE, README.md, package.json, src/, vendor/), never
// edited; vendor/paris-parquet.version names the repository, tag and commit, and vendor/paris-parquet.sha256 each
// file's SHA-256, which tests/architecture/vendor.test.js holds the tree to.
//
//   node tools/vendor/paris-parquet.mjs v0.4.0
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = "metchurial/paris-parquet";
const KEEP = ["LICENSE", "README.md", "package.json", "src", "vendor"];
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = path.join(root, "vendor", "paris-parquet");
const tag = process.argv[2];
if (!/^v\d+\.\d+\.\d+$/.test(tag || "")) {
  console.error("name a release tag: node tools/vendor/paris-parquet.mjs v0.4.0");
  process.exit(2);
}

const refs = execFileSync("git", ["ls-remote", `https://github.com/${REPO}.git`, `refs/tags/${tag}^{}`, `refs/tags/${tag}`], { encoding: "utf8" });
const commit = (refs.split("\n").find((l) => l.endsWith("^{}")) || refs.split("\n")[0]).split("\t")[0];
if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error("no tag " + tag + " in " + REPO);

const tmp = mkdtempSync(path.join(tmpdir(), "paris-parquet-"));
try {
  const res = await fetch(`https://codeload.github.com/${REPO}/tar.gz/${commit}`);
  if (!res.ok) throw new Error("download failed: " + res.status);
  writeFileSync(path.join(tmp, "src.tgz"), Buffer.from(await res.arrayBuffer()));
  mkdirSync(path.join(tmp, "x"));
  execFileSync("tar", ["-xzf", path.join(tmp, "src.tgz"), "-C", path.join(tmp, "x")]);
  const top = path.join(tmp, "x", readdirSync(path.join(tmp, "x"))[0]);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const name of KEEP) cpSync(path.join(top, name), path.join(out, name), { recursive: true });
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

/** Every file under a folder, with "/" between parts, in sorted order. */
export function filesUnder(dir, base = dir) {
  const list = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) list.push(...filesUnder(full, base));
    else list.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return list;
}
const sums = filesUnder(out).map((f) => createHash("sha256").update(readFileSync(path.join(out, f))).digest("hex") + "  " + f);
writeFileSync(path.join(root, "vendor", "paris-parquet.sha256"), sums.join("\n") + "\n");
writeFileSync(path.join(root, "vendor", "paris-parquet.version"), `repository: ${REPO}\ntag: ${tag}\ncommit: ${commit}\nfiles: ${sums.length}\ncopied: ${KEEP.join(", ")}\n`);
console.log(`vendored ${REPO} ${tag} (${commit.slice(0, 12)}): ${sums.length} files`);
