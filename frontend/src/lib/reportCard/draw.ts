import {
  dropsLast,
  NOT_CHECKED_TEXT,
  STATUS_WORDS,
  type CardRow,
  type CardStatus,
  type ReportCard,
} from "@/lib/reportCard/card";
import type { CardPicture, TextLine } from "@/lib/reportCard/pdf";
import type { AnswerTone } from "@/lib/vehicles/buyerAnswer";

// Draws the card in the browser, so the car's details never leave the device to make the picture.
// It is always light, because people print it and send it to others. The colours are the light ones
// in src/styles/tokens.css. A canvas cannot read Tailwind classes.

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
const TONE: Record<AnswerTone, { colour: string; panel: string }> = {
  clear: { colour: GREEN, panel: "#e6f4ec" },
  attention: { colour: AMBER, panel: "#fdf3e3" },
  warning: { colour: RED, panel: "#fdeceb" },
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
const LOGO_BEAM = "M29.8 4.2L33.8 7.6L26.5 31.2H4.8L29.8 4.2Z";
const LOGO_CAR =
  "M6.8 23.2L10.6 18.2C11.4 17.1 12.7 16.5 14.1 16.5H22.2C23.5 16.5 24.7 17.1 25.6 18.1L28.4 21.2H31.2C32.4 21.2 33.4 22.2 33.4 23.4V25.8C33.4 26.5 32.8 27 32.1 27H30.5C30.1 25 28.4 23.5 26.3 23.5C24.2 23.5 22.5 25 22.1 27H16.2C15.8 25 14.1 23.5 12 23.5C9.9 23.5 8.2 25 7.8 27H6.5C5.8 27 5.3 26.5 5.3 25.8V24.2C5.3 23.7 5.6 23.3 6.1 23.2H6.8ZM13.9 18.9L11.7 21.6H23.2L21.1 18.9H13.9Z";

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

/** Draws everything, and gives back the height it needed and the words it wrote. */
function paint(
  ctx: CanvasRenderingContext2D,
  card: ReportCard,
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
  /** One line. "y" is where the letters stand. */
  const write = (text: string, x: number, y: number, style: TextStyle) => {
    const width = widthOf(text, style);
    const start =
      style.align === "right" ? x - width : style.align === "center" ? x - width / 2 : x;
    ctx.fillStyle = style.colour ?? INK;
    ctx.fillText(text, start, y);
    lines.push({ text, x: start, y, size: style.size });
  };
  /** Many lines from a top edge. Gives back the bottom edge. */
  const paragraph = (text: string, x: number, top: number, width: number, style: TextStyle) => {
    const step = style.size * 1.4;
    const wrapped = wrap(text, width, (part) => widthOf(part, style));
    wrapped.forEach((line, index) => write(line, x, top + index * step + style.size * 1.05, style));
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
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
    if (ring) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffffff";
      if (ring === "dashed") ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    write(String(number), x, y + 4.5, {
      size: 12.5,
      weight: 700,
      colour: "#ffffff",
      align: "center",
    });
  };

  // The name of the site, and the day.
  let y = PAD;
  ctx.save();
  ctx.translate(PAD, y - 2);
  ctx.scale(30 / 38, 30 / 38);
  panel(1, 1, 36, 34, 8, LOGO_BADGE_COLOUR);
  ctx.fillStyle = LOGO_BEAM_COLOUR;
  ctx.fill(new Path2D(LOGO_BEAM));
  ctx.fillStyle = LOGO_CAR_COLOUR;
  ctx.fill(new Path2D(LOGO_CAR), "evenodd");
  for (const x of [12, 26.3]) {
    ctx.beginPath();
    ctx.arc(x, 27.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  write("Kerbscope car report card", PAD + 40, y + 19, { size: 18, weight: 700 });
  write(`Checked on ${card.checkedOn}`, WIDTH - PAD, y + 18, {
    size: 14,
    colour: SOFT,
    align: "right",
  });
  y += 46;

  // The car on the left. Its name and the answer on the right.
  const top = y;
  const pictureWidth = 320;
  const inset = 16;
  const shownWidth = pictureWidth - inset * 2;
  const shownHeight = (shownWidth * card.picture.height) / card.picture.width;
  const caption = { size: 12, colour: SOFT };
  const captionLines = wrap(card.caption, shownWidth, (part) => widthOf(part, caption)).length;
  const panelHeight = inset + shownHeight + 10 + captionLines * 12 * 1.4 + 12;
  panel(PAD, top, pictureWidth, panelHeight, 14, "#e9edf3");
  ctx.drawImage(image, PAD + inset, top + inset, shownWidth, shownHeight);
  const onCar = (x: number, across: number) => PAD + inset + (x / 100) * across;
  const downCar = (value: number) => top + inset + (value / 100) * shownHeight;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  for (const pin of card.pins) {
    ctx.beginPath();
    ctx.moveTo(onCar(pin.partX, shownWidth), downCar(pin.partY));
    ctx.lineTo(onCar(pin.x, shownWidth), downCar(pin.y));
    ctx.stroke();
  }
  for (const pin of card.pins)
    badge(
      pin.number,
      onCar(pin.x, shownWidth),
      downCar(pin.y),
      12,
      pin.hidden ? "dashed" : "solid",
    );
  paragraph(card.caption, PAD + inset, top + inset + shownHeight + 10, shownWidth, caption);

  const right = PAD + pictureWidth + 24;
  const rightWidth = WIDTH - PAD - right;
  let side = paragraph(card.name, right, top, rightWidth, { size: 25, weight: 700 });
  if (card.details) {
    side = paragraph(card.details, right, side + 2, rightWidth, { size: 15, colour: SOFT });
  }
  if (plate) {
    const style = { size: 18, weight: 700, font: fonts.mono, colour: "#111827" } as const;
    const width = widthOf(plate, style) + 54;
    panel(right, side + 10, width, 34, 6, "#f5b800");
    // Only the left corners of the blue part are round, so yellow covers its right edge.
    panel(right, side + 10, 40, 34, 6, PLATE_BLUE);
    ctx.fillStyle = "#f5b800";
    ctx.fillRect(right + 32, side + 10, 9, 34);
    write("UK", right + 16, side + 31, {
      size: 12,
      weight: 700,
      colour: "#ffffff",
      align: "center",
    });
    write(plate, right + 43, side + 33.5, style);
    side += 44;
  }
  side += 16;
  const answer = { size: 19, weight: 700 } as const;
  const answerWidth = rightWidth - 62;
  const answerLines = wrap(card.headline, answerWidth, (part) => widthOf(part, answer)).length;
  const answerHeight = answerLines * 19 * 1.4 + 26;
  panel(right, side, rightWidth, answerHeight, 14, TONE[card.tone].panel);
  icon(
    [SHIELD, card.tone === "clear" ? TICK : ALERT],
    right + 13,
    side + 13,
    27,
    TONE[card.tone].colour,
  );
  paragraph(card.headline, right + 50, side + 13, answerWidth, answer);
  y = Math.max(top + panelHeight, side + answerHeight) + 10;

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
  y = paragraph(card.source, PAD, y + noteHeight + 14, INNER, { size: 12, colour: SOFT });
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

export interface DrawnCard {
  canvas: HTMLCanvasElement;
  size: Omit<CardPicture, "jpeg">;
}

/** Draws the card. The plate is in it only when the person chose to show it. */
export async function drawCard(card: ReportCard, showPlate: boolean): Promise<DrawnCard> {
  const page = getComputedStyle(document.documentElement);
  const fonts: Fonts = {
    sans: page.getPropertyValue("--font-onest").trim() || "sans-serif",
    mono: page.getPropertyValue("--font-jetbrains-mono").trim() || "monospace",
  };
  const image = new Image();
  image.src = card.picture.src;
  // The font list ends with a stand-in that uses the device's own Arial. Without Arial, as on many
  // Android phones, its load fails. The canvas then uses the next font, so that is no problem.
  await Promise.allSettled([
    ...[400, 600, 700].map((weight) => document.fonts.load(`${weight} 16px ${fonts.sans}`)),
    document.fonts.load(`700 16px ${fonts.mono}`),
  ]);
  await image.decode();

  const plate = showPlate ? card.plate : null;
  // The first time only finds the height.
  const [, scratch] = sizedCanvas(1);
  const { height } = paint(scratch, card, image, plate, fonts);
  const [canvas, ctx] = sizedCanvas(height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, height);
  const { lines } = paint(ctx, card, image, plate, fonts);
  return {
    canvas,
    size: { pixelWidth: canvas.width, pixelHeight: canvas.height, width: WIDTH, height, lines },
  };
}
