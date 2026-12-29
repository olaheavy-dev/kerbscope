import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CardStatus, ReportCard } from "@/lib/reportCard/card";
import { drawCard } from "@/lib/reportCard/draw";
import type { AnswerTone } from "@/lib/vehicles/buyerAnswer";

// Reads the colours that the saved card is really drawn in. jsdom has no canvas, so this one only
// keeps a list of what was drawn.

const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");
const lightBlock = css.split(':root[data-theme="light"] {')[1]!;
/** The light colour. A colour that both modes share stands only in the first block. */
const light = (name: string) => {
  const find = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`, "i");
  return (find.exec(lightBlock) ?? find.exec(css))![1]!.toLowerCase();
};
const GREENS = [light("status-success"), light("status-success-soft")];

interface Drawn {
  kind: "fill" | "stroke" | "text";
  colour: string;
  width: number;
  isDashed: boolean;
  /** The first point of the shape. */
  from: number[];
  text?: string;
}
let drawn: Drawn[] = [];

function recorder(): CanvasRenderingContext2D {
  let dash: number[] = [];
  let from: number[] = [];
  const pen = { fillStyle: "", strokeStyle: "", lineWidth: 1 } as Record<string, unknown>;
  const add = (kind: Drawn["kind"], colour: unknown, more: Partial<Drawn> = {}) =>
    drawn.push({
      kind,
      colour: String(colour).toLowerCase(),
      width: Number(pen.lineWidth),
      isDashed: dash.length > 0,
      from,
      ...more,
    });
  const calls: Record<string, (...values: never[]) => unknown> = {
    measureText: (text: string) => ({ width: text.length * 7 }),
    setLineDash: (value: number[]) => (dash = value),
    beginPath: () => (from = []),
    moveTo: (x: number, y: number) => (from = [x, y]),
    arc: (x: number, y: number) => (from = [x, y]),
    fill: () => add("fill", pen.fillStyle),
    fillRect: (x: number, y: number) => add("fill", pen.fillStyle, { from: [x, y] }),
    stroke: () => add("stroke", pen.strokeStyle),
    fillText: (text: string) => add("text", pen.fillStyle, { text }),
  };
  return new Proxy(pen, {
    get: (target, name: string) => calls[name] ?? target[name] ?? (() => {}),
  }) as unknown as CanvasRenderingContext2D;
}

beforeEach(() => {
  vi.stubGlobal("Path2D", class {});
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => recorder() as never);
  HTMLImageElement.prototype.decode = async () => {};
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: async () => [] } });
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

/** Draws one row in this state, and gives back all that the second, real drawing did. */
async function draw(
  status: CardStatus,
  tone: AnswerTone,
  readings = RISES,
  showPlate = false,
  pins: ReportCard["pins"] = [],
) {
  const card: ReportCard = {
    checkedOn: "27 December 2026",
    name: "2017 Ford Fiesta",
    details: "Petrol",
    plate: "YP17KRI",
    tone,
    headline: "The answer",
    picture: { src: "/car.webp", width: 600, height: 338 },
    pins,
    caption: "An illustration, not this car.",
    rows: [{ title: "Mileage", status, text: "The words.", readings }],
    questions: ["A question?"],
    source: "The source.",
  };
  drawn = [];
  await drawCard(card, showPlate);
  // The first time only finds the height.
  return drawn.slice(drawn.length / 2);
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
  it("draws a dashed ring only around the hidden pin in the saved picture", async () => {
    const all = await draw("ask", "neutral", RISES, false, [
      { number: 1, x: 15, y: 85, partX: 15, partY: 85, hidden: true },
      { number: 2, x: 46, y: 82, partX: 46, partY: 82, hidden: false },
    ]);
    const rings = all.filter(({ kind, colour }) => kind === "stroke" && colour === "#ffffff");
    expect(rings.slice(0, 2).map(({ isDashed }) => isDashed)).toEqual([true, false]);
  });

  it.each(Object.entries(STATUSES))(
    "uses green for a row that is %s: %s",
    async (status, isGood) => {
      const all = await draw(status as CardStatus, "neutral");
      const green = all.filter(({ colour }) => GREENS.includes(colour));
      // The two lines of the shield, and the word.
      expect(green.map(({ kind, text }) => text ?? kind)).toEqual(
        isGood ? ["Good", "stroke", "stroke"] : [],
      );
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
    // The plate comes after the panel of the car, and is three shapes: yellow, the band, yellow.
    const at = withPlate.findIndex((colour, index) => colour !== without[index]);
    expect(withPlate.slice(at, at + 3)).toEqual([
      light("plate-bg"),
      light("plate-blue"),
      light("plate-bg"),
    ]);
  });
});
