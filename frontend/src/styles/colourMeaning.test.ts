import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Green means "good" and nothing else, and the main colour (the accent) never means "good" (#382).

const read = (file: string) => readFileSync(join(process.cwd(), "src", file), "utf8");
const sources = Object.entries(
  import.meta.glob<string>("/src/**/*.{ts,tsx,svg}", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).filter(([file]) => !/\/(colourMeaning|designColours)\.test\.ts$/.test(file));
const code = sources.filter(([file]) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));

const GOOD = "clear|good|pass|passed|correct|compliant";
// The style of a good answer in a list of looks, such as "pass: "border-..."" or "good: { ... }".
const GOOD_LOOK = new RegExp(
  `\\b(?:${GOOD})["']?\\s*:\\s*(?:\\{[^}]*\\}|"[^"]*"|'[^']*'|\`[^\`]*\`)`,
  "g",
);
// The tick that says a copy worked.
const COPIED_LOOK = /=== "copied"\s*\?\s*\(?\s*<[^>]*>/g;

const goodLooks = code.flatMap(([file, text]) =>
  [...text.matchAll(GOOD_LOOK), ...text.matchAll(COPIED_LOOK)].map(([look]) => ({ file, look })),
);

describe("the meaning of colours", () => {
  it("finds the looks of good answers", () => {
    const coloured = goodLooks.filter(({ look }) => look.includes("status-success"));
    expect(coloured.map(({ file }) => file.split("/").at(-1)).sort()).toEqual([
      "CarAnswer.tsx",
      "CarRecords.tsx",
      "CarResult.tsx",
      "CopySummary.tsx",
      "ErrorReference.tsx",
      "ReportCardView.tsx",
      "ReportCardView.tsx",
      "SellerQuestions.tsx",
      "SignInForm.tsx",
      "buyerAnswer.ts",
      "cardClasses.ts",
    ]);
  });

  it("never shows a good answer in the main colour", () => {
    expect(goodLooks.filter(({ look }) => /accent-|cta-|text-link/.test(look))).toEqual([]);
  });

  // The owner chose "White on solid blue" (#392). A square with a blue icon on a pale ground is the old look.
  it("draws an icon tile only with IconTile", () => {
    const isTile = (look: string) =>
      /\bh-\d+ w-\d+\b/.test(look) &&
      /\btext-accent-primary\b/.test(look) &&
      /\bbg-(?:accent-soft|bg-\w+)\b/.test(look);
    const looks = (text: string) => [...text.matchAll(/"[^"\n]*"|`[^`]*`/g)].map(([look]) => look);
    expect(isTile('"bg-accent-soft text-accent-primary grid h-11 w-11 rounded-md"')).toBe(true);
    expect(
      code.flatMap(([file, text]) =>
        looks(text)
          .filter(isTile)
          .map((look) => `${file}: ${look}`),
      ),
    ).toEqual([]);
  });

  it("has none of the old greens", () => {
    const old = /0F5132|34D399|0C3B26|0A3C24|6EE7B7|145236/i;
    // Vitest gives a style sheet from "import" as an empty text, so this reads the file.
    const all = [...sources, ["tokens.css", read("styles/tokens.css")] as const];
    expect(all.filter(([, text]) => old.test(text)).map(([file]) => file)).toEqual([]);
  });
});

const lightBlock = read("styles/tokens.css").split(':root[data-theme="light"] {')[1]!;
const lightToken = (name: string) =>
  new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`, "i").exec(lightBlock)![1]!.toLowerCase();

describe("the logo", () => {
  const logo = ["badge", "beam", "car"].map((part) => lightToken(`logo-${part}`));

  it("has the same colours in the browser tab as on the page", () => {
    const icon = read("app/icon.svg").toLowerCase();
    const fills = [...icon.matchAll(/fill="(#[0-9a-f]{6})"/g)].map(([, fill]) => fill);
    expect([...new Set(fills)]).toEqual(logo);
  });

  it("has the same colours on the saved report card as on the page", () => {
    const drawn = read("lib/reportCard/draw.ts");
    const names = ["LOGO_BADGE_COLOUR", "LOGO_BEAM_COLOUR", "LOGO_CAR_COLOUR"];
    const colours = names.map((name) => new RegExp(`${name} = "(#[0-9a-f]{6})"`).exec(drawn)?.[1]);
    expect(colours).toEqual(logo);
  });

  it("draws the band of the number plate on the saved report card in the blue of the page", () => {
    const band = /const PLATE_BLUE = "(#[0-9a-f]{6})"/.exec(read("lib/reportCard/draw.ts"))?.[1];
    expect(band).toBe(lightToken("plate-blue"));
    expect(band).toBe(lightToken("cta-bg"));
  });

  it("shows a good answer on the saved report card in the green of the page", () => {
    const drawn = read("lib/reportCard/draw.ts");
    expect(drawn).toContain(`GREEN = "${lightToken("status-success")}"`);
    expect(drawn).toContain(`panel: "${lightToken("status-success-soft")}"`);
  });
});
