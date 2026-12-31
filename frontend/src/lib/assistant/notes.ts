// The notes under an answer from an official source. The owner approved the words, and each has this one place.

export const NOT_ADVICE = "General information, not legal advice.";

/**
 * Where in the UK a source applies, as the `where` lines in backend/data/rag-seed. The API sends the line with its link,
 * and a saved answer keeps only the words, so the page finds the link here. savedWords.test.ts compares the two.
 */
export const WHERE_IN_UK = [
  "These rules are for England, Scotland and Wales. [Northern Ireland has different MOT rules.](https://www.nidirect.gov.uk/articles/after-mot-vehicle-test)",
  "In Northern Ireland, ask [Consumerline](https://www.economy-ni.gov.uk/articles/consumerline-know-your-rights).",
  "These rules cover the whole UK, but not a car from a private seller. On hire purchase or PCP, the finance company is responsible for the car's quality, so write to the finance company and to the dealer.",
];

/** The name of a source. "UK-VED-V149" and "PLAYBOOK-01" are our own numbers. "MOT 5.2.3" is on the official page too. */
export const sourceName = (title: string, ref: string) =>
  /^(UK|PLAYBOOK)-/.test(ref) ? title : `${title} (${ref})`;

/** A Markdown link: its words, and its address. */
export const MARKDOWN_LINK = /\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g;
