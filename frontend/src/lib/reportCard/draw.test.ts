import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { coatFor } from "@/components/car3d/paint";
import type { CardPin, CardStatus, ReportCard } from "@/lib/reportCard/card";
import { type CardKind, drawCard } from "@/lib/reportCard/draw";
import { type Drawn, recordCanvas } from "@/lib/reportCard/testing/canvas";
import type { AnswerTone } from "@/lib/vehicles/buyerAnswer";
import { pictureWords } from "@/lib/vehicles/pictureWords";

// Reads the colours that the saved card is really drawn in.

const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");
const lightBlock = css.split(':root[data-theme="light"] {')[1]!;
/** The light colour. A colour that both modes share stands only in the first block. */
const light = (name: string) => {
  const find = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`, "i");
  return (find.exec(lightBlock) ?? find.exec(css))![1]!.toLowerCase();
};
const GREENS = [light("status-success"), light("status-success-soft")];

let canvas: ReturnType<typeof recordCanvas>;

beforeEach(() => {
  canvas = recordCanvas();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const point = (x: number, y: number, isDrop = false) => ({
  date: "14 March 2026",
  miles: "50,000",
  x,
  y,
  isDrop,
});
const RISES = [point(0, 0), point(0.5, 0.5), point(1, 1)];
const DROPS = [point(0, 0), point(0.5, 1), point(1, 0.5, true)];

/** Draws one row in this state on the whole report, or on the short card. */
async function draw(
  status: CardStatus,
  tone: AnswerTone,
  readings = RISES,
  showPlate = false,
  kind: CardKind = "whole",
  pins: CardPin[] = [],
  words = "An illustration, not this car.",
) {
  const fact = { title: "Mileage", status, text: "The words.", source: null, list: null };
  const card: ReportCard = {
    checkedOn: "27 December 2026",
    name: "2017 Ford Fiesta",
    details: "Petrol",
    plate: "YP17KRI",
    tone,
    headline: "The answer",
    picture: {
      src: "/car.webp",
      width: 600,
      height: 338,
      paintArea: "/paint.webp",
      coat: coatFor("SILVER"),
    },
    pictureCredit: null,
    pins,
    caption: words,
    rows: [{ ...fact, readings, short: fact }],
    questions: ["A question?"],
    source: "The source.",
    short: { list: null, facts: [fact], pins, source: words },
  };
  canvas.reset();
  await drawCard(card, kind, showPlate);
  return canvas.drawn();
}

const STATUSES = {
  good: true,
  ask: false,
  cost: false,
  problem: false,
  unknown: false,
} satisfies Record<CardStatus, boolean>;
const TONES = {
  clear: true,
  attention: false,
  warning: false,
  neutral: false,
} satisfies Record<AnswerTone, boolean>;

describe("the colours of the saved report card", () => {
  it.each(["short", "whole"] as const)(
    "draws a dashed ring only around the hidden pin on the %s card",
    async (kind) => {
      const all = await draw("ask", "neutral", RISES, false, kind, [
        { number: 1, x: 15, y: 85, partX: 15, partY: 85, hidden: true },
        { number: 2, x: 46, y: 82, partX: 46, partY: 82, hidden: false },
      ]);
      const rings = all.filter((one) => one.kind === "stroke" && one.colour === "#ffffff");
      expect(rings.map(({ isDashed }) => isDashed)).toEqual([true, false]);
    },
  );

  it.each(Object.entries(STATUSES))(
    "uses green for a row that is %s: %s",
    async (status, isGood) => {
      for (const kind of ["whole", "short"] as const) {
        const all = await draw(status as CardStatus, "neutral", RISES, false, kind);
        const green = all.filter(({ colour }) => GREENS.includes(colour));
        // The two lines of the shield, and the word.
        expect(green.map(({ kind: what, text }) => text ?? what)).toEqual(
          isGood ? ["Good", "stroke", "stroke"] : [],
        );
      }
    },
  );

  it.each(Object.entries(TONES))(
    "uses green for an answer that is %s: %s",
    async (tone, isGood) => {
      const all = await draw("unknown", tone as AnswerTone);
      const green = all.filter(({ colour }) => GREENS.includes(colour));
      expect(green.map(({ kind }) => kind)).toEqual(isGood ? ["fill", "stroke", "stroke"] : []);
    },
  );

  it.each(Object.keys(STATUSES) as CardStatus[])(
    "draws the mileage in blue and a drop in red, when the row is %s",
    async (status) => {
      const blue = light("accent-primary");
      const red = light("status-danger");
      for (const [readings, colours] of [
        [RISES, [blue, blue]],
        [DROPS, [blue, red]],
      ] as const) {
        const all = await draw(status, "neutral", [...readings]);
        const lines = all.filter(({ kind, width }) => kind === "stroke" && width === 3);
        expect(lines.map(({ colour }) => colour)).toEqual(colours);
        expect(lines.map(({ isDashed }) => isDashed)).toEqual(colours.map((one) => one === red));
        const start = all.indexOf(lines.at(-1)!);
        const dots = all
          .slice(start)
          .filter(({ kind }) => kind === "fill")
          .slice(0, 3);
        expect(dots.map(({ colour }) => colour)).toEqual([blue, ...colours]);
      }
    },
  );

  it("draws the band of the number plate in the blue of the page", async () => {
    const fills = (all: Drawn[]) =>
      all.filter(({ kind }) => kind === "fill").map(({ colour }) => colour);
    const without = fills(await draw("unknown", "neutral"));
    const withPlate = fills(await draw("unknown", "neutral", RISES, true));
    // The plate comes after the panel of the car, and is four shapes: a white edge, yellow, the band, yellow.
    const at = withPlate.findIndex((colour, index) => colour !== without[index]);
    expect(withPlate.slice(at, at + 4)).toEqual([
      "#ffffff",
      light("plate-bg"),
      light("plate-blue"),
      light("plate-bg"),
    ]);
  });
});

describe("the words beside the car", () => {
  it.each(["short", "whole"] as const)(
    "speak of the paint on the %s card only when the paint area loads",
    async (kind) => {
      const said = async () =>
        (await draw("unknown", "neutral", RISES, false, kind, [], pictureWords("RED")))
          .flatMap(({ text }) => text ?? [])
          .join(" ")
          .replace(/\s+/g, " ");
      expect(await said()).toContain("The paint is close to the colour that DVLA records.");
      HTMLImageElement.prototype.decode = async function () {
        if (this.src.includes("paint")) throw new Error("No such file");
      };
      const without = await said();
      expect(without).toContain("An illustration, not this car.");
      expect(without).not.toContain("The paint is");
    },
  );
});
