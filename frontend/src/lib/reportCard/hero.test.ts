import { describe, expect, it } from "vitest";
import { PICTURE_POINTS } from "@/lib/vehicles/picturePoints";
import { CAR, NAME_RIGHT } from "./hero";

describe("the name of the car on the report card", () => {
  it.each(Object.entries(PICTURE_POINTS))("ends before the far mirror of the %s", (_, points) => {
    // The point is the middle of the mirror, which is up to 5 per cent of the picture wide.
    const mirror = 100 - CAR.right - CAR.width + (CAR.width * (points.farMirror[0] - 2.5)) / 100;
    expect(NAME_RIGHT).toBeLessThan(mirror);
  });
});
