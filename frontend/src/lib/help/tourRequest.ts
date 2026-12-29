const PLEASE = "(?:please )?";
const START = "(?:(?:hi|hello|hey|ok|okay|so) )?";
const ASK = `${START}${PLEASE}(?:(?:can|could|would|will) (?:you|i|we) |i(?:'?d| would) like (?:you )?|(?:i|we) (?:want|need) (?:you )?|let me |let us )?${PLEASE}(?:to )?`;
const ME = "(?:me |us )?";
/**
 * Words for Kerbscope itself. A word stays out when it can also be about a car: "the service", "a check", "the tool".
 * "The app" can be the car's own app, and "the page" can be in its logbook, so those two need "this" or "your".
 */
const SITE =
  "(?:kerbscope|(?:the|this|your) (?:site|website|web site|home page|homepage|chat)|(?:this|your) (?:app|page))";
const TELL = `${ASK}(?:show|tell) (?:me|us)`;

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
const HERE = `${START}what can (?:i|we) (?:ask you|(?:do|ask|check)(?: you)? (?:here|on ${SITE}|with ${SITE}))`;
const WORKS = `${START}how (?:does|do) (?:${SITE}|you) work`;
const USE = `${START}(?:how (?:do|can) (?:i|we)|how to) use ${SITE}`;
const WHAT_IS = `${START}what is ${SITE}(?: (?:for|about))?`;
const TELL_HOW = `${TELL} (?:how (?:${SITE} works|you work|to use ${SITE})|what (?:(?:you|${SITE}) (?:can )?do|${SITE} does))`;

/** What people often type for a word above. Each one is a whole word, and none is a word about a car. */
const SPELLINGS: Record<string, string> = {
  ...spelled("around", "arround", "arond", "aroud", "aroun", "aruond", "aronud"),
  ...spelled("show", "shwo", "sho", "hsow"),
  ...spelled("tour", "tuor", "toor", "tourr"),
  ...spelled("what", "wat", "waht", "whta", "wot"),
  ...spelled("what is", "what's", "whats", "wats"),
  ...spelled("let us", "let's", "lets"),
  ...spelled("you", "u", "yuo", "yu"),
  ...spelled("your", "ur"),
  ...spelled("can", "cna"),
  ...spelled("please", "pls", "plz"),
  ...spelled("website", "webiste", "wesbite", "websit"),
  ...spelled("kerbscope", "kerbscop", "kerbscpoe", "kerbsope", "curbscope"),
};
function spelled(word: string, ...typed: string[]): Record<string, string> {
  return Object.fromEntries(typed.map((each) => [each, word]));
}

const REQUEST = new RegExp(
  `^(?:${[WALK, THROUGH, TOUR, WHAT_CAN, HELP, HERE, WORKS, USE, WHAT_IS, TELL_HOW].join("|")})(?: please)?$`,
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
      .trim()
      .split(/\s+/)
      .map((word) => SPELLINGS[word] ?? word)
      .join(" "),
  );
}
