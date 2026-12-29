import { describe, expect, it } from "vitest";

import { isFinanceQuestion } from "./question";

describe("a question that opens the finance check", () => {
  it.each([
    "Can you check this finance offer?",
    "Please check my PCP",
    "check my hire purchase agreement",
    "Can you look at my car finance deal",
    "Work out my PCP payments",
    "Check a finance offer",
    "Is this finance deal fair?",
    "Is this a good PCP deal?",
    "Is my PCP any good?",
    "How much will this finance deal cost me in total?",
    "What does my PCP cost altogether?",
    "What's the total cost of this finance agreement?",
    "What is the total amount payable on my PCP?",
    "When can I hand the car back on a PCP?",
    "Can I hand my car back early on PCP?",
    "How do I end my finance agreement early?",
    "Can I get out of my PCP early?",
    "I have been offered a finance deal",
    "I've got a PCP offer",
    "The dealer gave me a finance quote",
    "PCP",
    "car finance",
    "finance check",
    "PCP calculator",
    "hp agreement",
    "voluntary termination",
  ])("%s", (text) => expect(isFinanceQuestion(text)).toBe(true));

  it.each([
    // Money that somebody else owes on the car, which we do not check.
    "Is there outstanding finance on this car?",
    "Check finance on this car",
    "Is the car on finance?",
    "finance",
    "Does this car have any finance owed on it?",
    // A faulty car on finance is about the person's rights.
    "The car is on finance and it is faulty",
    "I bought a car on PCP and it has a fault",
    "Can I hand the car back?",
    "When can I hand the car back to the dealer?",
    "Can I reject my car on PCP, it is broken",
    "Write a letter to the finance company",
    // Horsepower, and other questions.
    "HP",
    "How much HP does it have?",
    "Can you check this offer?",
    "Is this a good deal?",
    "Check my garage quote",
    "How much does the MOT cost?",
    "",
  ])("not %s", (text) => expect(isFinanceQuestion(text)).toBe(false));
});
