// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import config from "./playwright.config";

// A share of a picture can hide a whole button, so the picture tests allow a small, fixed number of pixels (#447).

it("allows at most 100 pixels to differ, in every kind of picture test", () => {
  for (const kind of [config.expect?.toHaveScreenshot, config.expect?.toMatchSnapshot]) {
    expect(kind?.maxDiffPixels).toBe(100);
    expect(kind?.maxDiffPixelRatio).toBeUndefined();
  }
});

it("has no test that allows more", () => {
  const folder = join(process.cwd(), "e2e");
  const loose = readdirSync(folder)
    .filter((name) => name.endsWith(".ts"))
    .filter((name) => {
      const code = readFileSync(join(folder, name), "utf8");
      const counts = [...code.matchAll(/maxDiffPixels:\s*([\d_]+)/g)];
      return code.includes("maxDiffPixelRatio") || counts.some(([, count]) => Number(count) > 100);
    });
  expect(loose).toEqual([]);
});

it("remakes every picture that differs at all", () => {
  const make = readFileSync(join(process.cwd(), "../mk/nextjs.mk"), "utf8");
  expect(make).toContain("e2e:docker --update-snapshots=all\n");
});
