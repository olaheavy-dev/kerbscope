const ASK =
  "(?:please )?(?:(?:can|could|may) (?:i|you|we) |i(?:'d| would) like (?:to )?|i want (?:to )?)?(?:please )?";
const MAKE =
  "(?:make|create|show|see|view|open|save|download|print|share|export|get|have|give|send)";
const WHOSE = "(?:(?:me|us) )?(?:(?:a|the|my|this|its) )?";
const THING = "(?:car|van|card|results?|report|summary|page|everything|this|it)";
const FILE = "(?:pdf|picture|image|file)";
const OF_CAR =
  "(?: (?:of|for|about|on) (?:this|the|my|it)(?: (?:car|van))?| (?:of|for) (?=[a-z ]*[0-9])[a-z0-9]{2,4} ?[a-z0-9]{1,3})?";

const NAMES_THE_CARD = new RegExp(
  `^${ASK}(?:${MAKE} ${WHOSE}(?:(?:car|full|whole) )*)?report[- ]?cards?\\b`,
);
const SAVES_THE_CAR = new RegExp(
  `^${ASK}(?:save|download|print|share|export|make|create|get|have|give|send) ${WHOSE}` +
    `(?:${THING}(?:${OF_CAR})(?: (?:as|in|to) (?:an? )?${FILE})?|(?:as )?(?:an? )?${FILE}(?:${OF_CAR}))$`,
);
/** "Get this car" is not about a file. */
const GETS_THE_CAR = new RegExp(
  `^${ASK}(?:make|create|get|have|give|send) ${WHOSE}(?:car|van|this|it|page|everything)(?:${OF_CAR})$`,
);
/** A question about the law or about the card's results needs an answer, not the card. */
const NEEDS_AN_ANSWER =
  /\b(?:rights?|reject\w*|refund\w*|money back|return|claim|sue|why|should|would i|mean\w*|says?|said|worth|safe)\b/;

/**
 * A request for the report card, which needs no AI. It must read as a request from its first word to its last, because
 * "make", "report" and "results" are in many questions that the assistant answers.
 */
export function isReportCardQuestion(text: string): boolean {
  const words = text
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[?!.,]/g, " ")
    .replace(/\bplease\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (NEEDS_AN_ANSWER.test(words) || GETS_THE_CAR.test(words)) return false;
  return NAMES_THE_CARD.test(words) || SAVES_THE_CAR.test(words);
}
