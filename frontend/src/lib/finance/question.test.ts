import { describe, expect, it } from "vitest";

import { isFinanceQuestion } from "./question";

/** These name the paper, or a kind of agreement that is always the person's own. */
const AGREEMENTS = [
  "finance offer",
  "car finance deal",
  "vehicle finance agreement",
  "finance quote",
  "PCP",
  "PCP deal",
  "hire purchase",
  "hire purchase agreement",
  "HP agreement",
];
/** These can also mean money that somebody owes on the car, which we do not check. "HP" can be horsepower. */
const UNCLEAR = ["finance", "car finance", "vehicle finance", "dealer finance", "HP"];
const WHOSE = ["", "my ", "the ", "this "];

const CHECKS = [
  (deal: string) => deal,
  (deal: string) => `${deal} check`,
  (deal: string) => `check ${deal}`,
  (deal: string) => `Please check ${deal}`,
  (deal: string) => `Can you check ${deal}?`,
  (deal: string) => `Could you look at ${deal} for me?`,
  (deal: string) => `I want to understand ${deal}`,
  (deal: string) => `Is ${deal} any good?`,
  (deal: string) => `How much will ${deal} cost me in total?`,
  (deal: string) => `What's the total cost of ${deal}?`,
  (deal: string) => `The dealer offered me ${deal}`,
];
const ENDS = [
  (deal: string) => `Can I end ${deal} early?`,
  (deal: string) => `How do I get out of ${deal}?`,
  (deal: string) => `When can I leave ${deal}?`,
  (deal: string) => `Can I voluntarily terminate ${deal}?`,
];
/** Section 66A of the Consumer Credit Act 1974 gives 14 days to withdraw. The approved words do not cover it. */
const WITHDRAWS = ["cancel", "withdraw from", "withdraw", "back out of"].flatMap((verb) => [
  (deal: string) => `Can I ${verb} ${deal}?`,
  (deal: string) => `How do I ${verb} ${deal} early?`,
]);
/** Each makes another question of a right one: about the car's debts, a fault, or a letter. */
const TAILS = ["on this car", "on YP17 KRI", "and the car is faulty", "and write to the dealer"];

const every = (shapes: readonly ((deal: string) => string)[], deals: readonly string[]) =>
  shapes.flatMap((shape) =>
    deals.flatMap((deal) => WHOSE.map((whose) => shape(`${whose}${deal}`).trim())),
  );
const opened = (questions: readonly string[]) => questions.filter(isFinanceQuestion);
const missed = (questions: readonly string[]) => questions.filter((q) => !isFinanceQuestion(q));

describe("every way to ask, for every name of an agreement", () => {
  const right = every([...CHECKS, ...ENDS], AGREEMENTS);

  it("opens for a check, a total and an early end", () => {
    expect(right.length).toBeGreaterThan(500);
    expect(missed(right)).toEqual([]);
  });

  it("does not open where the finance can be money that is owed on the car", () =>
    expect(opened(every(CHECKS, UNCLEAR))).toEqual([]));

  it("opens to end 'my finance', which can only be the person's own", () => {
    const own = ["my finance", "my car finance", "our finance"];
    expect(missed(ENDS.flatMap((shape) => own.map(shape)))).toEqual([]);
  });

  it("leaves a question about cancelling to the assistant", () =>
    expect(opened(every(WITHDRAWS, [...AGREEMENTS, ...UNCLEAR]))).toEqual([]));

  it("does not open when the question goes on about something else", () =>
    expect(opened(right.flatMap((q) => TAILS.map((tail) => `${q} ${tail}`)))).toEqual([]));
});

describe("a question that opens the finance check", () => {
  it.each([
    "Can you check this finance offer?",
    "Work out my PCP payments",
    "Is this a good PCP deal?",
    "What is the total amount payable on my PCP?",
    "How much will I pay in total on PCP?",
    "How much will I pay on this finance deal altogether?",
    "When can I hand the car back on a PCP?",
    "Can I hand my car back early on PCP?",
    "Can I hand my PCP car back early?",
    "Can I give back my hire purchase car?",
    "Can I end my finance early?",
    "Can I voluntarily terminate my PCP?",
    "I have been offered a finance deal",
    "I've got a PCP offer",
    "PCP calculator",
    "voluntary termination",
  ])("%s", (text) => expect(isFinanceQuestion(text)).toBe(true));

  it.each([
    // Money that somebody else owes on the car, which we do not check.
    "Is there outstanding finance on this car?",
    "Check finance on this car",
    "car finance check",
    "check car finance",
    "can you check the car finance?",
    "Is the car on finance?",
    "Does this car have any finance owed on it?",
    // The approved words do not cover the 14 days to withdraw.
    "Can I cancel my finance agreement?",
    "Can I withdraw from my PCP?",
    // A faulty car on finance is about the person's rights.
    "The car is on finance and it is faulty",
    "I bought a car on PCP and it has a fault",
    "Can I hand the car back?",
    "Can I hand my car back early?",
    "When can I hand the car back to the dealer?",
    "Can I reject my car on PCP, it is broken",
    "Write a letter to the finance company",
    // Horsepower, and other questions.
    "How much HP does it have?",
    "Check the HP figures",
    "Can you check this offer?",
    "Is this a good deal?",
    "How much will I pay in total?",
    "Check my garage quote",
    "How much does the MOT cost?",
    "",
  ])("not %s", (text) => expect(isFinanceQuestion(text)).toBe(false));
});
