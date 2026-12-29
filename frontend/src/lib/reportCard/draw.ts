import { LOGO_BEAM, LOGO_CAR_BODY } from "@/components/Logo";
import {
  dropsLast,
  NOT_CHECKED_LEAD,
  NOT_CHECKED_REST,
  NOT_CHECKED_TEXT,
  STATUS_WORDS,
  type CardPin,
  type CardRow,
  type CardStatus,
  type ReportCard,
  type ShortFact,
  type ShortList,
} from "@/lib/reportCard/card";
import { BEAM, CAR, CAR_EDGE, isLongName, NAME_RIGHT } from "@/lib/reportCard/hero";
import type { CardPicture, TextLine } from "@/lib/reportCard/pdf";
import type { AnswerTone } from "@/lib/vehicles/buyerAnswer";
import { withoutPaintWords } from "@/lib/vehicles/pictureWords";

// Draws the card in the browser, so the car's details never leave the device to make the picture.
// It is always light, because people print it and send it to others. The colours are the light ones
// in src/styles/tokens.css. A canvas cannot read Tailwind classes.

const WHITE = "#ffffff";
const INK = "#0f172a";
const SOFT = "#475569";
const LINE = "#d8dee6";
const PANEL = "#eef1f5";
const GREEN = "#067647";
const AMBER = "#93530a";
const RED = "#b42318";
const PLATE_BLUE = "#23479e";
/** The line only shows the readings. The words of the row say if they are good. */
const MILEAGE_BLUE = "#23479e";

const STATUS_COLOUR: Record<CardStatus, string> = {
  good: GREEN,
  ask: AMBER,
  cost: AMBER,
  problem: RED,
  unknown: SOFT,
};
// Amber and red panels are a tenth of the colour over white, as on the page.
const TONE: Record<AnswerTone, { colour: string; panel: string }> = {
  clear: { colour: GREEN, panel: "#e6f4ec" },
  attention: { colour: AMBER, panel: "#f4eee7" },
  warning: { colour: RED, panel: "#f8e9e8" },
  neutral: { colour: SOFT, panel: PANEL },
};

const WIDTH = 720;
const PAD = 36;
const INNER = WIDTH - PAD * 2;
/** Twice the size, so the words stay sharp when someone zooms in or prints it. */
const SHARPNESS = 2;

const SHIELD = "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10";
const TICK = "m9 12 2 2 4-4";
const ALERT = "M12 8v4 M12 16h.01";
const NOT_KNOWN = "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M8 12h8";
// The same shapes as LogoSymbol, in its light colours.
const LOGO_BADGE_COLOUR = "#23479e";
const LOGO_BEAM_COLOUR = "#dbe5fe";
const LOGO_CAR_COLOUR = "#0a1838";
/** Splits text into lines that fit. A word that is too long on its own is split too. */
export function wrap(text: string, width: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of text.split(/\s+/)) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined) <= width) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    while (word.length > 1 && measure(word) > width) {
      let end = word.length - 1;
      while (end > 1 && measure(word.slice(0, end)) > width) end--;
      lines.push(word.slice(0, end));
      word = word.slice(end);
    }
    line = word;
  }
  return line ? [...lines, line] : lines;
}

/** The narrowest width that needs no more lines and cuts no word, so that no word stands alone at the end. */
export function balanced(text: string, width: number, measure: (text: string) => number): number {
  const most = wrap(text, width, measure).length;
  if (most < 2) return width;
  const least = Math.max(width / 2, ...text.split(/\s+/).map(measure));
  let narrow = width;
  while (narrow - 4 >= least && wrap(text, narrow - 4, measure).length === most) narrow -= 4;
  return narrow;
}

interface Fonts {
  sans: string;
  mono: string;
}

interface TextStyle {
  size: number;
  weight?: 400 | 600 | 700;
  colour?: string;
  font?: string;
  align?: "left" | "right" | "center";
}

/** The short card is the picture for a message. The whole report is the PDF. */
export type CardKind = "short" | "whole";

/** Draws everything, and gives back the height it needed and the words it wrote. */
function paint(
  ctx: CanvasRenderingContext2D,
  card: ReportCard,
  kind: CardKind,
  image: CanvasImageSource,
  plate: string | null,
  fonts: Fonts,
): { height: number; lines: TextLine[] } {
  const lines: TextLine[] = [];
  // Exact letter spacing. Some computers move each letter to a whole pixel without it.
  ctx.textRendering = "geometricPrecision";
  const setFont = ({ size, weight = 400, font = fonts.sans }: TextStyle) => {
    ctx.font = `${weight} ${size}px ${font}`;
  };
  const widthOf = (text: string, style: TextStyle) => {
    setFont(style);
    return ctx.measureText(text).width;
  };
  /** Set while something only needs its height, so that nothing is drawn twice. */
  let isMeasuring = false;
  /** One line. "y" is where the letters stand. */
  const write = (text: string, x: number, y: number, style: TextStyle) => {
    if (isMeasuring) return;
    const width = widthOf(text, style);
    const start =
      style.align === "right" ? x - width : style.align === "center" ? x - width / 2 : x;
    ctx.fillStyle = style.colour ?? INK;
    ctx.fillText(text, start, y);
    lines.push({ text, x: start, y, size: style.size });
  };
  /** Many lines from a top edge. Gives back the bottom edge. */
  const paragraph = (
    text: string,
    x: number,
    top: number,
    width: number,
    style: TextStyle,
    lineHeight = 1.4,
  ) => {
    const step = style.size * lineHeight;
    const wrapped = wrap(text, width, (part) => widthOf(part, style));
    wrapped.forEach((line, index) =>
      write(line, x, top + index * step + style.size * (lineHeight / 2 + 0.35), style),
    );
    return top + wrapped.length * step;
  };
  const panel = (
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    colour: string,
  ) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    // Not "roundRect": Firefox 111 does not have it.
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.fill();
  };
  const icon = (paths: string[], x: number, y: number, size: number, colour: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 24, size / 24);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.9;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const path of paths) ctx.stroke(new Path2D(path));
    ctx.restore();
  };
  const badge = (
    number: number,
    x: number,
    y: number,
    radius: number,
    ring: "solid" | "dashed" | null,
  ) => {
    if (isMeasuring) return;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = ring ? LOGO_CAR_COLOUR : INK;
    ctx.fill();
    if (ring) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = WHITE;
      if (ring === "dashed") ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const size = Math.max(12.5, radius);
    write(String(number), x, y + size * 0.36, {
      size,
      weight: 700,
      colour: "#ffffff",
      align: "center",
    });
  };

  /** The car in the logo's beam of light. Gives back the bottom edge. */
  const hero = (pins: readonly CardPin[]) => {
    const name = { size: isLongName(card.name) ? 29 : 36, weight: 700, colour: WHITE } as const;
    const details = { size: 21, colour: WHITE } as const;
    const nameWidth = balanced(card.name, (WIDTH * NAME_RIGHT) / 100 - PAD, (part) =>
      widthOf(part, name),
    );
    const detailsWidth = WIDTH * 0.38;
    const linesOf = (text: string, width: number, style: TextStyle) =>
      text ? wrap(text, width, (part) => widthOf(part, style)).length : 0;
    const nameHeight = linesOf(card.name, nameWidth, name) * name.size * 1.15;
    const detailsHeight = linesOf(card.details, detailsWidth, details) * details.size * 1.35;
    const plateHeight = plate ? 40 + 14 : 0;
    // Two halves of one height, as on the page. The name stays in the upper one, where the blue is wide.
    const half = Math.max(WIDTH * 0.257, 84 + nameHeight, 8 + detailsHeight + plateHeight + 24);
    const height = half * 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, WIDTH, height);
    ctx.clip();
    ctx.fillStyle = LOGO_BADGE_COLOUR;
    ctx.fillRect(0, 0, WIDTH, height);
    const [a, , , d, e, f] = BEAM;
    ctx.translate((e * WIDTH) / 100, (f * height) / 100);
    ctx.scale((a * WIDTH) / 100, (d * height) / 100);
    ctx.fillStyle = LOGO_BEAM_COLOUR;
    ctx.fill(new Path2D(LOGO_BEAM));
    ctx.restore();

    ctx.save();
    ctx.translate(PAD - 2, 28);
    ctx.scale(44 / 38, 44 / 38);
    panel(1, 1, 36, 34, 8, LOGO_CAR_COLOUR);
    ctx.fillStyle = LOGO_BEAM_COLOUR;
    ctx.fill(new Path2D(LOGO_BEAM));
    ctx.fillStyle = LOGO_CAR_COLOUR;
    ctx.fill(new Path2D(LOGO_CAR_BODY), "evenodd");
    for (const x of [12, 26.3]) {
      ctx.beginPath();
      ctx.arc(x, 27.2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    write("Kerbscope", PAD + 54, 58, { size: 26, weight: 700, colour: WHITE });
    paragraph(card.name, PAD, half - nameHeight, nameWidth, name, 1.15);
    let y = half + 8;
    if (card.details) y = paragraph(card.details, PAD, y, detailsWidth, details, 1.35);
    if (plate) {
      const style = { size: 22, weight: 700, font: fonts.mono, colour: "#111827" } as const;
      const width = widthOf(plate, style) + 66;
      y += 14;
      // The blue part has the colour of the panel, so a thin white edge shows where the plate starts.
      panel(PAD - 1, y - 1, width + 2, 42, 8, WHITE);
      panel(PAD, y, width, 40, 7, "#f5b800");
      // Only the left corners of the blue part are round, so yellow covers its right edge.
      panel(PAD, y, 48, 40, 7, PLATE_BLUE);
      ctx.fillStyle = "#f5b800";
      ctx.fillRect(PAD + 40, y, 9, 40);
      write("UK", PAD + 20, y + 25.5, { size: 15, weight: 700, colour: WHITE, align: "center" });
      write(plate, PAD + 53, y + 28, style);
    }

    const across = (WIDTH * CAR.width) / 100;
    const down = (across * card.picture.height) / card.picture.width;
    const left = WIDTH - (WIDTH * CAR.right) / 100 - across;
    const top = height - (WIDTH * CAR.bottom) / 100 - down;
    const { edge } = card.picture.coat;
    ctx.save();
    if (edge) {
      // A shadow with no distance is a line round the car. Its size is in real pixels.
      ctx.shadowColor = CAR_EDGE[edge];
      ctx.shadowBlur = 2 * SHARPNESS;
    }
    ctx.drawImage(image, left, top, across, down);
    ctx.restore();
    const at = (x: number, y: number) =>
      [left + (x / 100) * across, top + (y / 100) * down] as const;
    ctx.strokeStyle = LOGO_CAR_COLOUR;
    ctx.lineWidth = 2;
    for (const pin of pins) {
      ctx.beginPath();
      ctx.moveTo(...at(pin.partX, pin.partY));
      ctx.lineTo(...at(pin.x, pin.y));
      ctx.stroke();
    }
    for (const pin of pins) {
      badge(pin.number, ...at(pin.x, pin.y), 17, pin.hidden ? "dashed" : "solid");
    }
    return height;
  };

  const shield = (tone: AnswerTone) =>
    tone === "neutral" ? [NOT_KNOWN] : [SHIELD, tone === "clear" ? TICK : ALERT];

  /** The items of a list, each with its number, its name and its grade. */
  const listItems = (list: ShortList, x: number, top: number, width: number) => {
    let y = top;
    for (const { number, name, grade, isSerious } of list.items) {
      y += 7;
      if (number === null && !isMeasuring) {
        ctx.fillStyle = SOFT;
        ctx.beginPath();
        ctx.arc(x + 13, y + 14, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (number !== null) {
        badge(number, x + 13, y + 14, 13, null);
      }
      y = paragraph(name, x + 38, y, width - 38, { size: 20 });
      if (grade) {
        const style = { size: 17, weight: 700, colour: isSerious ? RED : SOFT } as const;
        y = paragraph(grade, x + 38, y - 2, width - 38, style);
      }
    }
    return list.more
      ? paragraph(list.more, x, y + 8, width, { size: 17, weight: 600, colour: INK })
      : y;
  };

  /** The answer, right under the car, with the items that it asks about. */
  const answer = (top: number, list: ShortList | null) => {
    const x = PAD + 52;
    const width = WIDTH - PAD - x;
    const style = { size: 29, weight: 700 } as const;
    const headlineWidth = balanced(card.headline, width, (part) => widthOf(part, style));
    const draw = () => {
      const bottom = paragraph(card.headline, x, top + 20, headlineWidth, style, 1.22);
      return (list ? listItems(list, x, bottom + 4, width) : bottom) + 22;
    };
    // The panel is under the words, so its height comes first.
    isMeasuring = true;
    const height = draw() - top;
    isMeasuring = false;
    ctx.fillStyle = TONE[card.tone].panel;
    ctx.fillRect(0, top, WIDTH, height);
    icon(shield(card.tone), PAD - 2, top + 20, 36, TONE[card.tone].colour);
    return draw();
  };

  /** One fact of the short card: its name, what the record says, how good that is, and whose record it is. */
  const fact = ({ title, status, text, source, list }: ShortFact, top: number) => {
    const x = PAD + 170;
    const colour = STATUS_COLOUR[status];
    const word = { size: 19, weight: 700, colour, align: "right" } as const;
    const statusWidth = widthOf(STATUS_WORDS[status], word) + 32;
    paragraph(title, PAD, top, 158, { size: 20, weight: 700 }, 1.3);
    write(STATUS_WORDS[status], WIDTH - PAD, top + 20, word);
    icon(
      status === "unknown" ? [NOT_KNOWN] : [SHIELD, status === "good" ? TICK : ALERT],
      WIDTH - PAD - statusWidth,
      top + 1,
      25,
      colour,
    );
    const body = { size: 21 };
    const width = WIDTH - PAD - x - statusWidth - 16;
    let y = paragraph(
      text,
      x,
      top,
      balanced(text, width, (part) => widthOf(part, body)),
      body,
      1.3,
    );
    if (list) y = listItems(list, x, y, WIDTH - PAD - x) + 6;
    if (source) {
      const small = { size: 17, colour: SOFT };
      const across = balanced(source, WIDTH - PAD - x, (part) => widthOf(part, small));
      y = paragraph(source, x, y + 1, across, small, 1.35);
    }
    return y;
  };

  /** A few bold words, then the rest in the same paragraph. */
  const lead = (start: string, text: string, x: number, top: number, style: TextStyle) => {
    const width = WIDTH - PAD - x;
    const bold = { ...style, weight: 700, colour: INK } as const;
    const indent = widthOf(`${start} `, bold);
    const step = style.size * 1.4;
    const measure = (part: string) => widthOf(part, style);
    let first = "";
    const words = text.split(" ");
    while (words.length > 0 && measure(`${first} ${words[0]}`.trim()) <= width - indent)
      first = `${first} ${words.shift()}`.trim();
    write(start, x, top + style.size * 1.05, bold);
    if (first) write(first, x + indent, top + style.size * 1.05, style);
    return words.length > 0 ? paragraph(words.join(" "), x, top + step, width, style) : top + step;
  };

  /** The last line of the file. */
  const credit = (top: number, size: number) =>
    card.pictureCredit
      ? paragraph(card.pictureCredit, PAD, top, INNER, { size, colour: SOFT })
      : top;

  let y = hero(kind === "short" ? card.short.pins : card.pins);
  y = answer(y, kind === "short" ? card.short.list : null);
  const checkedOn = `Checked on ${card.checkedOn}.`;
  if (kind === "short") {
    y += 22;
    for (const one of card.short.facts) y = fact(one, y) + 16;
    y += 6;
    icon([NOT_KNOWN], PAD, y + 1, 25, SOFT);
    y = lead(NOT_CHECKED_LEAD, NOT_CHECKED_REST, PAD + 38, y, { size: 19, colour: SOFT });
    y = lead(checkedOn, card.short.source, PAD, y + 14, { size: 16, colour: SOFT });
    y = credit(y + 6, 14);
    return { height: Math.ceil(y + 24), lines };
  }
  y += 12;

  // One row for each check.
  const chart = (readings: NonNullable<CardRow["readings"]>, chartTop: number) => {
    const across = (x: number) => PAD + 8 + x * (INNER - 16);
    const up = (value: number) => chartTop + 62 - value * 34;
    readings.slice(1).forEach((point, index) => {
      ctx.beginPath();
      ctx.moveTo(across(readings[index]!.x), up(readings[index]!.y));
      ctx.lineTo(across(point.x), up(point.y));
      ctx.strokeStyle = point.isDrop ? RED : MILEAGE_BLUE;
      ctx.lineWidth = 3;
      ctx.setLineDash(point.isDrop ? [7, 6] : []);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    for (const point of dropsLast(readings)) {
      ctx.beginPath();
      ctx.arc(across(point.x), up(point.y), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = point.isDrop ? RED : MILEAGE_BLUE;
      ctx.fill();
    }
    for (const [point, align] of [
      [readings[0]!, "left"],
      [readings.at(-1)!, "right"],
    ] as const) {
      const x = align === "left" ? PAD : WIDTH - PAD;
      write(`${point.miles} miles`, x, up(point.y) - 11, { size: 13, weight: 600, align });
      write(point.date, x, chartTop + 86, { size: 13, colour: SOFT, align });
    }
    return chartTop + 92;
  };

  card.rows.forEach((row, index) => {
    if (index > 0) {
      ctx.fillStyle = LINE;
      ctx.fillRect(PAD, y, INNER, 1);
    }
    y += 11;
    const colour = STATUS_COLOUR[row.status];
    const word = { size: 15, weight: 700, colour, align: "right" } as const;
    write(row.title, PAD, y + 17, { size: 17, weight: 700 });
    write(STATUS_WORDS[row.status], WIDTH - PAD, y + 17, word);
    icon(
      row.status === "unknown" ? [NOT_KNOWN] : [SHIELD, row.status === "good" ? TICK : ALERT],
      WIDTH - PAD - widthOf(STATUS_WORDS[row.status], word) - 26,
      y + 2,
      20,
      colour,
    );
    y = paragraph(row.text, PAD, y + 25, INNER, { size: 15, colour: SOFT });
    for (const item of row.items ?? []) {
      y += 5;
      if (item.number === null) {
        ctx.fillStyle = SOFT;
        ctx.beginPath();
        ctx.arc(PAD + 11, y + 11, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        badge(item.number, PAD + 11, y + 11, 11, null);
      }
      y = paragraph(item.text, PAD + 32, y, INNER - 32, { size: 15, colour: SOFT });
      if (item.seenBefore) {
        y = paragraph(item.seenBefore, PAD + 32, y, INNER - 32, { size: 15, weight: 600 });
      }
    }
    if (row.readings) y = chart(row.readings, y + 8);
    y += 12;
  });

  // What to ask, and what nobody checked.
  y += 8;
  write("Ask the seller", PAD, y + 17, { size: 17, weight: 700 });
  y += 27;
  for (const question of card.questions) {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(PAD + 7, y + 11, 2.5, 0, Math.PI * 2);
    ctx.fill();
    y = paragraph(question, PAD + 20, y, INNER - 20, { size: 15 }) + 4;
  }
  y += 12;
  const notChecked = { size: 15, colour: SOFT };
  const noteLines = wrap(NOT_CHECKED_TEXT, INNER - 36, (part) => widthOf(part, notChecked)).length;
  const noteHeight = 14 + 28 + noteLines * 21 + 12;
  panel(PAD, y, INNER, noteHeight, 14, PANEL);
  icon([NOT_KNOWN], PAD + 17, y + 14, 20, SOFT);
  write("Not checked", PAD + 44, y + 30, { size: 17, weight: 700 });
  paragraph(NOT_CHECKED_TEXT, PAD + 18, y + 40, INNER - 36, notChecked);
  y = lead(checkedOn, `${card.caption} ${card.source}`, PAD, y + noteHeight + 14, {
    size: 13,
    colour: SOFT,
  });
  y = credit(y + 5, 13);
  return { height: Math.ceil(y + PAD - 8), lines };
}

function sizedCanvas(height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * SHARPNESS;
  canvas.height = height * SHARPNESS;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the card.");
  ctx.scale(SHARPNESS, SHARPNESS);
  return [canvas, ctx];
}

async function load(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** The car in its colour, as PaintedCar shows it on the page. Without its paint area, it stays grey. */
async function paintedCar({
  src,
  width,
  height,
  paintArea,
  coat,
}: ReportCard["picture"]): Promise<{ image: CanvasImageSource; isPainted: boolean }> {
  const [car, area] = await Promise.all([load(src), load(paintArea).catch(() => null)]);
  if (!area) return { image: car, isPainted: false };
  const layer = () => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser cannot draw the card.");
    return [canvas, ctx] as const;
  };
  const [colour, onColour] = layer();
  onColour.fillStyle = coat.shade;
  onColour.fillRect(0, 0, width, height);
  onColour.globalCompositeOperation = "destination-in";
  onColour.drawImage(area, 0, 0, width, height);

  const [painted, onPainted] = layer();
  onPainted.drawImage(car, 0, 0, width, height);
  onPainted.globalCompositeOperation = coat.blend === "normal" ? "source-over" : coat.blend;
  onPainted.globalAlpha = coat.strength;
  onPainted.drawImage(colour, 0, 0);
  return { image: painted, isPainted: true };
}

export interface DrawnCard {
  canvas: HTMLCanvasElement;
  size: Omit<CardPicture, "jpeg">;
}

/** The words of a card whose car stays grey. */
const unpainted = (card: ReportCard): ReportCard => ({
  ...card,
  caption: withoutPaintWords(card.caption),
  short: { ...card.short, source: withoutPaintWords(card.short.source) },
});

/** Draws the card. The plate is in it only when the person chose to show it. */
export async function drawCard(
  words: ReportCard,
  kind: CardKind,
  showPlate: boolean,
): Promise<DrawnCard> {
  const page = getComputedStyle(document.documentElement);
  const fonts: Fonts = {
    sans: page.getPropertyValue("--font-onest").trim() || "sans-serif",
    mono: page.getPropertyValue("--font-jetbrains-mono").trim() || "monospace",
  };
  const car = paintedCar(words.picture);
  // The font list ends with a stand-in that uses the device's own Arial. Without Arial, as on many
  // Android phones, its load fails. The canvas then uses the next font, so that is no problem.
  await Promise.allSettled([
    ...[400, 600, 700].map((weight) => document.fonts.load(`${weight} 16px ${fonts.sans}`)),
    document.fonts.load(`700 16px ${fonts.mono}`),
  ]);
  const { image, isPainted } = await car;
  const card = isPainted ? words : unpainted(words);

  const plate = showPlate ? card.plate : null;
  // The first time only finds the height.
  const [, scratch] = sizedCanvas(1);
  const { height } = paint(scratch, card, kind, image, plate, fonts);
  const [canvas, ctx] = sizedCanvas(height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, height);
  const { lines } = paint(ctx, card, kind, image, plate, fonts);
  return {
    canvas,
    size: { pixelWidth: canvas.width, pixelHeight: canvas.height, width: WIDTH, height, lines },
  };
}
