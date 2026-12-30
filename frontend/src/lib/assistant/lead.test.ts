import { splitLead } from "./lead";

// Many answers made from parts that are easy to cut in the wrong place. We know where each sentence ends, because
// each is one part.
const CLEAN = [
  "You can ask the dealer for a free repair within six months of the day that you got the car.",
  "A dealer must sell a car that is of satisfactory quality, as the Consumer Rights Act 2015 says.",
  "The MOT on 3 March 2025 found a leaking brake hose, which a garage has to repair before the next test.",
  "Is the car still inside the first 30 days, and do you want to return it to the dealer for a refund?",
];
const TRICKY = [
  "Under s.75 a card company can share the responsibility for a price from £100.01 to £30,000.",
  "The repair cost £1.50 more than the total of 12.5 hours on the quote that the garage wrote.",
  "Some faults, e.g. Rust near a mounting, can come back after a repair that is not done well.",
  "See No. 5 on the list, or ask Mr. Smith at the garage what the words on the old quote mean.",
  "The dealer said “It is fine. Drive it.” and then sold the car on the same day to somebody.",
  "The limit (see gov.uk. It can change.) is the one that was there on the day that you asked.",
  "The work took approx. Two days, etc. Nobody wrote down which parts the garage had replaced.",
  "1. Brakes",
  "- a new tyre",
  "What to ask the dealer:",
];
const NEXT = [
  "Keep the messages.",
  "Ask for it in writing.",
  "- first the brakes\n- then the tyres",
];
const words = (text: string) => text.split(/\s+/).filter(Boolean);

function* made() {
  const all = [...CLEAN, ...TRICKY];
  for (const first of all)
    for (const second of [...all, ...NEXT])
      for (const third of ["", ...NEXT, CLEAN[1]!])
        for (const gap of [" ", "\n", "\n\n"])
          yield { first, text: [first, second, third].filter(Boolean).join(gap), gap };
}

describe("the first sentence of an answer", () => {
  it("is cut only where a sentence ends, and no word is lost or moved", () => {
    let cut = 0;
    let count = 0;
    for (const { first, text } of made()) {
      count++;
      const { lead, rest } = splitLead(text);
      expect(words(`${lead} ${rest}`)).toEqual(words(text));
      if (!lead || !rest) continue;
      cut++;
      expect(lead).toBe(first);
    }
    expect(count).toBeGreaterThan(1_500);
    expect(cut).toBeGreaterThan(300);
  });

  it("is found in every plain answer", () => {
    for (const first of CLEAN)
      for (const gap of [" ", "\n"])
        expect(splitLead(`${first}${gap}${CLEAN[1]}`)).toEqual({ lead: first, rest: CLEAN[1] });
  });

  it("is found after a number with a dot in it", () => {
    for (const first of TRICKY.slice(0, 2))
      expect(splitLead(`${first} ${CLEAN[0]}`).lead).toBe(first);
  });

  it.each(TRICKY.slice(2))("is not guessed: %s", (first) => {
    const text = `${first} ${CLEAN[0]} ${CLEAN[1]}`;
    expect(splitLead(text)).toEqual({ lead: "", rest: text });
  });

  it("is the whole of a short answer", () => {
    expect(splitLead("It passed.")).toEqual({ lead: "It passed.", rest: "" });
    expect(splitLead("It passed. It is due in May.").rest).toBe("");
  });

  it("is not large when it is very long, or the answer has only one long sentence", () => {
    const long = `The dealer ${"and the garage ".repeat(20)}agreed.`;
    expect(splitLead(long).lead).toBe("");
    expect(splitLead(`${long} ${CLEAN[0]}`).lead).toBe("");
  });
});
