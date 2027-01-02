// @vitest-environment node
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";

import journeys from "./playwright.journeys.config";
import { isApiCurrent, STALE_API, STAMP } from "./scripts/check-api.mjs";

const SCRIPT = join(process.cwd(), "scripts/check-api.mts");
const FILES = [
  "global.json",
  "backend/Directory.Build.props",
  "backend/data/recalls/sample.csv",
  "backend/data/rag-seed/questions.json",
  "backend/data/rag-seed/statutes/a.md",
  "backend/src/Kerbscope.Api/Program.cs",
  "backend/src/Kerbscope.Api/appsettings.json",
  "backend/src/Kerbscope.Core/Models/Car.cs",
  "backend/src/Kerbscope.Core/Kerbscope.Core.csproj",
];
let root = "";
const put = (file: string, text: string) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};
/** As the target in Kerbscope.Api.csproj writes it: each file from the API's own folder. */
const build = () =>
  put(
    STAMP,
    FILES.map((file) => {
      const hash = createHash("sha256").update(file).digest("hex").toUpperCase();
      const from = file.startsWith("backend/")
        ? file.replace("backend/src/", "../").replace("backend/", "../../")
        : `../../../${file}`;
      return `${hash} ${from.replaceAll("/", "\\")}`;
    }).join("\r\n") + "\r\n",
  );

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "kerbscope-api-"));
  for (const file of FILES) put(file, file);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it("refuses when there is no build, or a build with no stamp", () => {
  expect(isApiCurrent(root)).toBe(false);
});

it("accepts a build of the same code", () => {
  build();
  expect(isApiCurrent(root)).toBe(true);
});

it.each(FILES)("refuses after a change to %s", (file) => {
  build();
  put(file, "changed");
  expect(isApiCurrent(root)).toBe(false);
});

it.each([
  ["a new file", () => put("backend/src/Kerbscope.Core/New.cs", "")],
  ["a new data file", () => put("backend/data/similar-cars/2026.csv", "")],
  ["a removed file", () => rmSync(join(root, "backend/src/Kerbscope.Core/Models/Car.cs"))],
])("refuses after %s", (_, change) => {
  build();
  change();
  expect(isApiCurrent(root)).toBe(false);
});

it.each([
  "backend/src/Kerbscope.Core/bin/Release/net11.0/a.json",
  "backend/src/Kerbscope.Core/obj/project.assets.json",
  "backend/src/Kerbscope.Core/.nuget/a.json",
  "backend/src/Kerbscope.AppHost/AppHost.cs",
  "backend/src/Kerbscope.Api/Kerbscope.Api.http",
  "backend/tests/Kerbscope.UnitTests/ATest.cs",
])("takes no notice of %s", (file) => {
  build();
  put(file, "new");
  expect(isApiCurrent(root)).toBe(true);
});

it("stops with one clear line, and passes a current build", () => {
  // Run as the journeys do, from the frontend's folder.
  put("frontend/x", "");
  const check = () =>
    spawnSync(process.execPath, [SCRIPT], { cwd: join(root, "frontend"), encoding: "utf8" });
  const stale = check();
  expect([stale.status, stale.stderr]).toEqual([1, `${STALE_API}\n`]);
  build();
  expect(check().status).toBe(0);
});

it("is checked by the journeys before they start the API", () => {
  const [api] = [journeys.webServer ?? []].flat();
  expect(api!.command).toMatch(/^node scripts\/check-api\.mts && env -i .*Kerbscope\.Api\.dll$/);
});
