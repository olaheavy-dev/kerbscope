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

const good = [
  ...readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8").matchAll(
    /--color-status-success(?:-soft)?:\s*(#[0-9a-f]{6})/g,
  ),
].map(([, colour]) => colour!);

const isGreen = ([r, g, b]: number[]) => g! - r! > 8 && g! - b! > 4;
const fromHex = (hex: string) => {
  const long = hex.length < 6 ? [...hex].map((digit) => digit + digit).join("") : hex;
  return [0, 2, 4].map((at) => parseInt(long.slice(at, at + 2), 16));
};
const fromRgb = (parts: string) =>
  [...parts.matchAll(/([\d.]+)(%?)/g)]
    .slice(0, 3)
    .map(([, number, percent]) => Number(number) * (percent ? 2.55 : 1));

/** The greens in a design that do not mean "good". */
function wrongGreens(text: string): string[] {
  // Our greens stand in "--ok" and "--ok-bg" only, and only a rule for ".ok" uses those.
  const ours = new RegExp(`--ok(-bg)?:\\s*(${good.join("|")});`, "gi");
  const css = text.replace(ours, "").replaceAll(new RegExp(GOOGLE_GREEN, "gi"), "");
  const all = (pattern: RegExp) => [...css.matchAll(pattern)];
  return [
    // "#374" in a sentence is an issue. A short colour stands after a colon or a quotation mark.
    ...all(/#([0-9a-f]{8}|[0-9a-f]{6})\b|(?<=[:"']\s*)#([0-9a-f]{3,4})\b/gi).filter((found) =>
      isGreen(fromHex((found[1] ?? found[2])!)),
    ),
    ...all(/\brgba?\(([^)]*)\)/gi).filter(([, parts]) => isGreen(fromRgb(parts!))),
    // A colour that this check cannot read. Write it as "#23479e".
    ...all(/\b(?:hsla?|hwb|lab|lch|oklab|oklch|color-mix)\([^)]*\)/gi),
    ...all(/[:"]\s*(?:\w*green|lime|teal|olive|olivedrab|chartreuse|aquamarine)\s*[;"}]/gi),
    ...all(/(--[\w-]+):[^;{}]*var\(--ok\b/g),
    ...all(/([^{}]*)\{[^{}]*?(?<!-)\b[a-z-]+:[^;{}]*var\(--ok\b/g).filter(
      ([, rule]) => !/[.-]ok\b/.test(rule!),
    ),
  ].map(([found]) => found.trim());
}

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

  const old = ["#0f5132", "#34d399", "#092218", "#0a3c24", "#22c58b", "#d1fae5", "#0c3b26"];

  it("may use our greens for a good answer, and every other colour", () => {
    expect(good).toHaveLength(4);
    const [text, soft] = good;
    const fine = [
      `--ok: ${text};`,
      `--ok-bg: ${soft};`,
      ".alert.ok { color: var(--ok); background: var(--ok-bg); }",
      `fill="${GOOGLE_GREEN}"`,
      "--accent: #23479e;",
      "color: rgb(15 23 42 / 18%);",
      "a sentence about #374, and a greenhouse",
    ];
    expect(fine.flatMap(wrongGreens)).toEqual([]);
  });

  // Each green, in each way to write it.
  const written = [...old, "#00aa55"].flatMap((hex) => {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
    return [
      hex,
      hex.toUpperCase(),
      `${hex}cc`,
      `rgb(${r}, ${g}, ${b})`,
      `rgb(${r} ${g} ${b} / 50%)`,
      `rgba(${r},${g},${b},0.5)`,
      `rgb(${r! / 2.55}% ${g! / 2.55}% ${b! / 2.55}%)`,
    ];
  });
  it.each([
    ...written.map((colour) => `--accent: ${colour};`),
    ...good.map((colour) => `--accent: ${colour};`),
    ...good.map((colour) => `.button { background: ${colour}; }`),
    "--accent: #0a5;",
    "--accent: #0a5c;",
    "--accent: green;",
    "fill: seagreen;",
    "--accent: hsl(150 60% 30%);",
    "--accent: oklch(0.5 0.1 150);",
    "--accent: var(--ok);",
    ".button { background: var(--ok); }",
  ])("may not have %s", (css) => {
    expect(wrongGreens(css)).toHaveLength(1);
  });

  it.each(files)("%s follows the light or dark setting of the device", (file) => {
    // "?theme=dark" is only for the pictures. A builder copies the rest.
    expect(readFileSync(join(DESIGNS, file), "utf8")).toContain(
      'params.get("theme") ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")',
    );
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
