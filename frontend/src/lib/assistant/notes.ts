// The notes under an answer from an official source. The owner approved the words, and each has this one place.

export const NOT_ADVICE = "General information, not legal advice.";

/**
 * Where in the UK a source applies, as the `where` lines in backend/data/rag-seed. The API sends the line with its link,
 * and a saved answer keeps only the words, so the page finds the link here. savedWords.test.ts compares the two.
 */
export const WHERE_IN_UK = [
  "These rules are for England, Scotland and Wales. [Northern Ireland has different MOT rules.](https://www.nidirect.gov.uk/articles/after-mot-vehicle-test)",
];

/** A Markdown link: its words, and its address. */
export const MARKDOWN_LINK = /\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g;
