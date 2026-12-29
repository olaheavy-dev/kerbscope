// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { coatFor, PAINT_NAMES } from "@/components/car3d/paint";
import { HIDDEN_PIN_CLASS, SELECTED_PIN_CLASS, SEVERITY_PIN_CLASS } from "@/lib/vehicles/severity";

// A numbered mark has a fill, a border and a thin outer line. On any paint, one of them must be easy to see (WCAG 1.4.11: 3:1).

const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");
const [darkBlock, lightBlock] = css.split(':root[data-theme="light"] {') as [string, string];
const token = (theme: "dark" | "light", name: string) => {
  const find = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`, "i");
  return ((theme === "light" ? find.exec(lightBlock) : null) ?? find.exec(darkBlock))![1]!;
};
const lightness = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (one: string, other: string) => {
  const [low, high] = [lightness(one), lightness(other)].sort((a, b) => a - b) as [number, number];
  return (high + 0.05) / (low + 0.05);
};

const PAINTS = [...PAINT_NAMES, "UNKNOWN"].map((name) => [name, coatFor(name).shade] as const);
const nameIn = (classes: string, kind: string) =>
  new RegExp(`(?:^|\\s|\\])${kind}-([a-z-]+)`).exec(
    classes.replaceAll("data-[hidden=true]:", ""),
  )![1]!;

describe.each(["dark", "light"] as const)("the marks on a painted car, %s", (theme) => {
  it.each(Object.keys(SEVERITY_PIN_CLASS) as (keyof typeof SEVERITY_PIN_CLASS)[])(
    "%s: one of its tones is easy to see on every paint",
    (tone) => {
      const fill = nameIn(SEVERITY_PIN_CLASS[tone], "bg");
      const border = nameIn(SEVERITY_PIN_CLASS[tone], "border");
      const line = nameIn(SEVERITY_PIN_CLASS[tone], "ring");
      const marks = {
        whole: [fill, border, line],
        dashed: ["bg-primary", nameIn(HIDDEN_PIN_CLASS[tone], "border"), line],
        chosen: [fill, border, nameIn(SELECTED_PIN_CLASS, "ring")],
      };
      const weak = Object.entries(marks).flatMap(([kind, names]) =>
        PAINTS.filter(
          ([, shade]) => Math.max(...names.map((name) => contrast(token(theme, name), shade))) < 3,
        ).map(([paint]) => `${kind} on ${paint}`),
      );
      expect(weak).toEqual([]);
    },
  );
});

it("the marks on the saved card are easy to see on every paint", () => {
  for (const [paint, shade] of PAINTS)
    expect(Math.max(contrast("#0a1838", shade), contrast("#ffffff", shade)), paint).toBeGreaterThan(
      3,
    );
});
