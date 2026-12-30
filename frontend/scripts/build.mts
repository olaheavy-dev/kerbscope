// `pnpm build` runs `next build` and records what it built. `playwright test` serves the last build and does
// not make a new one, so each config runs `--check` first and stops when the code is not the code that was
// built (#431). It compares contents and not file times, which a copy or a restored cache can change.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, sep } from "node:path";

export const STALE = "Build first: the code is newer than the build. Run pnpm build.";

/**
 * The files that shape the pages. A path that is not there counts for nothing. Settings files and the variables
 * of a build shape them too and are not in the fingerprint: after a change to one, build again yourself.
 */
const SOURCES = [
  "src",
  "public",
  "next.config.ts",
  "package.json",
  "pnpm-lock.yaml",
  "tsconfig.json",
];
// Unit tests, and every dot file, such as Finder's .DS_Store or a settings file. A site does serve .well-known.
const NOT_BUILT = /(^|\/)\.(?!well-known\/)|\.test\.tsx?$/;

function filesIn(root: string, source: string): string[] {
  const path = join(root, source);
  if (!existsSync(path)) return [];
  if (source !== "src" && source !== "public") return [source];
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(root.length + 1))
    .map((file) => file.split(sep).join("/"))
    .filter((file) => !NOT_BUILT.test(file));
}

export function sourceHash(root: string): string {
  const hash = createHash("sha256");
  for (const file of SOURCES.flatMap((source) => filesIn(root, source)).sort()) {
    const content = readFileSync(join(root, file));
    hash.update(`${file}\0${content.length}\0`).update(content);
  }
  return hash.digest("hex");
}

const stampOf = (root: string) => join(root, ".next", "source-hash");

export const writeStamp = (root: string, hash: string) => writeFileSync(stampOf(root), hash);

export const isBuildCurrent = (root: string) =>
  existsSync(stampOf(root)) && readFileSync(stampOf(root), "utf8") === sourceHash(root);

function main([first, ...rest]: string[]): number {
  const root = process.cwd();
  if (first === "--check") {
    if (isBuildCurrent(root)) return 0;
    console.error(STALE);
    return 1;
  }
  // Taken before the build, so a change during the build counts as newer. The build empties .next.
  const hash = sourceHash(root);
  const next = createRequire(join(root, "package.json")).resolve("next/dist/bin/next");
  const args = [next, "build", ...(first === undefined ? [] : [first, ...rest])];
  const { status } = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (status === 0) writeStamp(root, hash);
  return status ?? 1;
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
