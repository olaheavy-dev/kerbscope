import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { channels, contrast, TEXT } from "./contrast";

// Works out the contrast of the real colours in tokens.css, so a new shade that people cannot read
// fails here. The sums are from WCAG 2.2: https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio

const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");

type Colours = Record<string, string>;

function coloursOf(selector: string): Colours {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) throw new Error(`tokens.css has no block for ${selector}`);
  const block = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries(
    [...block.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6});/gi)].map(([, name, hex]) => [
      name!,
      hex!.toLowerCase(),
    ]),
  );
}

const dark = coloursOf("@theme");
const light = { ...dark, ...coloursOf(':root[data-theme="light"]') };
const panel = coloursOf(".dark-panel");
const band = { ...panel, ...coloursOf(".dark-panel.brand-band") };

/** One colour on top of another, as "bg-status-danger/10" shows it. */
function tint(over: string, under: string, strength: number): string {
  const below = channels(under);
  return `#${channels(over)
    .map((value, index) => Math.round(value * strength + below[index]! * (1 - strength)))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

const SHAPE = 3;
type Pair = [front: string, back: string, least: number];

const every = (fronts: string[], backs: string[], least: number): Pair[] =>
  fronts.flatMap((front) => backs.map((back): Pair => [front, back, least]));

const PAGE = ["bg-primary", "bg-secondary", "bg-tertiary", "surface-hover", "stage-bg"];
const SOFT = ["accent-soft", "status-success-soft"];
const STATUS = ["status-success", "status-warning", "status-danger"];

const BUTTON: Pair[] = [
  ["cta-ink", "cta-bg", TEXT],
  ["cta-ink", "cta-hover", TEXT],
  ["cta-bg", "bg-primary", SHAPE],
  ["cta-bg", "bg-secondary", SHAPE],
];

const THEME_PAIRS: Pair[] = [
  ...every(["text-primary", "text-secondary"], [...PAGE, ...SOFT], TEXT),
  ...every(["text-tertiary"], PAGE, TEXT),
  ...every(["text-link", "accent-primary", "accent-primary-hover"], [...PAGE, ...SOFT], TEXT),
  ...every(STATUS, ["bg-primary", "bg-secondary", "bg-tertiary"], TEXT),
  ["status-success", "status-success-soft", TEXT],
  // The shape of a Major fault in a guide, and the mark inside it.
  ["status-major", "bg-secondary", SHAPE],
  // Words on a marker, a filled label or a number.
  ...every(["text-inverse"], ["accent-primary", "text-primary", ...STATUS], TEXT),
  ...every(["focus-ring"], [...PAGE, ...SOFT], SHAPE),
  ...every(["border-secondary"], PAGE, SHAPE),
  ...BUTTON,
  ...every(["plate-ink", "plate-placeholder"], ["plate-bg"], TEXT),
  // Google's button on our card.
  ...every(["google-ink"], ["google-bg", "google-hover"], TEXT),
  ["google-edge", "bg-secondary", SHAPE],
  ["logo-badge", "bg-primary", SHAPE],
  ["logo-badge", "bg-secondary", SHAPE],
  ["logo-beam", "logo-badge", SHAPE],
  ["logo-car", "logo-beam", SHAPE],
  // White words and numbers on the blue of the report card, and on its dark pins.
  ...every(["cta-ink"], ["logo-badge", "logo-car"], TEXT),
  // The pictures of the wrong address page and the error page.
  ["logo-beam", "scene-sky", SHAPE],
  ["logo-beam", "scene-road", SHAPE],
  ["logo-beam", "scene-red", SHAPE],
  // The road of the finance card: what is still to pay on the road, and what is paid beside it.
  ["scene-stretch", "scene-road", SHAPE],
  ["cta-ink", "scene-stretch", SHAPE],
  // The light of the car on the button: its edge, between the light and the white car.
  ["logo-beam", "cta-bg", SHAPE],
];

const PANEL_SURFACES = ["bg-primary", "bg-secondary", "surface-hover"];
const PANEL_PAIRS: Pair[] = [
  ...every(["text-primary", "text-secondary"], PANEL_SURFACES, TEXT),
  ...every(["text-link", "accent-primary"], ["bg-primary", "bg-secondary"], TEXT),
  ...every(["focus-ring", "border-secondary"], PANEL_SURFACES, SHAPE),
  ...BUTTON,
];

describe.each([
  ["dark", dark, THEME_PAIRS],
  ["light", light, THEME_PAIRS],
  ["a dark panel on a dark page", { ...dark, ...panel }, PANEL_PAIRS],
  ["a dark panel on a light page", { ...light, ...panel }, PANEL_PAIRS],
  ["the brand band on a dark page", { ...dark, ...band }, PANEL_PAIRS],
  ["the brand band on a light page", { ...light, ...band }, PANEL_PAIRS],
] satisfies [string, Colours, Pair[]][])("the colours in %s", (_, colours, pairs) => {
  it.each(pairs)("shows %s on %s at %s to 1 or more", (front, back, least) => {
    expect(colours).toHaveProperty(front);
    expect(colours).toHaveProperty(back);
    expect(contrast(colours[front]!, colours[back]!)).toBeGreaterThanOrEqual(least);
  });
});

describe.each([
  ["dark", dark],
  ["light", light],
])("the tinted panels in %s", (_, colours) => {
  it.each(
    ["status-warning", "status-danger"].flatMap((status) =>
      ["bg-primary", "bg-secondary"].flatMap((back) =>
        ["text-primary", "text-secondary", status].map((front) => [front, status, back] as const),
      ),
    ),
  )("shows %s on a tint of %s over %s", (front, status, back) => {
    const behind = tint(colours[status]!, colours[back]!, 0.1);
    expect(contrast(colours[front]!, behind)).toBeGreaterThanOrEqual(TEXT);
  });

  it("shows white letters on the blue of the number plate", () => {
    expect(contrast("#ffffff", colours["plate-blue"]!)).toBeGreaterThanOrEqual(TEXT);
  });

  // Two blues that are almost the same look like a mistake (docs/decisions/0009).
  it("gives the number plate and the main button one blue", () => {
    expect(colours["plate-blue"]).toBe(colours["cta-bg"]);
  });
});

/** The place on the colour wheel, in degrees: green is near 150 and blue is near 220. */
function hue(hex: string): number {
  const [red, green, blue] = channels(hex) as [number, number, number];
  const high = Math.max(red, green, blue);
  const spread = high - Math.min(red, green, blue);
  if (spread === 0) return Number.NaN;
  const turn =
    high === red
      ? (green - blue) / spread
      : high === green
        ? 2 + (blue - red) / spread
        : 4 + (red - green) / spread;
  return (turn * 60 + 360) % 360;
}

describe.each([
  ["dark", dark],
  ["light", light],
  ["a dark panel", { ...light, ...panel }],
])("what each colour says in %s", (_, colours) => {
  it.each(
    ["accent-primary", "accent-primary-hover", "accent-soft", "text-link", "focus-ring"].concat([
      "cta-bg",
      "cta-hover",
      "logo-badge",
      "logo-beam",
      "scene-sky",
      "scene-road",
      "scene-sign",
      "scene-stretch",
    ]),
  )("keeps %s blue", (name) => {
    expect(hue(colours[name]!)).toBeGreaterThan(200);
    expect(hue(colours[name]!)).toBeLessThan(240);
  });

  it.each(["status-success", "status-success-soft"])("keeps %s green, for good news", (name) => {
    expect(hue(colours[name]!)).toBeGreaterThan(130);
    expect(hue(colours[name]!)).toBeLessThan(170);
  });
});
