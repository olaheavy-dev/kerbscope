/** What a link to the credits says in the chat. */
export const CREDITS_SAYS = "Show me the credits";

const ASK =
  "(?:please )?(?:(?:can|could) (?:you|i) )?(?:please )?(?:(?:show|tell|see|open|view)(?: me)? )?";
const WHOSE = "(?:(?:the|these|your|those|this) )?";
const ON_SITE = "(?: (?:on|in) (?:this|the|your) (?:site|website|page|app|chat|kerbscope))?";
const PICTURE = "(?:pictures?|images?|photos?|illustrations?|drawings?|artwork)";
/** "Model" alone can be the model of a car, so it needs "3D". */
const ART = `(?:(?:car )?${PICTURE}|3d (?:cars?|models?|pictures?)(?: of (?:the|a) cars?)?|icons?|fonts?)`;
const RECORDS =
  "(?:(?:car|mot|vehicle|dvla|dvsa|tax) )*(?:data|records|information)(?: about (?:the|my|this) car)?";

const CREDITS_QUESTIONS = [
  `(?:${WHOSE}(?:(?:car|picture|image|photo|font|icon|site) )?credits)`,
  `who (?:made|makes|drew|created|designed|took) ${WHOSE}${ART}`,
  `who (?:are|is) ${WHOSE}${ART} (?:by|from)`,
  "who (?:is|was) the (?:artist|illustrator|designer)",
  `where (?:do|does|did|are|is) ${WHOSE}(?:${ART}|${RECORDS})(?: come)? from`,
  `where (?:do|did) you get ${WHOSE}(?:${ART}|${RECORDS})(?: from)?`,
  `(?:are|were|is|was) ${WHOSE}${ART} (?:real|(?:(?:made|generated|created|drawn) (?:by|with|using) )?(?:an )?ai(?: generated| made)?)`,
  `did (?:an )?ai (?:make|draw|create|generate) ${WHOSE}${ART}`,
  "(?:what|which) fonts? (?:is this|are these|do you use|does this (?:site|page) use)",
  `(?:what|which) (?:licen[cs]e|licen[cs]es) (?:are|is|do) ${WHOSE}${ART} (?:under|have)`,
].join("|");

const CREDITS_QUESTION = new RegExp(`^${ASK}(?:${CREDITS_QUESTIONS})${ON_SITE}$`);

/**
 * A question about who made the pictures and where the records come from, which needs no AI. It must read as one from
 * its first word to its last: "Who made this car?" and "Can I buy it on credit?" are for the rest of the chat.
 */
export function isCreditsQuestion(text: string): boolean {
  const words = text
    .toLowerCase()
    .replace(/[?!.,-]/g, " ")
    .replace(/\bplease\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return CREDITS_QUESTION.test(words);
}
