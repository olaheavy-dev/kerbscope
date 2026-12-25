import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  isConsumerRightsOrAdvocacyPrompt,
  shouldSendRightsDetails,
  WIDER_LETTER,
  WIDER_RIGHTS,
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
    ["WiderLetterRegex", WIDER_LETTER],
    ["WiderRightsRegex", WIDER_RIGHTS],
  ])("uses the same wording as the router's %s", (name, copy) => {
    const pattern = new RegExp(
      `GeneratedRegex\\(@"(.*)", RegexOptions\\.NonBacktracking\\)\\]\\s+private static partial Regex ${name}`,
    ).exec(routerSource)?.[1];
    expect(copy.source).toBe(pattern);
  });

  it.each([
    "Write a complaint to the dealer",
    "I want my money back",
    "The dealer refuses to fix it",
    "It broke after two weeks",
  ])("sends the dates for %s", (message) => {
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

  it.each([
    "Check the MOT and mileage history",
    "Explain OBD code P2002",
    "Is this quote fair?",
    "I was quoted £400 for brakes, is that fair?",
    "Is this repair bill right?",
    "What do the MOTs show?",
    "How many advisories are there?",
  ])("keeps the details out of %s", (message) => {
    expect(shouldSendRightsDetails(message, true)).toBe(false);
  });

  it("does not ask for details nobody started when the question is general", () => {
    expect(shouldSendRightsDetails("What should I do next?", false)).toBe(false);
  });
});
