// One picture on one page, with the same words behind it as text that nobody sees. So people can
// search and copy the words. It has no headings or lists for a screen reader: the page has those. The format is ISO 32000-1 (PDF 1.7):
// a picture is 8.9.5 and "DCTDecode" (JPEG) is 7.4.8, and unseen text is "text rendering mode 3", 9.3.6.

export interface TextLine {
  text: string;
  /** Where the line starts, from the top left of the card, in the card's own units. */
  x: number;
  y: number;
  size: number;
}

export interface CardPicture {
  jpeg: Uint8Array;
  pixelWidth: number;
  pixelHeight: number;
  /** The card's own size, which the text lines use. */
  width: number;
  height: number;
  lines: readonly TextLine[];
}

// A4 in points.
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
/** Smaller than this is hard to read on paper, so a very long card gets a longer page instead. */
const SMALLEST = 0.8;

const PLAIN: Record<string, string> = {
  "‘": "'",
  "’": "'",
  "“": '"',
  "”": '"',
  "–": "-",
  "—": "-",
};

/** A PDF string. The font has the Western European letters only. */
function pdfString(text: string): string {
  const safe = [...text]
    .map((letter) => PLAIN[letter] ?? letter)
    .map((letter) => (/[\x20-\x7e\xa0-\xff]/.test(letter) ? letter : "?"))
    .join("");
  return `(${safe.replace(/[\\()]/g, "\\$&")})`;
}

const toBytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
const number = (value: number) => String(Math.round(value * 100) / 100);

export function makePdf(card: CardPicture, title: string): Uint8Array<ArrayBuffer> {
  const { width, height } = card;
  const wide = PAGE_WIDTH / width;
  const scale = Math.max(wide * SMALLEST, Math.min(wide, PAGE_HEIGHT / height));
  const pageHeight = Math.max(PAGE_HEIGHT, height * scale);
  const left = (PAGE_WIDTH - width * scale) / 2;

  const words = card.lines.map(
    ({ text, x, y, size }) =>
      `/F1 ${number(size * scale)} Tf 1 0 0 1 ${number(left + x * scale)} ${number(pageHeight - y * scale)} Tm ${pdfString(text)} Tj`,
  );
  const content = [
    `q ${number(width * scale)} 0 0 ${number(height * scale)} ${number(left)} ${number(pageHeight - height * scale)} cm /Im1 Do Q`,
    `BT 3 Tr ${words.join("\n")} ET`,
  ].join("\n");

  const objects: (string | Uint8Array)[][] = [
    [
      "<< /Type /Catalog /Pages 2 0 R /Lang (en-GB) /ViewerPreferences << /DisplayDocTitle true >> >>",
    ],
    ["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"],
    [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${number(PAGE_WIDTH)} ${number(pageHeight)}] /Resources << /XObject << /Im1 5 0 R >> /Font << /F1 6 0 R >> >> /Contents 4 0 R >>`,
    ],
    [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`],
    [
      `<< /Type /XObject /Subtype /Image /Width ${card.pixelWidth} /Height ${card.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${card.jpeg.length} >>\nstream\n`,
      card.jpeg,
      "\nendstream",
    ],
    ["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"],
    [`<< /Title ${pdfString(title)} /Creator (Kerbscope) >>`],
  ];

  const parts: Uint8Array[] = [];
  let length = 0;
  const add = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? toBytes(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  add("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n");
  const offsets = objects.map((object, index) => {
    const offset = length;
    add(`${index + 1} 0 obj\n`);
    object.forEach(add);
    add("\nendobj\n");
    return offset;
  });
  const table = length;
  add(
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`,
  );
  add(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${table}\n%%EOF\n`,
  );

  const file = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    file.set(part, at);
    at += part.length;
  }
  return file;
}
