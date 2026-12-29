import { createRequire } from "node:module";
import type { Locator } from "@playwright/test";

import { PICTURE_POINTS } from "../src/lib/vehicles/picturePoints";

// Next.js brings sharp, and nothing else here needs it.
const sharp = createRequire(createRequire(__filename).resolve("next/package.json"))("sharp");

type Colour = [number, number, number];

/** The mean colour of the bonnet, from 0 to 255. */
async function bonnetColour(file: Buffer, model: string): Promise<Colour> {
  const { width, height } = await sharp(file).metadata();
  const [x, y] = PICTURE_POINTS[model]!.bonnet;
  const data = await sharp(file)
    .removeAlpha()
    .extract({
      left: Math.round(((x - 2) / 100) * width),
      top: Math.round(((y - 2) / 100) * height),
      width: Math.round(width * 0.04),
      height: Math.round(height * 0.04),
    })
    .raw()
    .toBuffer();
  return [0, 1, 2].map((part) => {
    const all = [...data].filter((_, at) => at % 3 === part);
    return all.reduce((sum, value) => sum + value, 0) / all.length;
  }) as Colour;
}

/** The same for a picture on the page, with the paint that lies over it. */
export async function bonnetOnPage(picture: Locator, model: string): Promise<Colour> {
  return bonnetColour(await picture.screenshot({ animations: "disabled" }), model);
}
