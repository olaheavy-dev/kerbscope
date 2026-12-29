import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ReportCardView } from "@/components/ReportCardView";
import { ShortReportCard } from "@/components/ShortReportCard";
import { cardFileName, cardFileTitle, reportCard } from "@/lib/reportCard/card";
import { PICTURE_CREDIT as CREDIT } from "@/lib/reportCard/credit";
import { type CardKind, drawCard } from "@/lib/reportCard/draw";
import { beamEdge } from "@/lib/reportCard/hero";
import { recordCanvas } from "@/lib/reportCard/testing/canvas";
import { car, everyCar, KINDS, PLATE, TODAY } from "@/lib/reportCard/testing/cars";
import { plainPlate } from "@/lib/vehicles/plate";

// Vitest gives an imported picture as an address, with no size.
vi.mock("@/lib/vehicles/vehicleAssets", async (original) => {
  const real = await original<typeof import("@/lib/vehicles/vehicleAssets")>();
  return {
    ...real,
    resolveVehicleVisual: (...car: Parameters<typeof real.resolveVehicleVisual>) => ({
      ...real.resolveVehicleVisual(...car),
      image: { src: "/car.webp", width: 600, height: 338 },
    }),
  };
});

let canvas: ReturnType<typeof recordCanvas>;
beforeEach(() => {
  canvas = recordCanvas();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Card = ReturnType<typeof reportCard>;
const VIEWS = { short: ShortReportCard, whole: ReportCardView };
const noSpaces = (text: string) => text.replace(/\s/g, "");

async function savedParts(card: Card, kind: CardKind, showPlate = false) {
  canvas.reset();
  const { size } = await drawCard(card, kind, showPlate);
  return { parts: canvas.drawn(), size };
}
const wordsOf = (parts: { text?: string }[]) =>
  noSpaces(parts.map(({ text }) => text ?? "").join(""));
function pageWords(card: Card, kind: CardKind, showPlate = false) {
  const View = VIEWS[kind];
  const { container } = render(<View card={card} showPlate={showPlate} />);
  const words = noSpaces(container.textContent!);
  cleanup();
  return words;
}

/** Every kind of car, and one in forty of every mix: all of them take too long. */
const CARS = [
  ...Object.entries(KINDS).map(([name, changes]) => [name, car(changes)] as const),
  ...[...everyCar()].filter((_, index) => index % 41 === 0),
];

describe("the card on the screen and the saved picture", () => {
  it.each(CARS)("have the same words in the same order: %s", async (_, audit) => {
    const card = reportCard(audit, TODAY);
    for (const showPlate of [false, true]) {
      const { parts, size } = await savedParts(card, "short", showPlate);
      // The credit is only on the saved picture, because that picture leaves our site.
      expect(wordsOf(parts)).toBe(
        pageWords(card, "short", showPlate) + noSpaces(card.pictureCredit ?? ""),
      );
      // The words behind the PDF are the words that were drawn.
      expect(noSpaces(size.lines.map(({ text }) => text).join(""))).toBe(wordsOf(parts));
    }
  });

  it.each(Object.entries(KINDS))("keep every word inside the picture: %s", async (_, changes) => {
    const card = reportCard(car(changes), TODAY);
    for (const kind of ["short", "whole"] as const) {
      const { parts, size } = await savedParts(card, kind, true);
      for (const { text, from, across } of parts.filter(({ kind: what }) => what === "text")) {
        expect(from[0], text).toBeGreaterThanOrEqual(0);
        expect(from[0]! + across!, text).toBeLessThanOrEqual(size.width);
        expect(from[1], text).toBeLessThan(size.height);
      }
    }
  });

  it.each(Object.entries(KINDS))("draw no words over other words: %s", async (_, changes) => {
    const card = reportCard(car(changes), TODAY);
    for (const kind of ["short", "whole"] as const) {
      const { parts } = await savedParts(card, kind, true);
      // The numbers on the car have their own test (layOutPins).
      const boxes = parts
        .filter(({ text }) => text && !/^\d+$/.test(text))
        .map(({ text, from, across, size }) => ({
          text,
          left: from[0]!,
          right: from[0]! + across!,
          top: from[1]! - size! * 0.72,
          bottom: from[1]! + size! * 0.2,
        }));
      const over = boxes.flatMap((one, index) =>
        boxes
          .slice(index + 1)
          .filter(
            (other) =>
              one.left < other.right &&
              other.left < one.right &&
              one.top < other.bottom &&
              other.top < one.bottom,
          )
          .map((other) => `${one.text} / ${other.text}`),
      );
      expect(over).toEqual([]);
    }
  });

  // White words on the pale light have a contrast of 1.3 to 1, so nobody can read them there.
  it.each(Object.entries(KINDS))("keep white words off the light: %s", async (_, changes) => {
    const { parts, size } = await savedParts(reportCard(car(changes), TODAY), "short");
    const answer = parts.findIndex(
      ({ kind, from }) => kind === "fill" && from[0] === 0 && from[1]! > 0,
    );
    const height = parts[answer]!.from[1]!;
    const white = parts.filter(
      ({ text, colour }) => text && colour === "#ffffff" && !/^\d+$/.test(text),
    );
    expect(white.length).toBeGreaterThan(1);
    for (const { text, from, across } of white) {
      const edge = (beamEdge((from[1]! / height) * 100) / 100) * size.width;
      expect(from[0]! + across!, text).toBeLessThan(edge);
    }
  });
});

describe("the credit for the car picture", () => {
  it("names the maker and the licence, and says that the work was changed", () => {
    // CC BY 4.0, section 3(a)(1): the creator, a note of changes, and the licence.
    for (const part of ["vinish.dev", "changed", "CC BY 4.0"]) expect(CREDIT).toContain(part);
  });

  it.each(["short", "whole"] as const)(
    "is the last line of the saved %s card, and not on the page",
    async (kind) => {
      const card = reportCard(car(), TODAY);
      const { parts, size } = await savedParts(card, kind);
      expect(parts.filter(({ text }) => text).at(-1)).toMatchObject({
        text: CREDIT,
        from: [36, expect.any(Number)],
      });
      // The PDF keeps the words, so a person can find and copy them.
      expect(size.lines.at(-1)!.text).toBe(CREDIT);
      expect(pageWords(card, kind)).not.toContain("vinish");
    },
  );

  it("is not on a van, which has no part by vinish.dev", async () => {
    const van = car({
      vehicle: { ...car().vehicle, make: "FORD", model: "TRANSIT", bodyArchetype: "van" },
    });
    const card = reportCard(van, TODAY);
    expect(card.pictureCredit).toBeNull();
    for (const kind of ["short", "whole"] as const)
      expect(wordsOf((await savedParts(card, kind)).parts)).not.toContain("vinish");
  });
});

describe("the number plate", () => {
  it.each(CARS)(
    "is nowhere on the card, in the file or in its name when it is off: %s",
    async (_, audit) => {
      const card = reportCard(audit, TODAY);
      // A file name has hyphens, so every text is compared by its letters and digits only.
      const secret = plainPlate(PLATE);
      const hasNoPlate = (text: string) => expect(plainPlate(text)).not.toContain(secret);
      for (const kind of ["short", "whole"] as const) {
        const { parts, size } = await savedParts(card, kind);
        hasNoPlate(wordsOf(parts));
        hasNoPlate(JSON.stringify(size));
        hasNoPlate(pageWords(card, kind));
      }
      for (const type of ["png", "pdf"] as const) hasNoPlate(cardFileName(card, type));
      hasNoPlate(cardFileTitle(card));
    },
  );

  it("is on the card and the picture when the person shows it", async () => {
    const card = reportCard(car(), TODAY);
    expect(wordsOf((await savedParts(card, "short", true)).parts)).toContain(
      `UK${noSpaces(PLATE)}`,
    );
    expect(pageWords(card, "short", true)).toContain(`UK${noSpaces(PLATE)}`);
  });
});

it("draws the panel of each answer in the colour of the page", () => {
  const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");
  const light = css.split(':root[data-theme="light"] {')[1]!;
  const drawn = readFileSync(join(process.cwd(), "src/lib/reportCard/draw.ts"), "utf8");
  for (const [tone, token] of [
    ["attention", "status-warning"],
    ["warning", "status-danger"],
  ] as const) {
    const hex = new RegExp(`--color-${token}: #([0-9a-f]{6})`).exec(light)![1]!;
    const tint = [0, 2, 4]
      .map((at) => Math.round(255 * 0.9 + Number.parseInt(hex.slice(at, at + 2), 16) * 0.1))
      .map((value) => value.toString(16).padStart(2, "0"));
    expect(drawn).toMatch(new RegExp(`${tone}: \\{ colour: \\w+, panel: "#${tint.join("")}"`));
  }
});

it("cuts a very long name out of the file name", () => {
  expect(cardFileName({ name: "Very long ".repeat(40) }, "png").length).toBeLessThan(100);
});
