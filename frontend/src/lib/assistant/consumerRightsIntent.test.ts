import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isConsumerRightsOrAdvocacyPrompt } from "./consumerRightsIntent";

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

  it("sends the dates for a private seller question", () => {
    expect(isConsumerRightsOrAdvocacyPrompt("The private seller lied about the car")).toBe(true);
  });

  it("sends the dates when the vehicle was bought privately", () => {
    expect(isConsumerRightsOrAdvocacyPrompt("I bought my car privately and it broke")).toBe(true);
  });

  it("does not send the dates for an MOT question", () => {
    expect(isConsumerRightsOrAdvocacyPrompt("Check the MOT, I am buying it privately")).toBe(false);
    expect(isConsumerRightsOrAdvocacyPrompt("Can I keep my private plate?")).toBe(false);
    expect(isConsumerRightsOrAdvocacyPrompt("Check the MOT and mileage history")).toBe(false);
  });
});
