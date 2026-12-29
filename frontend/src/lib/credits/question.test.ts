import { describe, expect, it } from "vitest";

import { CREDITS_SAYS, isCreditsQuestion } from "@/lib/credits/question";

// The two lists are made from ways to ask and things to ask about, so that one missing word shows up as many failures.
const each = (ways: string[], things: string[]) =>
  things.flatMap((thing) => ways.map((way) => way.replaceAll("*", thing)));

const PICTURES = [
  "the pictures",
  "the car pictures",
  "these images",
  "your photos",
  "the pictures of the cars",
  "the illustrations on this site",
  "the 3D cars",
  "the 3D models",
  "the 3D model of the car",
  "the icons",
  "your fonts",
];
const WAYS_TO_ASK_WHO = [
  "Who made *?",
  "who created *",
  "Who designed *?",
  "Who drew *?",
  "Who are * by?",
  "Where did you get *?",
  "Where do * come from?",
  "Where are * from?",
  "Did you make *?",
  "Did AI make *?",
  "Are * AI generated?",
  "Were * made with AI?",
  "Please can you tell me who made *?",
  "I want to know who made *",
  "What licence are * under?",
];

const CREDITS = [
  "the credits",
  "credits",
  "your credits",
  "the picture credits",
  "photo credits",
  "the image sources",
  "the credits and sources",
  "the credits page",
];
const WAYS_TO_SEE = [
  "*",
  "* please",
  "Show me *",
  "Show *",
  "Give me *",
  "I want to see *",
  "I'd like to see *",
  "I would like to read *, please",
  "Can I see *?",
  "Could you show me *?",
  "Open *",
  "What are *?",
  "Where are *?",
  "Where can I find *?",
];

const RECORDS = ["the data", "your data", "the MOT records", "the car records", "this information"];
const WAYS_TO_ASK_FROM = ["Where does * come from?", "Where do * come from?", "Where is * from?"];

const FONTS_AND_ICONS = ["fonts", "icons", "pictures", "sources"];

/** About a car, a person or money. The rest of the chat answers these. */
const NOT_OURS = [
  "this car",
  "the car",
  "my van",
  "the Volkswagen Golf",
  "this model",
  "the brakes",
  "the damage",
  "the noise",
  "the mileage",
  "the car in the picture",
  "the pictures of the damage",
  "the pictures in the advert",
  // A seller's own photos.
  "the photos of the car",
  "the pictures of a car",
  "the images of your car",
  "the report",
  "the seller",
];
const MONEY = [
  "credit",
  "a credit card",
  "car credit",
  "car credits",
  "my credit",
  "the credit agreement",
  "credit hire",
  "tax credits",
  "a credit check",
];

describe("the questions that open the credits", () => {
  it.each([
    CREDITS_SAYS,
    ...each(WAYS_TO_ASK_WHO, PICTURES),
    ...each(WAYS_TO_SEE, CREDITS),
    ...each(WAYS_TO_ASK_FROM, RECORDS),
    ...each(["What * do you use?", "Which * do you use?"], FONTS_AND_ICONS),
    "Photo credit",
    "Picture credit",
    "Image sources",
    "What are your sources?",
    "Who is the artist?",
    "Who was the designer of the icons?",
    "Are the car pictures real?",
    "What font is this?",
    "What is the font?",
  ])("%s", (text) => expect(isCreditsQuestion(text)).toBe(true));
});

describe("the questions that are for the rest of the chat", () => {
  it.each([
    ...each([...WAYS_TO_ASK_WHO, ...WAYS_TO_ASK_FROM, ...WAYS_TO_SEE], NOT_OURS),
    ...each([...WAYS_TO_SEE, ...WAYS_TO_ASK_FROM], MONEY),
    "Who is the designer?",
    "Who was the designer?",
    "Who designed it?",
    "Can I buy a car on credit?",
    "Can I get credits back from the garage?",
    "Is the car in the picture real?",
    "Are the photos of the car real?",
    "Who took the photos of the car?",
    "Are the MOT records real?",
    "Where do the records say it was tested?",
    "What licence do I need to drive a van?",
    "Do I need pictures to reject the car?",
    "Who made the car pictures and is this car safe?",
    "Who checks the MOT records?",
    "Did you make a mistake?",
    "What do you use?",
    "What oil do you use?",
    "What are your opening hours?",
    "",
  ])("%s", (text) => expect(isCreditsQuestion(text)).toBe(false));
});
