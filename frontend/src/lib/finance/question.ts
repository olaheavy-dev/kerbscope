const PLEASE = "(?:please )?";
const ASK = `${PLEASE}(?:(?:can|could|will|would) (?:you|i|we) |i (?:want|need|would like|d like) (?:you )?(?:to )?|help me (?:to )?)?${PLEASE}`;
const WHOSE = "(?:(?:a|an|the|this|that|my|our|your|these) )?";
const PAPER = "(?:offers?|deals?|agreements?|quotes?|quotations?|plans?|contracts?)";
/**
 * The paper, or a kind of agreement that is always the person's own. "Car finance" without a paper can be money that
 * is owed on a car, and "HP" without one is horsepower.
 */
const DEAL = `(?:(?:(?:car |vehicle |dealer |pcp |hp |hire purchase )?finance|hp) ${PAPER}|(?:pcp|hire purchase)(?: (?:finance|${PAPER}|figures|numbers|payments|terms))?|hp (?:finance|payments))`;
const IN_TOTAL = "(?: (?:in total|in all|altogether|overall|all together))?";
const FAIR =
  "(?:(?:a )?(?:good|fair|bad|ok|okay|right|correct|reasonable|any good|worth it)(?: (?:one|deal|offer|value))?)";
const CAR = "(?:(?:(?:the|my|our|this|a) )?(?:car|vehicle|van)|it)";
const PCP_CAR = "(?:(?:the|my|our|this|a) )?(?:pcp|hp|hire purchase) (?:car|vehicle|van)";
const handBack = (car: string) => `(?:hand|give|send) (?:back ${car}|${car} back)(?: early)?`;
const ON_DEAL = ` (?:on|under|with) (?:hp|${WHOSE}${DEAL})`;
const MAY_I = "(?:when |how )?(?:can|could|may|do) i ";
/** Only the person who pays can end it, so "my finance" is clear here without the paper. */
const TO_END = `(?:${WHOSE}${DEAL}|(?:my|our) (?:car |vehicle )?finance)`;

const QUESTIONS = [
  `${WHOSE}(?:new )?${DEAL}(?: (?:check|checker|calculator))?`,
  `${ASK}(?:check|look at|look over|go through|review|read|work out|add up|calculate|understand) ${WHOSE}${DEAL}(?: for me)?`,
  `is ${WHOSE}${DEAL} ${FAIR}`,
  `is (?:this|it|that) (?:a )?(?:good|fair|bad|ok|okay|reasonable) ${DEAL}`,
  `(?:how much|what) (?:will|would|does|do|is) ${WHOSE}${DEAL} (?:really )?cost(?:ing)?(?: me)?${IN_TOTAL}`,
  `what is the (?:total|full|real|true)(?: (?:cost|price|amount|amount payable))? (?:of|on|for|with) ${WHOSE}${DEAL}`,
  `(?:how much|what) (?:will|would|do) (?:i|we) pay${IN_TOTAL}${ON_DEAL}${IN_TOTAL}`,
  `${MAY_I}(?:${handBack(CAR)}${ON_DEAL}|${handBack(PCP_CAR)})(?: early)?`,
  // Not "cancel" or "withdraw": that is another right, for the first 14 days (section 66A of the 1974 Act).
  `${MAY_I}(?:end|leave|stop|get out of|(?:voluntarily )?terminate) ${TO_END}(?: early)?`,
  `(?:i have|i ve|we have|we ve)(?: (?:got|been offered|been given|been quoted))? ${WHOSE}${DEAL}`,
  `(?:the|my|a) (?:dealer|garage|lender|seller) (?:has )?(?:gave|given|offered|sent|quoted) me ${WHOSE}${DEAL}`,
  "(?:what is )?voluntary termination",
].join("|");

const QUESTION = new RegExp(`^(?:(?:hi|hello|hey) )?(?:${QUESTIONS})(?: please)?$`);

/**
 * A question for the finance check, which needs no AI. It must read as one from its first word to its last: "Is there
 * finance on this car?" and "Check car finance" are about money that is owed on the car, and "It is on PCP and it is
 * faulty" is about the person's rights.
 */
export function isFinanceQuestion(text: string): boolean {
  const words = text
    .toLowerCase()
    .replace(/\bwhat['’]?s\b/g, "what is")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return QUESTION.test(words);
}
