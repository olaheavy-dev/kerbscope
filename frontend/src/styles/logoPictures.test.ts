import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";

// The two logo pictures are made from icon.svg by hand, so a new colour could miss them (#382).

const app = join(process.cwd(), "src/app");
const icon = readFileSync(join(app, "icon.svg"), "utf8").toLowerCase();
const logo = [...new Set([...icon.matchAll(/fill="(#[0-9a-f]{6})"/g)].map(([, fill]) => fill!))];

/** The colour of every solid pixel. Reads only what these files use: 8 bits, with no interlacing. */
function pixels(png: Buffer): string[] {
  const width = png.readUInt32BE(16);
  const [depth, type] = [png[24], png[25]];
  if (depth !== 8 || (type !== 2 && type !== 6)) throw new Error("Not a picture we can read.");
  const size = type === 6 ? 4 : 3;
  const parts: Buffer[] = [];
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") {
      parts.push(png.subarray(at + 8, at + 8 + length));
    }
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const line = width * size;
  const colours: string[] = [];
  let above = Buffer.alloc(line);
  for (let start = 0; start < raw.length; start += line + 1) {
    const filter = raw[start];
    const row = Buffer.from(raw.subarray(start + 1, start + 1 + line));
    for (let i = 0; i < line; i++) {
      const left = i >= size ? row[i - size]! : 0;
      const up = above[i]!;
      const corner = i >= size ? above[i - size]! : 0;
      const guess = left + up - corner;
      const [a, b, c] = [left, up, corner].map((value) => Math.abs(guess - value)) as [
        number,
        number,
        number,
      ];
      const paeth = a <= b && a <= c ? left : b <= c ? up : corner;
      row[i] = row[i]! + [0, left, up, (left + up) >> 1, paeth][filter!]!;
    }
    for (let i = 0; i < line; i += size) {
      if (size === 4 && row[i + 3] !== 255) continue;
      colours.push(`#${row.toString("hex", i, i + 3)}`);
    }
    above = row;
  }
  return colours;
}

function picturesIn(ico: Buffer): Buffer[] {
  return Array.from({ length: ico.readUInt16LE(4) }, (_, index) => {
    const entry = 6 + index * 16;
    const start = ico.readUInt32LE(entry + 12);
    return ico.subarray(start, start + ico.readUInt32LE(entry + 8));
  });
}

const pictures: [string, Buffer][] = [
  ["apple-icon.png", readFileSync(join(app, "apple-icon.png"))],
  ...picturesIn(readFileSync(join(app, "favicon.ico"))).map((png): [string, Buffer] => [
    `favicon.ico at ${png.readUInt32BE(16)} pixels`,
    png,
  ]),
];

describe("the logo pictures", () => {
  it.each(pictures)("%s has the colours of icon.svg", (_, png) => {
    const count = new Map<string, number>();
    for (const colour of pixels(png)) count.set(colour, (count.get(colour) ?? 0) + 1);
    const most = [...count].sort(([, a], [, b]) => b - a).map(([colour]) => colour);
    // The badge fills the most. The beam and the car are there too, beside their soft edges.
    expect(most[0]).toBe(logo[0]);
    expect(most).toEqual(expect.arrayContaining(logo));
  });
});
