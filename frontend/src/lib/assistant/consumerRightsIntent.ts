const RIGHTS_REQUEST =
  /\b(refund\w*|money back|(my|consumer) rights|liable|compensation|sue|court|section 75|s\.75|reject(ing|ed)? (it|(the|this|my|a) (faulty )?(car|vehicle)))\b/;
/** A claim in the car's insurance history has nothing to do with how the car was bought. */
const CLAIM = /\bclaim\b/;
const INSURANCE_HISTORY =
  /\binsurance claim\b|\bclaim (on|in) ((the|its|my) )?((car|vehicle)(['\u2019]s)? )?insurance\b/;
const CLAIM_AGAINST_SOMEONE = /\bclaim\b.*\b(against|from|back)\b/;
const RETURN_REQUEST =
  /\b(return (it|(the|this|my|a) (faulty )?(car|vehicle))|(give|take|hand|send) (it|(the|this|my) car) back)\b/;
const RETEST_OR_RECALL = /\b(retest|recall)\b/;
const LETTER_REQUEST =
  /\b(draft|write|compose|create|prepare|send|need|want)\b.*\b(letter|email|complaint)\b(?! from ((the|my|an) )?(dvla|dvsa|insurer|insurance)\b)|\b(please|me|us|rejection|complaint|formal) (an? )?letter\b(?! codes)|\bletter (to|please|rejecting)\b|\b(write|email|message|reply|complain)( to| about)? ((the|my|a|this) )*(private )?(sellers?|dealers?|dealership|lender|him|her|them)\b/;

/**
 * True when a typed question clearly needs the purchase details, so half-filled ones must be finished
 * first. Any other question goes without them, and the server asks for them if it needs them. Completed
 * details go with every typed question, and the server decides whether to use them.
 */
export function needsCompleteRightsDetails(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    RIGHTS_REQUEST.test(lower) ||
    (CLAIM.test(lower) && (!INSURANCE_HISTORY.test(lower) || CLAIM_AGAINST_SOMEONE.test(lower))) ||
    LETTER_REQUEST.test(lower) ||
    (RETURN_REQUEST.test(lower) && !RETEST_OR_RECALL.test(lower))
  );
}
