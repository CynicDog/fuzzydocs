// SPDX-License-Identifier: Apache-2.0
// The repository's wiki, written from docs/: the Markdown in docs/ is the source, reviewed with the code and held by
// the docs check (check.mjs); the wiki is a copy for reading, published by .github/workflows/wiki.yml.
// - Each docs/NN-name.md is the page Name (its number dropped, its first letter and known acronyms in capitals:
//   09-ask-and-ai.md is Ask-and-AI), in the files' order.
// - A link to another doc becomes a link to its page, its anchor kept (GitHub gives a wiki's headings the same ids as
//   the repository's); a link to any other file of the repository becomes its address on github.com, at the branch.
// - Home.md is the README's Documentation section; _Sidebar.md lists the pages in order; _Footer.md says where to
//   edit.
// - Every link written is checked: a page and an anchor that exist, or an address. A link that cannot be is an error.
//
//   node tools/docs/wiki.mjs --out <dir> [--repo owner/name] [--branch main]
// Writes the pages into <dir>, and removes the Markdown pages there that docs/ no longer has (nothing else).

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { anchorsOf, isExternal, linksOf, rewriteLinks, splitTarget } from "./markdown.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ACRONYMS = new Set(["ai", "lsa", "sql", "ocr", "pdf", "it", "id"]);
export const FOOTER = "Generated from docs/ in the repository; edit there.";

/** A doc's wiki page name: docs/09-ask-and-ai.md is Ask-and-AI. */
export function pageName(file) {
  const words = posix.basename(file, ".md").replace(/^\d+-/, "").split("-");
  return words.map((w, i) => (ACRONYMS.has(w) ? w.toUpperCase() : i === 0 ? w[0].toUpperCase() + w.slice(1) : w)).join("-");
}

const titleOf = (md, fallback) => (md.match(/^#\s+(.+?)\s*$/m) || [null, fallback])[1];

/**
 * The wiki's pages, by name, from the repository at `root`.
 * @param {{ root?: string, repo: string, branch?: string }} o
 * @returns {Map<string, string>}
 */
export function wikiPages(o) {
  const root = o.root || ROOT, branch = o.branch || "main", web = `https://github.com/${o.repo}`;
  const stem = (f) => f.slice(0, -3);
  const docs = readdirSync(join(root, "docs")).filter((f) => f.endsWith(".md")).sort((a, b) => (stem(a) < stem(b) ? -1 : 1)).map((f) => `docs/${f}`);
  const byFile = new Map(), names = new Set();
  for (const f of docs) {
    const name = pageName(f);
    if (names.has(name) || name === "Home") throw new Error(`${f}: the page ${name} is another doc's too`);
    names.add(name);
    byFile.set(f, name);
  }
  const source = new Map(docs.map((f) => [f, readFileSync(join(root, f), "utf8")]));

  /* a link as the wiki has it, from a file at `from` (repository-relative) */
  const linkFrom = (from) => (url) => {
    if (isExternal(url) || url.startsWith("#")) return url;
    const { path, anchor } = splitTarget(url);
    const target = posix.normalize(posix.join(posix.dirname(from), decodeURI(path))).replace(/\/$/, "");
    if (target.startsWith("../")) throw new Error(`${from}: ${url} leaves the repository`);
    const hash = anchor ? `#${anchor}` : "";
    if (byFile.has(target)) return byFile.get(target) + hash;
    const abs = join(root, target);
    if (!existsSync(abs)) throw new Error(`${from}: ${url} names nothing`);
    return `${web}/${statSync(abs).isDirectory() ? "tree" : "blob"}/${branch}/${encodeURI(target)}${hash}`;
  };

  const pages = new Map();
  for (const [f, md] of source) pages.set(byFile.get(f), rewriteLinks(md, linkFrom(f)));

  /* Home: the README's Documentation section, every doc in it (one it lacks is put at its end) */
  const readme = readFileSync(join(root, "README.md"), "utf8");
  const section = (readme.match(/^## Documentation\n([\s\S]*?)(?=^## |(?![\s\S]))/m) || [null, ""])[1];
  const list = section.split("\n").filter((l, i, all) => /^\d+\.\s/.test(l) || (/^\s+\S/.test(l) && all.slice(0, i).some((x) => /^\d+\.\s/.test(x)))).join("\n");
  let home = rewriteLinks(list, linkFrom("README.md"));
  const listed = new Set(linksOf(home).map((l) => splitTarget(l.url).path));
  let n = (home.match(/^\d+\./gm) || []).length;
  for (const [f, name] of byFile) if (!listed.has(name) && !f.endsWith("-report.md")) home += `\n${++n}. [${titleOf(source.get(f), name)}](${name})`;
  pages.set("Home", `# fuzzydocs\n\nHow [fuzzydocs](${web}) works, with the numbers the code sets, in this order:\n\n${home.trim()}\n`);

  /* the sidebar: the pages in order, a generated report under the page before it */
  const items = [`**[Home](Home)**`, ""];
  let i = 0;
  for (const [f, name] of byFile) {
    const title = titleOf(source.get(f), name);
    items.push(f.endsWith("-report.md") ? `   - [${title}](${name})` : `${++i}. [${title}](${name})`);
  }
  pages.set("_Sidebar", items.join("\n") + "\n");
  pages.set("_Footer", `${FOOTER.replace("docs/", `[docs/](${web}/tree/${branch}/docs)`)}\n`);

  check(pages, new Map([...byFile].map(([f, name]) => [name, anchorsOf(source.get(f))])), web);
  return pages;
}

/** Every link of every page is a page and an anchor of the wiki, or an address: else an error naming each. */
function check(pages, anchors, web) {
  const wrong = [];
  for (const [name, md] of pages) {
    for (const { line, url } of linksOf(md)) {
      if (url.startsWith(`${web}/`) || isExternal(url)) continue;
      const { path, anchor } = splitTarget(url);
      const page = path || name, known = page === "Home" || page.startsWith("_") || anchors.has(page);
      if (!known) wrong.push(`${name}:${line}: no page ${page} (${url})`);
      else if (anchor && anchors.has(page) && !anchors.get(page).has(decodeURIComponent(anchor))) wrong.push(`${name}:${line}: no heading ${anchor} in ${page}`);
    }
  }
  if (wrong.length) throw new Error(`links the wiki cannot follow:\n${wrong.join("\n")}`);
}

/** The repository's owner/name, from its origin remote. */
function repoOfGit() {
  const url = execFileSync("git", ["-C", ROOT, "remote", "get-url", "origin"], { encoding: "utf8" }).trim();
  const m = url.match(/github\.com[:/](.+?)(?:\.git)?$/);
  if (!m) throw new Error(`no GitHub repository in the origin remote: ${url}`);
  return m[1];
}

function main(argv) {
  const arg = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined);
  const out = arg("--out");
  if (!out) throw new Error("usage: node tools/docs/wiki.mjs --out <dir> [--repo owner/name] [--branch main]");
  const repo = arg("--repo") || process.env.GITHUB_REPOSITORY || repoOfGit();
  const pages = wikiPages({ repo, branch: arg("--branch") || "main" });
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(out)) if (f.endsWith(".md") && !pages.has(f.slice(0, -3))) rmSync(join(out, f));
  for (const [name, md] of pages) writeFileSync(join(out, `${name}.md`), md);
  console.log(`wiki: ${pages.size} pages written to ${relative(process.cwd(), resolve(out)) || "."}, for ${repo}.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(String(e.message || e));
    process.exit(1);
  }
}
