import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  isConsumerRightsOrAdvocacyPrompt,
  LETTER_QUESTION,
  LETTER_REQUEST,
  LETTER_TOPIC,
  shouldSendRightsDetails,
} from "./consumerRightsIntent";

const routerSource = readFileSync(
  path.resolve(
    process.cwd(),
    "../backend/src/Kerbside.Agents/Orchestrators/KerbsideAgentRouter.cs",
  ),
  "utf8",
);

function routerKeywords(listName: string): string[] {
  // Comments can quote words that are not keywords, so they are dropped first.
  const code = routerSource.replace(/^\s*\/\/.*$/gm, "");
  const body = new RegExp(`string\\[\\] ${listName} =\\s*\\[([^\\]]*)\\]`).exec(code)?.[1];
  return [...(body ?? "").matchAll(/"([^"]+)"/g)].flatMap((match) => match[1] ?? []);
}

describe("isConsumerRightsOrAdvocacyPrompt", () => {
  it.each(["AdvocacyKeywords", "ConsumerRightsKeywords"])(
    "covers every router keyword in %s",
    (listName) => {
      const keywords = routerKeywords(listName);
      expect(keywords.length).toBeGreaterThan(10);
      expect(keywords.filter((keyword) => !isConsumerRightsOrAdvocacyPrompt(keyword))).toEqual([]);
    },
  );

  it.each([
    ["LetterTopicRegex", LETTER_TOPIC],
    ["LetterQuestionRegex", LETTER_QUESTION],
    ["LetterRequestRegex", LETTER_REQUEST],
  ])("uses the same pattern as the router's %s", (name, pattern) => {
    const inRouter = new RegExp(
      `GeneratedRegex\\(@"([^"]+)"\\)\\]\\s*private static partial Regex ${name}`,
    ).exec(routerSource)?.[1];
    expect(pattern.source).toBe(inRouter);
  });

  it.each([
    "What do the letters on my number plate mean?",
    "What do the letters mean on my number plate?",
    "What do the number plate letters stand for?",
    "What do the first two letters of a registration mean?",
    "Explain the letters and numbers on my reg",
    "What do the letters in my private plate mean?",
    "What do the letters on a number-plate tell me?",
    "What are DVSA letters?",
    "What does this DVSA letter mean?",
    "I got a letter from the DVSA, what is it?",
    "Why would the DVLA send letters?",
    "The DVSA sent me a letter about a recall",
    "What do the letters on UK number plates mean?",
    "What do the letters on my car's number plate mean",
    "What do the first letters on my car reg mean?",
    "What do the letters LD on my number plate mean?",
    "what does the letter Q on a plate mean",
    "how many letters does a number plate have",
    "my plate starts with the letters LD",
    "Does the DVLA send reminder letters",
    "I had a letter through from the DVSA",
  ])("does not treat %s as a letter request", (message) => {
    expect(isConsumerRightsOrAdvocacyPrompt(message)).toBe(false);
  });

  it.each([
    "Write two letters to the dealer",
    "Draft a letter",
    "I need a complaint letter",
    "Can you do me a letter for the dealer about my number plate?",
    "Draft a reply to the DVSA letter",
    "I need a complaint letter, the DVSA letter backs me up",
    "Send a letter to the garage",
    "Write a complaint to the dealer about the DVSA letter",
    "Can you write a letter on the registration mix up to the dealer?",
    "write a DVLA letter",
    "Reply to the DVLA letter",
    "Generate a rejection letter for registration LD21 VWG",
    "rejection letter for reg LD21 VWG",
    "Give me a letter to send to the dealer, reg LD21 VWG",
    "Letter to the car dealer about reg LD21 VWG",
    "I need a formal letter, my reg is LD21 VWG",
    "Prepare a letter about my car, reg LD21 VWG",
    "letter before action, reg LD21 VWG",
    "Send the dealer a letter about my number plate",
    "Send the DVLA a letter",
    "refund letter reg LD21 VWG",
    "Can you do a letter about my car, reg LD21 VWG?",
    "I got a bad car, letter please, reg LD21 VWG",
    "I need a letter about my number plate",
  ])("sends the dates for the letter request %s", (message) => {
    expect(isConsumerRightsOrAdvocacyPrompt(message)).toBe(true);
  });

  it("gates the router's rejection words the way the router does", () => {
    const rejection = routerKeywords("RejectionKeywords");
    const topics = [...routerKeywords("OtherTopicKeywords"), "P0420"];
    const remedies = routerKeywords("RemedyKeywords");
    expect(rejection).toEqual(["reject", "rejecting", "faulty car", "faulty vehicle"]);
    expect(topics.length).toBeGreaterThan(10);
    expect(remedies.length).toBeGreaterThan(5);

    for (const word of rejection) {
      expect(isConsumerRightsOrAdvocacyPrompt(word), word).toBe(true);
      for (const topic of topics) {
        expect(isConsumerRightsOrAdvocacyPrompt(`${word} ${topic}`), `${word} ${topic}`).toBe(
          false,
        );
        for (const remedy of remedies) {
          const message = `${word} ${topic}, ${remedy}`;
          expect(isConsumerRightsOrAdvocacyPrompt(message), message).toBe(true);
        }
      }
    }
  });

  it.each([
    "Would an MOT tester reject this tyre?",
    "Faulty car, code P0420, what does it mean?",
    "Should I reject this quote?",
    "Is this garage quote to fix my faulty car fair?",
  ])("does not send the dates for %s", (message) => {
    expect(isConsumerRightsOrAdvocacyPrompt(message)).toBe(false);
    expect(shouldSendRightsDetails(message, true)).toBe(false);
  });

  it.each(["Can I return a faulty car to the dealer?", "Can I reject the car after a failed MOT?"])(
    "sends the dates for the rights question %s",
    (message) => {
      expect(isConsumerRightsOrAdvocacyPrompt(message)).toBe(true);
    },
  );

  it.each(["How long do I have to reject a faulty car?", "My faulty vehicle", "A faulty car"])(
    "sends the dates for %s",
    (message) => {
      expect(isConsumerRightsOrAdvocacyPrompt(message)).toBe(true);
    },
  );

  it("does not treat a faulty part as a rights question", () => {
    expect(isConsumerRightsOrAdvocacyPrompt("Is a faulty sensor an MOT fail?")).toBe(false);
  });

  it("sends the dates for a private seller question", () => {
    expect(isConsumerRightsOrAdvocacyPrompt("The private seller lied about the car")).toBe(true);
  });

  it("sends the dates when the vehicle was bought privately", () => {
    expect(isConsumerRightsOrAdvocacyPrompt("I bought my car privately and it broke")).toBe(true);
  });

  it("does not send the dates for an MOT question", () => {
    expect(isConsumerRightsOrAdvocacyPrompt("Check the MOT, I am buying it privately")).toBe(false);
    expect(isConsumerRightsOrAdvocacyPrompt("Can I keep my private plate?")).toBe(false);
  });

  it("keeps a quote check on a private purchase out, unless it asks for a remedy", () => {
    const quote = "I bought it privately. Is this garage quote fair?";
    expect(isConsumerRightsOrAdvocacyPrompt(quote)).toBe(false);
    expect(shouldSendRightsDetails(quote, true)).toBe(false);
    expect(
      isConsumerRightsOrAdvocacyPrompt("Bought privately, got a quote, is the seller liable?"),
    ).toBe(true);
    expect(isConsumerRightsOrAdvocacyPrompt("Check the MOT and mileage history")).toBe(false);
  });
});

describe("shouldSendRightsDetails", () => {
  it.each([
    "What are my rights?",
    "Can I return the car?",
    "Can I get my money back?",
    "Is the seller liable for this fault?",
    "Can I take the seller to court?",
    "Can I hand the car back?",
    "Can I get compensation for the faulty gearbox?",
    "The MOT was wrong, can I sue?",
  ])("sends a choice the person made with %s", (message) => {
    expect(shouldSendRightsDetails(message, true)).toBe(true);
  });

  it.each(["Check the MOT and mileage history", "Explain OBD code P2002", "Is this quote fair?"])(
    "keeps the details out of %s",
    (message) => {
      expect(shouldSendRightsDetails(message, true)).toBe(false);
    },
  );

  it("does not ask for details nobody started when the question is general", () => {
    expect(shouldSendRightsDetails("Can I hand the car back?", false)).toBe(false);
  });
});
