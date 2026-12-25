import { describe, expect, it } from "vitest";
import { needsCompleteRightsDetails } from "./consumerRightsIntent";

describe("needsCompleteRightsDetails", () => {
  it.each([
    "What are my rights?",
    "Can I return the car?",
    "Can I get my money back?",
    "Is the seller liable for this fault?",
    "Can I take the seller to court?",
    "Can I hand the car back?",
    "Can I get compensation for the faulty gearbox?",
    "The MOT was wrong, can I sue?",
    "Can I reject the car after a failed MOT?",
    "How long do I have to reject a faulty car?",
    "Write a complaint to the dealer",
    "Draft a rejection letter",
    "Rejection letter please",
    "Write to the seller",
    "Can you do me a letter?",
    "Email the dealer about the gearbox",
    "Give me a letter for the dealer",
    "Complaint letter",
    "Can I claim the repair back?",
    "My insurance will not pay, can I claim from the dealer?",
    "I need an email to the seller",
    "Draft a letter from me to the dealer",
    "Write an email from me to the seller",
    "I need a letter from you to send to the seller",
    "Write a letter from the buyer to the seller",
    "My insurer refused. Can I claim against the dealers?",
    "My insurance will not pay, can I claim from the trader?",
    "My insurance won't pay, can I claim against the man who sold it to me?",
    "Can I claim from the previous owner if insurance refuses?",
    "Can I make an insurance claim against the dealer?",
  ])("asks for the rest of the details with %s", (message) => {
    expect(needsCompleteRightsDetails(message)).toBe(true);
  });

  it.each([
    "Check the MOT and mileage history",
    "Explain OBD code P2002",
    "Is this quote fair?",
    "Is this repair bill right?",
    "Would an MOT tester reject this tyre?",
    "Should I reject this quote?",
    "Common complaints about P0420?",
    "What do the letters on my number plate mean?",
    "How many owners has it had?",
    "Any outstanding recalls?",
    "Do I have to return it for a recall?",
    "What does the engine light mean?",
    "What should I do next?",
    "What should I tell the dealer about the advisories?",
    "What does the letter for the year mean?",
    "Show me letter codes for MOT defects",
    "Do I need an email from the DVLA?",
    "Is there a claim on the car's insurance history?",
    "Has it had an insurance claim?",
    "Do I need a letter from my insurer?",
  ])("does not hold up %s", (message) => {
    expect(needsCompleteRightsDetails(message)).toBe(false);
  });
});
