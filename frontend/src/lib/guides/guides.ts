/** The guides that exist. The list page shows these and no others, so a new guide joins with its page. */
export const MOT_RESULTS_GUIDE = {
  path: "/guides/what-each-mot-result-means",
  title: "What each MOT result means",
  text: "Dangerous, Major, Minor and advisory: which ones fail, and when you can still drive.",
} as const;

export const MOT_HISTORY_GUIDE = {
  path: "/guides/how-to-read-a-used-cars-mot-history",
  title: "How to read a used car's MOT history",
  text: "What should worry you in a car's past, and what an MOT cannot tell you.",
} as const;

export const VIEWING_GUIDE = {
  path: "/guides/what-to-check-when-you-view-a-used-car",
  title: "What to check when you view a used car",
  text: "A short checklist for before you go, at the car, on the drive and before you pay.",
} as const;

export const RETURN_GUIDE = {
  path: "/guides/can-i-return-a-faulty-car",
  title: "Can I return a faulty car?",
  text: "What you can ask a dealer for in the first 30 days, up to 6 months, and after that.",
} as const;

export const GARAGE_BILL_GUIDE = {
  path: "/guides/is-my-garage-bill-right",
  title: "Is my garage bill right?",
  text: "How to check the total, the VAT and the reason for each job before you say yes.",
} as const;

export interface Guide {
  path: string;
  title: string;
  text: string;
}

/** In the order that a person needs them: read the record, go to see the car, then own it. */
export const GUIDE_GROUPS = [
  { title: "Before you buy", guides: [MOT_RESULTS_GUIDE, MOT_HISTORY_GUIDE, VIEWING_GUIDE] },
  { title: "After you buy", guides: [RETURN_GUIDE, GARAGE_BILL_GUIDE] },
] as const;

export const GUIDES: readonly Guide[] = GUIDE_GROUPS.flatMap(({ guides }) => [...guides]);

export const GUIDES_PAGE = {
  path: "/guides",
  title: "Guides for car buyers and owners",
  text: "Short answers in plain words. Each fact links to its official source.",
} as const;
