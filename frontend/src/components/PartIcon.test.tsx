import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PARTS } from "@/lib/quote/partNames";
import { carPartOf, FAILED_PART_ICONS } from "@/lib/vehicles/carParts";
import { FAULT_PARTS } from "@/lib/vehicles/faults";
import { PART_NAMES } from "@/lib/vehicles/similarCars";

import { PART_DRAWINGS, type CarPart } from "./partDrawings";
import { PartIcon } from "./PartIcon";

const parts = Object.keys(PART_DRAWINGS) as CarPart[];
const drawn = (part: CarPart) => render(<PartIcon part={part} />).container.querySelector("svg")!;

describe("one icon for each part", () => {
  it("draws every kind of MOT item, and only the unknown kind is the neutral icon", () => {
    const icons = FAULT_PARTS.map((part) => carPartOf({ part, text: "" }));
    for (const icon of icons) expect(PART_DRAWINGS[icon], icon).toBeTruthy();
    expect(new Set(icons).size).toBe(FAULT_PARTS.length);
    expect(FAULT_PARTS.filter((_, index) => icons[index] === "other")).toEqual(["other"]);
  });

  it("draws every group of the similar cars card, each with its own icon", () => {
    const icons = Object.keys(PART_NAMES).map(
      (group) => FAILED_PART_ICONS[group as keyof typeof PART_NAMES],
    );
    for (const icon of icons) expect(PART_DRAWINGS[icon], icon).toBeTruthy();
    expect(new Set(icons).size).toBe(icons.length);
    expect(icons).not.toContain("other");
  });

  // An MOT item with no place on the car has only its words. Garages and testers use the same names, so this goes
  // through every area that the quote check knows. A new area needs an icon, or a line here that says it has none.
  it("knows every area that a quote can name, or says that it has no picture", () => {
    const words: Record<string, string> = {
      driveshaft: "drive shaft",
      "seat-belts": "seat belt",
      spare: "spare wheel",
    };
    // The place on the car, and not the words, gives these their picture.
    const placed = new Set(
      "suspension bearings lights windscreen wipers washers mirrors exhaust engine body".split(" "),
    ).add("interior mirror");
    const neutral = [...new Set(PARTS.map(([area]) => area))].filter(
      (area) =>
        !placed.has(area) && carPartOf({ part: "other", text: words[area] ?? area }) === "other",
    );
    expect(neutral.sort()).toEqual(
      [
        ...["air con", "airbag", "alignment", "alternator", "aux belt", "cam belt", "clutch"],
        ...["filters", "flywheel", "heater", "ignition", "key", "number plates", "seat", "service"],
        ...["starter", "undertray", "warnings", "windows"],
      ].sort(),
    );
  });
});

describe("one family", () => {
  it.each(parts)("%s sits on the same grid, with the same line", (part) => {
    const icon = drawn(part);
    const { viewBox, fill, stroke } = Object.fromEntries(
      [...icon.attributes].map(({ name, value }) => [name, value]),
    );
    expect([viewBox, fill, stroke]).toEqual(["0 0 24 24", "none", "currentColor"]);
    expect(icon.getAttribute("stroke-width")).toBe("1.75");
    expect(icon.getAttribute("stroke-linecap")).toBe("round");
    expect(icon.getAttribute("stroke-linejoin")).toBe("round");
    // One path, with nothing of its own, so no part can have a second thickness or a filled shape.
    expect(icon.children).toHaveLength(1);
    expect(icon.firstElementChild!.getAttributeNames()).toEqual(["d"]);
  });

  it("gives no two parts the same drawing", () => {
    expect(new Set(Object.values(PART_DRAWINGS)).size).toBe(parts.length);
  });

  it.each(parts)("a screen reader does not hear %s", (part) => {
    expect(drawn(part).getAttribute("aria-hidden")).toBe("true");
  });
});
