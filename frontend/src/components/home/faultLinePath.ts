// The line of "Follow one fault" (#375), as numbers. The page measures its cards, and this says where the line
// goes. It only decorates, so when it cannot meet every card cleanly there is no line at all.

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Every place in pixels, from the top left of the page's main part. */
export interface LineBoxes {
  width: number;
  /** The picture's middle is not the brake, so this box is only as wide as the brake. Null without a picture. */
  car: Box | null;
  /** The four headings. */
  title: Box;
  rules: Box;
  ask: Box;
  limits: Box;
  /** The cards that the line meets. */
  slip: Box;
  grades: Box;
  advisory: Box;
  question: Box;
  band: Box;
  checked: Box;
  /** Words and panels that the line must not touch. */
  obstacles: Box[];
}

export interface LinePiece {
  d: string;
  /** Where the piece ends, so that it can appear when a person has read that far. */
  end: { x: number; y: number };
  isInBand: boolean;
}

type Point = readonly [x: number, y: number];

const CORNER = 16;
/** From the words of a phone's headings to the line beside them. */
const RAIL_GAP = 18;
/** From the start of a card, clear of its round corner. */
const INSET = { phone: 40, laptop: 64 };
/** A piece shorter than this looks like a mistake. */
const SHORTEST = 8;
const STROKE = 2.5;

const middle = (a: number, b: number) => (a + b) / 2;
const round = (value: number) => Math.round(value * 100) / 100;

function pathOf(points: readonly Point[]): string {
  const [first, ...others] = points as [Point, ...Point[]];
  let d = `M${round(first[0])} ${round(first[1])}`;
  others.forEach((point, index) => {
    const before = points[index]!;
    const after = others[index + 1];
    if (!after) {
      d += `L${round(point[0])} ${round(point[1])}`;
      return;
    }
    const length = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const radius = Math.min(CORNER, length(before, point) / 2, length(point, after) / 2);
    const towards = (to: Point): Point => {
      const all = length(point, to) || 1;
      return [
        point[0] + ((to[0] - point[0]) / all) * radius,
        point[1] + ((to[1] - point[1]) / all) * radius,
      ];
    };
    const [into, out] = [towards(before), towards(after)];
    d += `L${round(into[0])} ${round(into[1])}Q${round(point[0])} ${round(point[1])} ${round(out[0])} ${round(out[1])}`;
  });
  return d;
}

/** The line, or null when it cannot meet every card or would pass over words. */
export function faultLine(at: LineBoxes): LinePiece[] | null {
  const { car, title, slip, rules, grades, advisory, ask, question, band, limits, checked } = at;
  const isWide = slip.left >= title.right;
  const inset = isWide ? INSET.laptop : INSET.phone;
  const slipX = slip.left + inset;
  const questionX = question.left + inset;
  const advisoryX = advisory.right - RAIL_GAP;
  const checkedX = middle(checked.left, checked.right);
  const carX = car ? middle(car.left, car.right) : 0;

  const pieces: Point[][] = [];
  if (isWide) {
    const aboveGrades = middle(slip.bottom, grades.top);
    const belowGrades = middle(grades.bottom, question.top);
    const inBand = middle(band.top, checked.top);
    if (car)
      pieces.push([
        [carX, car.bottom],
        [carX, slip.top],
      ]);
    pieces.push(
      [
        [slipX, slip.bottom],
        [slipX, aboveGrades],
        [advisoryX, aboveGrades],
        [advisoryX, advisory.top],
      ],
      [
        [advisoryX, advisory.bottom],
        [advisoryX, belowGrades],
        [questionX, belowGrades],
        [questionX, question.top],
      ],
      [
        [questionX, question.bottom],
        [questionX, band.top],
      ],
      [
        [questionX, band.top],
        [questionX, inBand],
        [checkedX, inBand],
        [checkedX, checked.top],
      ],
    );
  } else {
    // One column: the line goes past each heading in the space on its left.
    const rail = title.left - RAIL_GAP;
    const under = (upper: Box, lower: Box) => Math.min(20, (lower.top - upper.bottom) / 2);
    const aboveSlip = middle(title.bottom, slip.top);
    const aboveGrades = middle(rules.bottom, grades.top);
    const aboveQuestion = middle(ask.bottom, question.top);
    const aboveChecked = middle(limits.bottom, checked.top);
    const belowCar = car ? car.bottom + under(car, title) : 0;
    const belowSlip = slip.bottom + under(slip, rules);
    const belowGrades = grades.bottom + under(grades, ask);
    const belowQuestion = question.bottom + under(question, band);
    if (car)
      pieces.push([
        [carX, car.bottom],
        [carX, belowCar],
        [rail, belowCar],
        [rail, aboveSlip],
        [slipX, aboveSlip],
        [slipX, slip.top],
      ]);
    pieces.push(
      [
        [slipX, slip.bottom],
        [slipX, belowSlip],
        [rail, belowSlip],
        [rail, aboveGrades],
        [advisoryX, aboveGrades],
        [advisoryX, advisory.top],
      ],
      [
        [advisoryX, advisory.bottom],
        [advisoryX, belowGrades],
        [rail, belowGrades],
        [rail, aboveQuestion],
        [questionX, aboveQuestion],
        [questionX, question.top],
      ],
      [
        [questionX, question.bottom],
        [questionX, belowQuestion],
        [rail, belowQuestion],
        [rail, band.top],
      ],
      [
        [rail, band.top],
        [rail, aboveChecked],
        [checkedX, aboveChecked],
        [checkedX, checked.top],
      ],
    );
    if (rail < STROKE) return null;
  }

  const meets = (x: number, card: Box) => x > card.left + CORNER && x < card.right - CORNER;
  if (
    (car && isWide && !meets(carX, slip)) ||
    !meets(slipX, slip) ||
    !meets(advisoryX, advisory) ||
    !meets(questionX, question) ||
    !meets(checkedX, checked)
  )
    return null;
  if (!pieces.every((points) => isClear(points, at))) return null;

  return pieces.map((points, index) => {
    const [x, y] = points.at(-1)!;
    return { d: pathOf(points), end: { x, y }, isInBand: index === pieces.length - 1 };
  });
}

/** Goes down all the way, stays on the page, and touches no words. */
function isClear(points: readonly Point[], { width, obstacles }: LineBoxes): boolean {
  return points.slice(1).every(([x, y], index) => {
    const [fromX, fromY] = points[index]!;
    if (x === fromX && y - fromY < SHORTEST) return false;
    const left = Math.min(x, fromX) - STROKE;
    const right = Math.max(x, fromX) + STROKE;
    if (left < 0 || right > width) return false;
    return !obstacles.some(
      (box) => left < box.right && right > box.left && fromY < box.bottom && y > box.top,
    );
  });
}
