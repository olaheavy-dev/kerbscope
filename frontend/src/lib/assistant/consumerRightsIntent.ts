const CRA_INTENT_KEYWORDS = [
  // Mirrors KerbsideAgentRouter.AdvocacyKeywords
  "draft",
  "letter",
  "draft an email",
  "write an email",
  "send an email",
  "send this email",
  "send the email",
  "email the dealer",
  "template",
  "ombudsman",
  "escalate",
  "escalating",
  "escalation",
  "formal rejection",
  "send to dealer",
  "contact the dealer",
  "complaint",
  // Mirrors KerbsideAgentRouter.ConsumerRightsKeywords
  "consumer rights",
  "cra 2015",
  "short-term right to reject",
  "short term right to reject",
  "30 days",
  "six months",
  "6 months",
  "refund",
  "reject the car",
  "rejected the car",
  "rejecting the car",
  "section 75",
  "s.75",
  "pcp",
  "hp finance",
  "private sale",
  "private seller",
  "warranty",
  "warranties",
];

// Mirror the three letter patterns in KerbsideAgentRouter: a question about the letters on a plate, or a
// letter from the DVSA or DVLA, is not a request for a letter.
export const LETTER_TOPIC = /\b(?:plates?|registrations?|regs?|dvsa|dvla)\b/;
export const LETTER_QUESTION =
  /\b(?:what|which|why|how many|means?|explain|starts? with|(?:do|does) (?:the )?(?:dvsa|dvla)|(?:got|had|received|sent me) (?:a|an|the|this|another) letter)\b/;
export const LETTER_REQUEST =
  /\b(?:write|writing|draft\w*|compose|reply|respond|complain\w*|templates?|(?:rejection|refund|formal) letter|letter before action|(?:need|want) (?:a|an|another) letter|letters? (?:to|for) (?:(?:the|my|a|an) )?(?:dealer\w*|garage|seller|mechanic|lender|finance|insurer|dvsa|dvla))\b/;

// Mirrors KerbsideAgentRouter.RejectionKeywords: rights words only when nothing else is asked about.
const REJECTION_KEYWORDS = ["reject", "rejecting", "faulty car", "faulty vehicle"];
const FAULT_CODE = /\b[pbcu]\d{4}\b/;

// Mirrors the private sale question in KerbsideAgentRouter.Route and SellerCheck, so a chosen seller
// type is not lost.
const PRIVATE_SALE =
  /\bprivately\b|(?<!\bin\s+)\bprivate\b(?!\s+(plates?|number|reg|registration|hire|parking|car\s+park|road|drive|driveway|land|message|garage|mechanic|invoice|owners?)\b)|\bin\s+private\s+(sales?|sellers?)\b|\b(from|by|to)\s+((a|an|the|my|its|their)\s+)?private\s+owners?\b|\bprivate\s+owners?\s+(who\s+)?(sold|sells|selling)\b/;
const HISTORY_OR_QUOTE_CHECK =
  /\b(mot|mileage|odometer|history|ulez|quotes?|quoted|invoices?|estimates?|vat|repair bill|overcharge|overcharged|overcharging|upsell|upselling|upsold)\b/;
const REMEDY =
  /\b(money back|liable|my rights|return it|return the car|claim|sue|court|compensation)\b/;

/**
 * True when a typed question should carry the purchase dates and seller type to the agents.
 * Matches parts of words, so "refund" also covers "refunds".
 */
export function isConsumerRightsOrAdvocacyPrompt(message: string): boolean {
  const lower = message.toLowerCase();
  const asksForRemedy = REMEDY.test(lower);
  const otherTopic = HISTORY_OR_QUOTE_CHECK.test(lower);
  const asksAboutLetters =
    LETTER_TOPIC.test(lower) && LETTER_QUESTION.test(lower) && !LETTER_REQUEST.test(lower);
  const asked = asksAboutLetters ? lower.replace(/\bletter\w*/g, " ") : lower;
  return (
    CRA_INTENT_KEYWORDS.some((keyword) => asked.includes(keyword)) ||
    (PRIVATE_SALE.test(lower.replaceAll("-", " ")) && (!otherTopic || asksForRemedy)) ||
    (REJECTION_KEYWORDS.some((keyword) => lower.includes(keyword)) &&
      ((!otherTopic && !FAULT_CODE.test(lower)) || asksForRemedy))
  );
}

const OTHER_TOPIC =
  /\b(mot|mileage|miles|odometer|history|ulez|tax|obd|[pbcu]\d{4}|quotes?|invoices?|vat|estimates?|overcharg\w*)\b/;

/**
 * Decides whether to send the rights details for a typed question. Once someone has started filling
 * them in, their choice goes with every question except a plain history, fault code or quote check.
 */
export function shouldSendRightsDetails(message: string, detailsStarted: boolean): boolean {
  if (isConsumerRightsOrAdvocacyPrompt(message)) return true;
  const lower = message.toLowerCase();
  return detailsStarted && (REMEDY.test(lower) || !OTHER_TOPIC.test(lower));
}
