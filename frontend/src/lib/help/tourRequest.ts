const PLEASE = "(?:please )?";
const START = "(?:(?:hi|hello|hey|ok|okay|so) )?";
const ASK = `${START}${PLEASE}(?:(?:can|could|would|will) (?:you|i|we) |i(?:'?d| would) like (?:you )?|i want (?:you )?)?${PLEASE}(?:to )?`;
const ME = "(?:me |us )?";
/** Words for Kerbscope itself. A car, a quote or a letter never counts. */
const SITE =
  "(?:kerbscope|(?:the|this|your) (?:site|website|web site|page|home page|homepage|app|chat|tool|service))";

const WALK = `${ASK}(?:show|take|guide|walk) (?:me|us) (?:a)?round(?: here| ${SITE}| again)?`;
const THROUGH = `${ASK}(?:guide|walk|take|talk) (?:me|us) through ${SITE}`;
const TOUR =
  `${ASK}(?:(?:give|show|take|have|get|start|open|see|do) )?${ME}(?:on |for )?` +
  `(?:(?:a|the|your) )?(?:(?:quick|short|little|guided|brief) )*tour(?: (?:of|around|round) (?:here|${SITE}))?(?: again)?`;
/** "What can I do?" is a question about a car, and "what can it do?" can be. So only we, or this site, count. */
const WHAT_CAN =
  `${START}what (?:else )?(?:(?:can|do|could) (?:you(?: guys)?|kerbscope|${SITE})|does ${SITE}|can this)` +
  " (?:actually )?do(?: (?:for|here)(?: (?:me|us))?)?";
const HELP = `${START}(?:what|how) (?:can|could|do) (?:you|${SITE}) help(?: (?:me|us))?(?: with)?`;
const HERE = `${START}what can (?:i|we) (?:do|ask|check)(?: you)? (?:here|on ${SITE}|with ${SITE})`;
const WORKS = `${START}how (?:does|do) (?:${SITE}|you) work`;

const REQUEST = new RegExp(
  `^(?:${[WALK, THROUGH, TOUR, WHAT_CAN, HELP, HERE, WORKS].join("|")})(?: please)?$`,
);

/**
 * A request for the tour, which needs no AI. It must read as one from its first word to its last, because "show me",
 * "do" and "work" are in many questions about cars.
 */
export function isTourRequest(text: string): boolean {
  return REQUEST.test(
    text
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/[^a-z0-9' ]+/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}
