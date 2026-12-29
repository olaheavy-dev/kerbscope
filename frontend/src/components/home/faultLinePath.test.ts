import { describe, expect, it } from "vitest";

import { type Box, faultLine, type LineBoxes } from "./faultLinePath";

const box = (left: number, top: number, right: number, bottom: number): Box => ({
  left,
  top,
  right,
  bottom,
});

const PHONE: LineBoxes = {
  width: 390,
  car: box(67, 480, 323, 610),
  title: box(44, 650, 374, 730),
  slip: box(16, 760, 374, 940),
  rules: box(44, 990, 374, 1070),
  grades: box(16, 1120, 374, 1280),
  advisory: box(213, 1190, 360, 1234),
  ask: box(44, 1340, 374, 1366),
  question: box(16, 1420, 374, 1550),
  band: box(0, 1590, 390, 2080),
  limits: box(44, 1634, 374, 1660),
  checked: box(16, 1708, 374, 1860),
  obstacles: [],
};

const LAPTOP: LineBoxes = {
  width: 1440,
  car: box(896, 145, 1348, 374),
  title: box(92, 520, 547, 630),
  slip: box(619, 492, 1348, 667),
  rules: box(893, 760, 1348, 858),
  grades: box(92, 739, 821, 886),
  advisory: box(647, 759, 801, 823),
  ask: box(92, 1023, 547, 1059),
  question: box(619, 966, 1348, 1116),
  band: box(0, 1196, 1440, 1542),
  limits: box(92, 1330, 457, 1406),
  checked: box(529, 1276, 957, 1462),
  obstacles: [],
};

/** Where a path starts and ends. */
const ends = (d: string) => {
  const numbers = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  return { start: numbers.slice(0, 2), end: numbers.slice(-2) };
};

describe.each([
  ["a phone", PHONE],
  ["a laptop", LAPTOP],
])("the line on %s", (_, boxes) => {
  it("goes from the car to the last card, and starts and ends exactly on the edges", () => {
    const pieces = faultLine(boxes)!;
    expect(pieces).toHaveLength(5);
    const edges = pieces.map(({ d }) => ends(d));
    expect(edges.map(({ start }) => start[1])).toEqual([
      boxes.car!.bottom,
      boxes.slip.bottom,
      boxes.advisory.bottom,
      boxes.question.bottom,
      boxes.band.top,
    ]);
    expect(edges.map(({ end }) => end[1])).toEqual([
      boxes.slip.top,
      boxes.advisory.top,
      boxes.question.top,
      boxes.band.top,
      boxes.checked.top,
    ]);
    // It has no gap where the blue band starts.
    expect(edges[4]!.start).toEqual(edges[3]!.end);
    expect(pieces.map(({ isInBand }) => isInBand)).toEqual([false, false, false, false, true]);
  });

  it("starts at the tester's words when the picture did not load", () => {
    const pieces = faultLine({ ...boxes, car: null })!;
    expect(pieces).toHaveLength(4);
    expect(ends(pieces[0]!.d).start[1]).toBe(boxes.slip.bottom);
  });

  it("is hidden when it would pass over words", () => {
    const { question, band } = boxes;
    const words = box(0, question.bottom + 2, boxes.width, band.top - 2);
    expect(faultLine({ ...boxes, obstacles: [words] })).toBeNull();
  });

  it("is hidden when two cards touch or change places", () => {
    expect(faultLine({ ...boxes, band: { ...boxes.band, top: boxes.question.bottom } })).toBeNull();
    expect(faultLine({ ...boxes, slip: { ...boxes.slip, top: boxes.car!.bottom - 5 } })).toBeNull();
  });
});

it("is hidden when the brake is not above the card that the line goes to", () => {
  expect(faultLine({ ...LAPTOP, slip: box(1200, 492, 1348, 667) })).toBeNull();
});

it("is hidden when a phone has no room beside the words", () => {
  expect(faultLine({ ...PHONE, title: box(12, 650, 374, 730) })).toBeNull();
});
