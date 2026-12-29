import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { PICTURE_POINTS } from "../src/lib/vehicles/picturePoints";

test("each car has a neutral front wheel, measured markers and a transparent floor", async ({
  page,
}) => {
  for (const [name, points] of Object.entries(PICTURE_POINTS)) {
    const file =
      name === "Hatchback"
        ? "hero-car-cutout"
        : /^[A-Z]/.test(name)
          ? `vehicles/${name.toLowerCase()}`
          : `vehicles/models/${name}`;
    const bytes = await readFile(`src/assets/${file}.webp`);
    const errors = await page.evaluate(
      async ({ src, points }) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, image.width, image.height).data;
        const offset = (x: number, y: number) => {
          const column = Math.round((image.width * x) / 100);
          const row = Math.round((image.height * y) / 100);
          if (row < 0 || row >= image.height || column < 0 || column >= image.width) return -1;
          return 4 * (row * image.width + column);
        };
        const alpha = (x: number, y: number) => {
          const start = offset(x, y);
          return start === -1 ? 0 : pixels[start + 3]!;
        };
        const misses = Object.entries(points)
          .filter(([, [x, y]]) => alpha(x, y) < 100)
          .map(([part]) => part);
        // Under the doors, the background should show through even on a dark page.
        for (let x = 60; x <= 75; x += 1) {
          // The WebP exports can leave a single step of alpha (1 out of 255).
          for (let y = 88; y < 100; y += 1) {
            if (alpha(x, y) > 1) misses.push(`floor at ${x}%, ${y}%`);
          }
        }
        // Sample the silver hub, away from the blue bodywork. The measured colour
        // range and the old Fiesta's blue brake are in the picture plan.
        const [cx, cy] = points.frontWheel;
        for (let x = cx - 3; x <= cx + 3; x += 0.5) {
          for (let y = cy - 6; y <= cy + 6; y += 0.5) {
            const start = offset(x, y);
            const rgb = pixels.slice(start, start + 3);
            if (Math.max(...rgb) - Math.min(...rgb) > 32) {
              return [...misses, "colour on the front hub"];
            }
          }
        }
        return misses;
      },
      { src: `data:image/webp;base64,${bytes.toString("base64")}`, points },
    );
    expect(errors, name).toEqual([]);
  }
});
