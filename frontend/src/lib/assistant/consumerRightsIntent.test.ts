import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isConsumerRightsOrAdvocacyPrompt, shouldSendRightsDetails } from "./consumerRightsIntent";

const routerSource = readFileSync(
  path.resolve(
    process.cwd(),
    "../backend/src/Kerbside.Agents/Orchestrators/KerbsideAgentRouter.cs",
  ),
  "utf8",
);

function routerKeywords(listName: string): string[] {
  const body = new RegExp(`string\\[\\] ${listName} =\\s*\\[([^\\]]*)\\]`).exec(routerSource)?.[1];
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
