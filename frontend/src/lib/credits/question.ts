/** What a link to the credits says in the chat. */
export const CREDITS_SAYS = "Show me the credits";

const ASK = [
  "(?:please )?",
  "(?:(?:can|could|may) (?:you|i|we) (?:please )?|i (?:want|would like|d like) (?:to )?)?",
  "(?:(?:show|tell|give|see|open|view|read|find|know|have)(?: me| us)? )?",
].join("");
const WHOSE = "(?:(?:the|these|your|those|this) )?";
const ON_SITE = / (?:on|in) (?:this|the|your) (?:site|website|page|app|chat)\b/;
const PICTURE = "(?:pictures?|images?|photos?|illustrations?|drawings?|artwork)";
/** Not "of the car" or "of the damage": those can be a seller's own photos. */
const OF_CARS = "(?: of (?:(?:the|your) )?cars)?";
/** "Model" alone can be the model of a car, so it needs "3D". */
const ART = `(?:(?:car )?${PICTURE}${OF_CARS}|3d (?:cars?|models?|pictures?)(?: of (?:(?:the|a|your) )?cars?)?|icons?|fonts?)`;
const RECORDS =
  "(?:(?:car|mot|vehicle|dvla|dvsa|tax) )*(?:data|records|information)(?: about (?:the|my|this) car)?";
const OF_ART = `(?:(?:car )?${PICTURE}|icon|font)`;
/** "Credit" and "car credits" can be about money, so one credit needs a picture beside it. */
const CREDITS = `(?:(?:${OF_ART} |site )?credits(?: and sources| page)?|${OF_ART} (?:credit|sources?))`;
const PERSON = "(?:artist|illustrator|designer)";
const MADE = "(?:made|created|drawn|generated)";

const CREDITS_QUESTIONS = [
  `(?:(?:what|where) (?:is|are) |where (?:can|do) i (?:find|see) )?${WHOSE}${CREDITS}`,
  `who (?:made|makes|drew|created|designed|took) ${WHOSE}${ART}`,
  `who (?:are|is) ${WHOSE}${ART} (?:by|from)`,
  // A bare "designer" can be the designer of a car.
  "who (?:is|was) the (?:artist|illustrator)",
  `who (?:is|was) the ${PERSON} (?:of|behind) ${WHOSE}${ART}`,
  `where (?:do|does|did|are|is) ${WHOSE}(?:${ART}|${RECORDS})(?: come)? from`,
  `where (?:do|did) you get ${WHOSE}(?:${ART}|${RECORDS})(?: from)?`,
  `(?:are|were|is|was) ${WHOSE}${ART} (?:real|(?:${MADE} (?:by|with|using) )?(?:an )?ai(?: ${MADE})?)`,
  `did (?:you|kerbscope|(?:an )?ai) (?:make|draw|create|design|generate) ${WHOSE}${ART}`,
  `(?:what|which) (?:${OF_ART}s?|sources) do you use`,
  "what are your sources",
  "(?:what|which) (?:fonts? (?:is this|are these|does this (?:site|page) use)|is the font)",
  `(?:what|which) licen[cs]es? (?:are|is|do) ${WHOSE}${ART} (?:under|have)`,
].join("|");

const CREDITS_QUESTION = new RegExp(`^${ASK}(?:${CREDITS_QUESTIONS})$`);

/**
 * A question about who made the pictures and where the records come from, which needs no AI. It must read as one from
 * its first word to its last: "Who made this car?" and "Can I buy it on credit?" are for the rest of the chat.
 */
export function isCreditsQuestion(text: string): boolean {
  const words = text
    .toLowerCase()
    .replace(/[?!.,'’-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/ please$/, "")
    // "On this site" can stand in the middle: "Where do the pictures on this site come from?"
    .replace(ON_SITE, "");
  return CREDITS_QUESTION.test(words);
}
