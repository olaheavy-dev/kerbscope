// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { crc32, deflateSync } from "node:zlib";

import config from "./playwright.config";

// A share of a picture can hide a whole button, and a loose colour threshold an old colour (#447).

type Compare = (actual: Buffer, expected: Buffer, options: object) => object | null;

// The comparison that toHaveScreenshot and toMatchSnapshot use.
const fromTest = createRequire(createRequire(import.meta.url).resolve("@playwright/test"));
const fromPlaywright = createRequire(fromTest.resolve("playwright/package.json"));
const compare: Compare = fromPlaywright("playwright-core/lib/coreBundle").utils.getComparator(
  "image/png",
);

/** A PNG of 40 by 40 pixels in one colour, with the first `changed` pixels in another. */
function png(colour: string, changed = 0, other = colour) {
  const chunk = (kind: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(kind), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.from([0, 0, 0, 40, 0, 0, 0, 40, 8, 2, 0, 0, 0]);
  const rows = Array.from({ length: 40 }, (_, y) => [
    0,
    ...Array.from({ length: 40 }, (_, x) => [
      ...Buffer.from(y * 40 + x < changed ? other : colour, "hex"),
    ]).flat(),
  ]).flat();
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.from(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const kinds = ["toHaveScreenshot", "toMatchSnapshot"] as const;

describe.each(kinds)("%s", (kind) => {
  const options = config.expect![kind]!;

  it("allows at most 10 pixels to differ, at a set colour threshold", () => {
    expect(options).toEqual({ maxDiffPixels: 10, threshold: 0.05 });
  });

  it.each([
    ["the brand blue turned green", "23479e", "166534"],
    ["the brand blue turned purple", "23479e", "4a2a9a"],
    ["white turned pale blue", "ffffff", "dbe5ff"],
  ])("fails when %s", (_, was, is) => {
    expect(compare(png(is), png(was), options)).not.toBeNull();
  });

  it("fails when a small icon, of 20 pixels, goes", () => {
    expect(compare(png("ffffff"), png("ffffff", 20, "000000"), options)).not.toBeNull();
    expect(compare(png("ffffff"), png("ffffff"), options)).toBeNull();
  });
});

/** Whether test code sets its own allowance. Only a literal `maxDiffPixels: 0` is stricter than the config's. */
const loosens = (code: string) =>
  /maxDiffPixelRatio|\bthreshold["'`]?\s*[:,}]|maxDiffPixels(?!["'`]?\s*:\s*0(?![\w.]))/.test(code);

it.each([
  "{ threshold: 1 }",
  "{ threshold }",
  '{ "maxDiffPixels": 100 }',
  "{ maxDiffPixels: LIMIT }",
  "{ maxDiffPixels: 1e5 }",
  "{ maxDiffPixels: 9_000 }",
  "{ maxDiffPixels: 0.5e9 }",
  "{ maxDiffPixels }",
  "{ maxDiffPixelRatio: 0.01 }",
])("refuses %s in a test", (code) => {
  expect(loosens(code)).toBe(true);
});

it("has no picture test that sets its own allowance", () => {
  expect(loosens("{ maxDiffPixels: 0 }")).toBe(false);
  const found = ["e2e", "journeys"].flatMap((folder) =>
    readdirSync(join(process.cwd(), folder), { recursive: true, encoding: "utf8" })
      // The folders of the stored pictures have the names of the tests.
      .filter((name) => !name.startsWith("screenshots") && /\.[cm]?tsx?$/.test(name))
      .filter((name) => loosens(readFileSync(join(process.cwd(), folder, name), "utf8")))
      .map((name) => join(folder, name)),
  );
  expect(found).toEqual([]);
});

it("has no project with an allowance of its own", () => {
  expect(config.projects!.filter((project) => "expect" in project)).toEqual([]);
});

it("remakes every picture that differs at all", () => {
  const make = readFileSync(join(process.cwd(), "../mk/nextjs.mk"), "utf8");
  expect(make).toContain("e2e:docker --update-snapshots=all\n");
});
