const PLEASE = "(?:please )?";
const ASK = `${PLEASE}(?:(?:can|could|will|would) (?:you|i|we) |i (?:want|need|would like|d like) (?:you )?(?:to )?|help me (?:to )?)?${PLEASE}`;
const WHOSE = "(?:(?:a|an|the|this|that|my|our|your|these) )?";
const KIND = "(?:pcp|hire purchase|(?:car |vehicle |pcp |hp |hire purchase |dealer )?finance)";
const PAPER =
  "(?:offers?|deals?|agreements?|quotes?|quotations?|plans?|contracts?|figures|numbers|payments|terms)";
/** "Finance" alone can be money that is owed on a car, and "HP" alone is horsepower. */
const DEAL = `(?:(?:${KIND}|hp) ${PAPER}|pcp|hire purchase|car finance|pcp finance|hp finance)`;
const IN_TOTAL = "(?: (?:in total|in all|altogether|overall|all together))?";
const FAIR =
  "(?:(?:a )?(?:good|fair|bad|ok|okay|right|correct|reasonable|any good|worth it)(?: (?:one|deal|offer|value))?)";
const CAR = "(?:(?:the|my|this|a|it) ?)?(?:car|vehicle|van|it)?";
const ON_DEAL = ` (?:on|under|with) ${WHOSE}${DEAL}`;
const HAND_BACK = `(?:hand|give|send) (?:back ${CAR}|${CAR} back)`;
const MAY_I = "(?:when |how )?(?:can|could|may|do) i ";

const QUESTIONS = [
  `(?:${WHOSE}(?:new )?${DEAL}|(?:pcp|hp|hire purchase|(?:car )?finance) (?:check|checker|calculator))`,
  `${ASK}(?:check|look at|look over|go through|review|read|work out|add up|calculate|understand) ${WHOSE}${DEAL}(?: for me)?`,
  `is ${WHOSE}${DEAL} ${FAIR}`,
  `is (?:this|it|that) (?:a )?(?:good|fair|bad|ok|okay|reasonable) ${DEAL}`,
  `(?:how much|what) (?:will|would|does|do|is) ${WHOSE}${DEAL} (?:really )?cost(?:ing)?(?: me)?${IN_TOTAL}`,
  `what is the (?:total|full|real|true)(?: (?:cost|price|amount|amount payable))? (?:of|on|for|with) ${WHOSE}${DEAL}`,
  `${MAY_I}${HAND_BACK}(?: early)?${ON_DEAL}(?: early)?`,
  `${MAY_I}(?:end|cancel|leave|stop|get out of|terminate) ${WHOSE}${DEAL}(?: early)?`,
  `(?:i have|i ve|we have|we ve)(?: (?:got|been offered|been given|been quoted))? ${WHOSE}${DEAL}`,
  `(?:the|my|a) (?:dealer|garage|lender|seller) (?:has )?(?:gave|given|offered|sent|quoted) me ${WHOSE}${DEAL}`,
  "(?:what is )?voluntary termination",
].join("|");

const QUESTION = new RegExp(`^(?:(?:hi|hello|hey) )?(?:${QUESTIONS})(?: please)?$`);

/**
 * A question for the finance check, which needs no AI. It must read as one from its first word to its last: "Is there
 * finance on this car?" is about somebody else's debt, and "It is on PCP and it is faulty" about the person's rights.
 */
export function isFinanceQuestion(text: string): boolean {
  const words = text
    .toLowerCase()
    .replace(/\bwhat['’]?s\b/g, "what is")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return QUESTION.test(words);
}
