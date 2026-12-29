import { describe, expect, it } from "vitest";
import { balanced, wrap } from "@/lib/reportCard/draw";
import { makePdf } from "@/lib/reportCard/pdf";

const CARD = {
  jpeg: new Uint8Array([0xff, 0xd8, 0x00, 0xff, 0xd9]),
  pixelWidth: 1440,
  pixelHeight: 2000,
  width: 720,
  height: 1000,
  lines: [{ text: "Cost (about) £5 – “really”", x: 36, y: 50, size: 15 }],
};
const read = (bytes: Uint8Array) => Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");

describe("makePdf", () => {
  it("finds every part at the place its table gives", () => {
    const pdf = read(makePdf(CARD, "A card"));
    const start = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    expect(pdf.slice(start, start + 4)).toBe("xref");
    const offsets = [...pdf.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map(([, at]) => +at!);
    expect(offsets).toHaveLength(7);
    offsets.forEach((at, index) => {
      expect(pdf.slice(at, at + 8)).toBe(`${index + 1} 0 obj\n`.slice(0, 8));
    });
  });

  it("keeps the picture's bytes and writes its words as text", () => {
    const pdf = read(makePdf(CARD, "A card"));
    expect(pdf).toContain(read(CARD.jpeg));
    expect(pdf).toContain('(Cost \\(about\\) £5 - "really") Tj');
    const [, length, stream] = /\/Length (\d+) >>\nstream\n(q [\s\S]*? ET)\nendstream/.exec(pdf)!;
    expect(stream).toHaveLength(Number(length));
  });

  it.each([
    [1000, 841.89],
    [1150, 841.89],
    [2000, 1322.84],
  ])("fits a card %i high on a page %d high", (height, page) => {
    const [, found] = /MediaBox \[0 0 595\.28 ([\d.]+)\]/.exec(
      read(makePdf({ ...CARD, height }, "A card")),
    )!;
    expect(Number(found)).toBeCloseTo(page, 1);
  });
});

describe("wrap", () => {
  const measure = (text: string) => text.length;
  it("breaks between words, and inside a word that is too long", () => {
    expect(wrap("the front brake disc", 10, measure)).toEqual(["the front", "brake disc"]);
    expect(wrap("a abcdefghijklmno b", 6, measure)).toEqual(["a", "abcdef", "ghijkl", "mno b"]);
    expect(wrap("", 6, measure)).toEqual([]);
  });

  it("leaves no word alone when a narrower width needs no more lines", () => {
    const words = "ask about two items from the last MOT";
    expect(wrap(words, 34, measure)).toEqual(["ask about two items from the last", "MOT"]);
    expect(wrap(words, balanced(words, 34, measure), measure)).toEqual([
      "ask about two items",
      "from the last MOT",
    ]);
  });
});
