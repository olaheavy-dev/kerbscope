import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

// A builder copies the colours of a design. So in a design that is not built yet, as on the site, green means "good"
// and nothing else (#382, #420). The other designs are history: docs/design-review/DESIGN_DIRECTION.md, section 2.

const DESIGNS = join(process.cwd(), "../docs/design-review/2026-review");
const HISTORY = [
  "about",
  "car-page",
  "garage-quote",
  "home",
  "home-one-fault",
  "logo",
  "pricing",
  "privacy",
  "questions",
  "recovery",
  "rights",
];
// The green of Google's own logo, on its sign-in button.
const GOOGLE_GREEN = "#34a853";

const isGreen = (colour: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)) as [
    number,
    number,
    number,
  ];
  return g - r > 8 && g - b > 4;
};
// "#374" in a sentence is an issue. A short colour stands after a colon or a quotation mark.
const colours = (text: string) =>
  [...text.matchAll(/#([0-9a-f]{6})\b|(?<=[:"']\s*)#([0-9a-f]{3})\b/gi)].map(([, long, short]) =>
    `#${long ?? [...short!].map((digit) => digit + digit).join("")}`.toLowerCase(),
  );
const good = [
  ...readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8").matchAll(
    /--color-status-success(?:-soft)?:\s*(#[0-9a-f]{6})/g,
  ),
].map(([, colour]) => colour!);
const wrongGreens = (text: string) =>
  colours(text).filter((c) => isGreen(c) && ![...good, GOOGLE_GREEN].includes(c));

// "Direction B" was not chosen, so nobody builds from it.
const files = readdirSync(DESIGNS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !HISTORY.includes(entry.name))
  .flatMap(({ name }) =>
    readdirSync(join(DESIGNS, name))
      .filter((file) => /\.(html|svg)$/.test(file) && !file.startsWith("direction-b"))
      .map((file) => `${name}/${file}`),
  );

describe("a design that is not built yet", () => {
  it("is one of these", () => {
    // When a page is built, move its folder to HISTORY.
    expect(files).toEqual([
      "finance/direction-a.html",
      "guides/direction-a.html",
      "sign-in/direction-a.html",
    ]);
  });

  it("knows a green from the colours that we use", () => {
    expect(good).toHaveLength(4);
    const old = ["#0f5132", "#34d399", "#092218", "#0a3c24", "#22c58b", "#d1fae5", "#0c3b26"];
    expect(old.filter(isGreen)).toEqual(old);
    expect(
      wrongGreens(`${old.join()} ${good.join()} ${GOOGLE_GREEN} #23479e #6cb2ff (#374)`),
    ).toEqual(old);
    expect(wrongGreens("color: #0a5")).toEqual(["#00aa55"]);
  });

  it.each(files)("%s has green only for a good answer", (file) => {
    const html = readFileSync(join(DESIGNS, file), "utf8");
    expect(wrongGreens(html)).toEqual([]);
    const drawings = [...html.matchAll(/src="([^"]+\.svg)"/g)].map(([, src]) => src!);
    for (const drawing of new Set(drawings)) {
      const svg = readFileSync(join(DESIGNS, dirname(file), drawing), "utf8");
      expect(wrongGreens(svg), drawing).toEqual([]);
    }
  });
});
