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
  "reject",
  "section 75",
  "s.75",
  "pcp",
  "hp finance",
  "private sale",
  "private seller",
  "warranty",
  "warranties",
];

// Mirrors the private sale question in KerbsideAgentRouter.Route, so a chosen seller type is not lost.
const PRIVATE_SALE = /\bprivate(ly)?\b/;
const HISTORY_CHECK = /\b(mot|mileage|odometer|history|ulez)\b/;

/**
 * True when a typed question should carry the purchase dates and seller type to the agents.
 * Matches parts of words, so "refund" also covers "refunds".
 */
export function isConsumerRightsOrAdvocacyPrompt(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    CRA_INTENT_KEYWORDS.some((keyword) => lower.includes(keyword)) ||
    (PRIVATE_SALE.test(lower) && !HISTORY_CHECK.test(lower))
  );
}
