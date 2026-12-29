/**
 * Every word of the tour in the chat and of the hints (#407). Where each fact comes from is in
 * docs/superpowers/plans/2026-12-29-chat-tour.md.
 */

export const TOUR_NAME = "Show me around";

export type TourStepId = "check" | "card" | "quote" | "rights" | "compare";

export interface TourStep {
  id: TourStepId;
  title: string;
  text: string;
  /** The button that opens the real feature. */
  open: string;
  /** The same button when the chat is about a car. */
  openWithCar?: string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: "check",
    title: "Check a car",
    text: "Enter its number plate, and we look up its MOT history, mileage, tax and recalls.",
    open: "Enter a number plate",
    openWithCar: "Check another car",
  },
  {
    id: "card",
    title: "See what we found",
    text: "Our answer comes first, then the last MOT in plain words, and what we did not check.",
    open: "Enter a number plate",
    openWithCar: "Open this car's card",
  },
  {
    id: "quote",
    title: "Check a garage quote",
    text: "We check the total and the VAT, and put each line next to the car's last MOT.",
    open: "Open the quote check",
  },
  {
    id: "rights",
    title: "Know your rights",
    text: "If your car has a fault, see what you can ask the dealer for, and by when.",
    open: "Open the rights check",
  },
  {
    id: "compare",
    title: "Compare two cars",
    text: "See side by side how two cars differ, from the last MOT to the tax.",
    open: "Open the comparison",
  },
];

export type HintKind = "car" | "quote" | "rights" | "compared";

/** Each hint says something that its card does not say. */
export const HINTS: Record<HintKind, string> = {
  car: "Going to see it? The details have a viewing checklist.",
  quote: "No total on the quote? We can work it out.",
  rights: "Have two dates ready: when you got the car, and when you noticed the fault.",
  compared: "Press a car's name to open its own card.",
};
