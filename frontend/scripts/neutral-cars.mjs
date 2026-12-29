// Makes the two files that paint a car in any colour (#383), from each light blue picture in src/assets:
//   vehicles/neutral/<car>.webp  the same car with grey paint. Its middle tone is the middle grey.
//   vehicles/paint/<car>.webp    where the paint is. Only its transparency counts.
// The page puts the colour over the first through the second, with the blend mode "overlay". The middle grey then
// becomes the colour itself, and the lighter and darker greys stay as light and shadow.
//
// Run: node scripts/neutral-cars.mjs <folder from render-cars.mjs> [car...]
// The six general shapes take their paint area from the 3D scene. The other pictures have no scene, so theirs comes
// from the light blue itself. Look at every picture at full size after a run.
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";

const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp");

const ASSETS = join(import.meta.dirname, "../src/assets");
const [renders, ...only] = process.argv.slice(2);
if (!renders) throw new Error("Give the folder with the paint masks from render-cars.mjs.");

const SHAPES = ["hatchback", "saloon", "suv", "estate", "coupe", "van"];
const cars = [
  ...SHAPES.map((car) => [
    car,
    car === "hatchback" ? "hero-car-cutout.webp" : `vehicles/${car}.webp`,
  ]),
  ...readdirSync(join(ASSETS, "vehicles/models")).map((file) => [
    basename(file, ".webp"),
    `vehicles/models/${file}`,
  ]),
].filter(([car]) => only.length === 0 || only.includes(car));

const read = async (file) => {
  const { data, info } = await sharp(file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { pixels: data, width: info.width, height: info.height };
};

const smooth = (from, to, value) => {
  const part = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return part * part * (3 - 2 * part);
};

/** Parts with the blue of the paint in them that are not paint, found by eye. True means: never paint. */
const NOT_PAINT = {
  // The door frame on the far side, seen through the windscreen.
  "toyota-yaris": (x, y) => x > 360 && x < 460 && y > 100 && y < 190,
  // The far roof rail. It is grey, with the blue of the roof in it. The line is the edge of the roof below it.
  "nissan-qashqai": (x, y) => {
    const edge = [
      [330, 82],
      [360, 71],
      [380, 61],
      [405, 47],
      [430, 42],
      [480, 37],
      [530, 34],
      [575, 33],
      [621, 33],
    ];
    const next = edge.findIndex(([at]) => at >= x);
    if (next < 1) return false;
    const [[x1, y1], [x2, y2]] = [edge[next - 1], edge[next]];
    return y < y1 + ((x - x1) / (x2 - x1)) * (y2 - y1);
  },
};

/** The clearly blue areas, and from there the shadows and the sheen of the same panels. */
function blueArea({ pixels, width, height }, light, blue, isNotPaint) {
  const count = width * height;
  const isIn = new Uint8Array(count);
  const beside = (at) =>
    [at - 1, at + 1, at - width, at + width].filter((i) => i >= 0 && i < count);
  const allowed = (at) => !isNotPaint?.(at % width, Math.floor(at / width));
  for (let i = 0; i < count; i++)
    isIn[i] = blue[i] > 0.2 && light[i] > 60 && pixels[i * 4 + 3] > 128 && allowed(i) ? 1 : 0;

  // A few blue pixels alone are a reflection.
  const isSeen = new Uint8Array(count);
  for (let start = 0; start < count; start++) {
    if (!isIn[start] || isSeen[start]) continue;
    const part = [start];
    isSeen[start] = 1;
    for (const at of part)
      for (const i of beside(at))
        if (isIn[i] && !isSeen[i]) {
          isSeen[i] = 1;
          part.push(i);
        }
    if (part.length < 15) for (const at of part) isIn[at] = 0;
  }

  const area = [...isIn.keys()].filter((i) => isIn[i]);
  for (const at of area)
    for (const i of beside(at)) {
      if (isIn[i] || pixels[i * 4 + 3] < 8 || !allowed(i)) continue;
      const step = Math.abs(light[i] - light[at]);
      // Glass and black trim are dark and only a little blue. A roof rail is grey and only a little blue.
      const least = light[i] < 70 ? 0.3 : light[i] < 165 ? 0.19 : 0.1;
      const isSamePanel = blue[i] > least && light[i] > 30 && step < 40;
      const isSheen = light[i] > 175 && light[i] < 225 && blue[i] > 0.05 && step < 4;
      if (!isSamePanel && !isSheen) continue;
      isIn[i] = 1;
      area.push(i);
    }
  return isIn;
}

for (const [car, file] of cars) {
  const picture = await read(join(ASSETS, file));
  const { pixels, width, height } = picture;
  const count = width * height;
  const light = new Float32Array(count);
  const blue = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const [r, g, b, a] = pixels.subarray(i * 4, i * 4 + 4);
    light[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    blue[i] = a < 8 ? 0 : (b - r) / Math.max(b, 40);
  }

  let isPaint;
  if (SHAPES.includes(car)) {
    const mask = join(renders, `${car}-paint.png`);
    if (!existsSync(mask)) throw new Error(`${mask} is missing. Run render-cars.mjs first.`);
    const { pixels: white } = await read(mask);
    isPaint = Uint8Array.from({ length: count }, (_, i) => (white[i * 4] > 128 ? 1 : 0));
  } else {
    isPaint = blueArea(picture, light, blue, NOT_PAINT[car]);
  }

  // The area ends as softly as the picture does: each pixel is a mean of the nine round it.
  const cover = new Float32Array(count);
  const isNear = new Uint8Array(count);
  for (let y = 3; y < height - 3; y++)
    for (let x = 3; x < width - 3; x++) {
      const at = y * width + x;
      let sum = 0;
      for (let down = -1; down <= 1; down++)
        for (let across = -1; across <= 1; across++)
          sum +=
            isPaint[at + down * width + across] * (2 - Math.abs(down)) * (2 - Math.abs(across));
      cover[at] = pixels[at * 4 + 3] > 0 ? sum / 16 : 0;
      if (isPaint[at])
        for (let down = -3; down <= 3; down++)
          for (let across = -3; across <= 3; across++) isNear[at + down * width + across] = 1;
    }

  // The tone that becomes the middle grey is the one that makes the whole paint middle grey on average. The sheen is
  // a little weaker than in the picture, or black paint would look grey.
  const tones = light.filter((_, i) => isPaint[i] && pixels[i * 4 + 3] > 200);
  const greyFrom = (middle) => (value) =>
    value < middle
      ? 127.5 * (value / middle) ** 1.1
      : 127.5 + (100 * (value - middle)) / (255 - middle);
  let [low, high] = [60, 220];
  while (high - low > 0.1) {
    const middle = (low + high) / 2;
    const grey = greyFrom(middle);
    const mean = tones.reduce((sum, value) => sum + grey(value), 0) / tones.length;
    if (mean > 127.5) low = middle;
    else high = middle;
  }
  const grey = greyFrom(low);

  const neutral = Buffer.from(pixels);
  const area = Buffer.alloc(count * 4);
  for (let i = 0; i < count; i++) {
    // Glass, chrome and edges reflect the light blue, so that goes too.
    const spill = smooth(isNear[i] ? 0.02 : 0.04, 0.12, blue[i]);
    for (let part = 0; part < 3; part++) {
      const other = pixels[i * 4 + part] * (1 - spill) + light[i] * spill;
      neutral[i * 4 + part] = Math.round(other * (1 - cover[i]) + grey(light[i]) * cover[i]);
    }
    area[i * 4 + 3] = Math.round(cover[i] * 255);
  }
  const raw = { raw: { width, height, channels: 4 } };
  const first = await sharp(neutral, raw)
    .webp({ quality: 84, alphaQuality: 90, effort: 6 })
    .toFile(join(ASSETS, "vehicles/neutral", `${car}.webp`));
  const second = await sharp(area, raw)
    .webp({ quality: 1, alphaQuality: 60, effort: 6 })
    .toFile(join(ASSETS, "vehicles/paint", `${car}.webp`));
  console.log(`${car}: ${first.size} bytes, and ${second.size} for the paint area`);
}
