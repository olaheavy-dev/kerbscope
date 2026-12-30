// @vitest-environment node
import { createRequire } from "node:module";
import { join } from "node:path";
import { expect, it } from "vitest";

// Next.js brings sharp, and nothing else here needs it.
const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp");

// In the UK the front plate is white and the rear one is yellow (https://www.gov.uk/displaying-number-plates).
it("shows a white and blank front plate on the car at the top of the README", async () => {
  const picture = join(process.cwd(), "../docs/assets/hero-car-warm-3d.jpg");
  const pixels = async (left: number, top: number, width: number, height: number) => {
    const area = { left, top, width, height };
    const data: Buffer = await sharp(picture).extract(area).raw().toBuffer();
    return Array.from({ length: width * height }, (_, i) => [...data.subarray(i * 3, i * 3 + 3)]);
  };
  // The middle of the plate, clear of its sloping edges. One even tone also means that there is no writing on it.
  const plate = await pixels(242, 478, 110, 22);
  expect(Math.min(...plate.flat())).toBeGreaterThan(215);
  expect(Math.max(...plate.map((one) => Math.max(...one) - Math.min(...one)))).toBeLessThan(12);
  // No yellow is left round its edges. Yellow has much more red than blue.
  const round = await pixels(228, 458, 138, 62);
  expect(Math.max(...round.map(([r, , b]) => r! - b!))).toBeLessThan(40);
});
