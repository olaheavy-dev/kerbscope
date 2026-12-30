// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { PlaywrightTestConfig } from "@playwright/test";

import { STALE, isBuildCurrent, sourceHash, writeStamp } from "./scripts/build.mjs";

const SCRIPT = join(process.cwd(), "scripts/build.mts");
const FILES = [
  "src/app/page.tsx",
  "src/styles/tokens.css",
  "public/robots.txt",
  "next.config.ts",
  "package.json",
  "pnpm-lock.yaml",
  "tsconfig.json",
];
let root = "";
const put = (file: string, text: string) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};
const build = () => {
  mkdirSync(join(root, ".next"), { recursive: true });
  writeStamp(root, sourceHash(root));
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "kerbscope-build-"));
  for (const file of FILES) put(file, file);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it("refuses when nothing was built, or the build has no stamp", () => {
  expect(isBuildCurrent(root)).toBe(false);
  mkdirSync(join(root, ".next"));
  expect(isBuildCurrent(root)).toBe(false);
});

// A copy, a restored cache or a change of branch can give files any time, so the times do not count.
it.each([new Date("2001-01-01"), new Date("2101-01-01")])(
  "accepts a build of the same code when the files are dated %s",
  (date) => {
    build();
    for (const file of FILES) utimesSync(join(root, file), date, date);
    expect(isBuildCurrent(root)).toBe(true);
  },
);

it.each(FILES)("refuses after a change to %s", (file) => {
  build();
  put(file, "changed");
  expect(isBuildCurrent(root)).toBe(false);
});

it.each([
  ["a new file", () => put("src/app/new.tsx", "")],
  ["a new dot file that is served", () => put("public/.well-known/security.txt", "")],
  ["a removed file", () => rmSync(join(root, "src/app/page.tsx"))],
  ["a moved file", () => renameSync(join(root, "public/robots.txt"), join(root, "public/a.txt"))],
])("refuses after %s", (_, change) => {
  build();
  change();
  expect(isBuildCurrent(root)).toBe(false);
});

// Finder leaves .DS_Store files, and a unit test is no part of the pages.
it.each(["public/.DS_Store", "src/app/page.test.tsx", "src/lib/a.test.ts", "e2e/pages.spec.ts"])(
  "takes no notice of %s",
  (file) => {
    build();
    put(file, "new");
    expect(isBuildCurrent(root)).toBe(true);
  },
);

it("stops with one clear line, and passes a current build", () => {
  const check = () =>
    spawnSync(process.execPath, [SCRIPT, "--check"], { cwd: root, encoding: "utf8" });
  const stale = check();
  expect(stale.status).toBe(1);
  expect(stale.stderr).toBe(STALE + "\n");
  build();
  expect(execFileSync(process.execPath, [SCRIPT, "--check"], { cwd: root }).toString()).toBe("");
});

it("is checked by every Playwright config before it serves the build", async () => {
  const configs = readdirSync(process.cwd()).filter((name) =>
    /^playwright.*\.config\.ts$/.test(name),
  );
  let served = 0;
  for (const name of configs) {
    const config = (await import(/* @vite-ignore */ join(process.cwd(), name))) as {
      default: PlaywrightTestConfig;
    };
    for (const server of [config.default.webServer ?? []].flat()) {
      if (!server.command.includes(".next/")) continue;
      served++;
      expect(server.command, name).toMatch(/^node scripts\/build\.mts --check && /);
    }
  }
  // The main config, Safari's, which takes it over, and the journeys.
  expect(served).toBe(3);
});
