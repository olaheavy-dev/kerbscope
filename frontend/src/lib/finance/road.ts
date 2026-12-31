import type { FinanceReport } from "./financeForm";

// Where the parts of the agreement and their signs stand in the drawing of the finance card (#551). These are places in
// a picture: no figure on the page comes from here.

/** In px. The road is this narrow on a phone of 320 px with letters twice as large. */
export const NARROWEST_ROAD = 180;
export const SIGN_WIDTH = 32;
/** The least room between two signs. */
export const SIGN_GAP = 4;
export const POST_WIDTH = 3;

export type PartName = "deposit" | "monthly" | "end";

/** Every length and place is a percentage of the road. */
export interface RoadPart {
  name: PartName;
  from: number;
  share: number;
  /** The middle of its sign, or null when it has none. */
  signAt: number | null;
  isOnlyAFee: boolean;
}

const percent = (px: number) => (px / NARROWEST_ROAD) * 100;
const APART = percent(SIGN_WIDTH + SIGN_GAP);
const HALF_POST = percent(POST_WIDTH) / 2;

type Place = Pick<RoadPart, "from" | "share">;

/**
 * The places of the signs, each as near the middle of its part as the others allow, with its post on its own part.
 * Null when there is no room for all of them.
 */
function placesFor(parts: readonly Place[]): number[] | null {
  // The last place of each sign that leaves room for those after it.
  const last: number[] = [];
  for (let index = parts.length - 1; index >= 0; index--) {
    const { from, share } = parts[index]!;
    last[index] = Math.min(from + share - HALF_POST, (last[index + 1] ?? Infinity) - APART);
  }
  const places: number[] = [];
  for (const [index, { from, share }] of parts.entries()) {
    const first = Math.max(from + HALF_POST, (places[index - 1] ?? -Infinity) + APART);
    if (first > last[index]!) return null;
    places.push(Math.min(Math.max(from + share / 2, first), last[index]!));
  }
  return places;
}

/** The parts of the total in the order that they are paid, and how much of the road is paid. */
export function layRoad(report: FinanceReport): { parts: RoadPart[]; paid: number } {
  const total = Number(report.totalPayableGbp);
  if (!(total > 0)) return { parts: [], paid: 0 };

  const balloon = Number(report.balloonPaymentGbp);
  const amounts: [PartName, number][] = [
    ["deposit", Number(report.depositWithContributionGbp)],
    ["monthly", Number(report.totalMonthlyPaymentsGbp)],
    ["end", balloon + Number(report.feeAtEndGbp)],
  ];
  let from = 0;
  const parts: RoadPart[] = [];
  for (const [name, amount] of amounts) {
    if (amount <= 0) continue;
    const share = (amount / total) * 100;
    parts.push({ name, from, share, signAt: null, isOnlyAFee: name === "end" && balloon <= 0 });
    from += share;
  }

  let signed = parts.filter(({ share }) => share >= 2 * HALF_POST);
  let places = placesFor(signed);
  while (!places) {
    const shortest = signed.reduce((least, part) => (part.share < least.share ? part : least));
    signed = signed.filter((part) => part !== shortest);
    places = placesFor(signed);
  }
  signed.forEach((part, index) => (part.signAt = places[index]!));

  const paid = (Number(report.earlyEnd.paidSoFarGbp) / total) * 100;
  return { parts, paid: Math.min(100, Math.max(0, paid)) };
}
