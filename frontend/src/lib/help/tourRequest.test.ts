import { expect, it } from "vitest";

import { isQuickRecallQuestion, isRecallQuestion } from "@/lib/vehicles/recalls";
import { isSimilarQuestion } from "@/lib/vehicles/similarCars";
import { findComparison } from "@/lib/compare/request";
import { isReportCardQuestion } from "@/lib/reportCard/question";
import { readPlateBox } from "@/lib/vehicles/plate";
import { isTourRequest } from "./tourRequest";

const each = (...parts: readonly (readonly string[])[]): string[] =>
  parts.reduce<string[]>(
    (all, part) => all.flatMap((start) => part.map((next) => `${start} ${next}`.trim())),
    [""],
  );

const SITES = ["Kerbscope", "this site", "the website", "this chat", "your app", "this page"];
/** Ways to ask what our site does. With another thing in the gap, each one is a question about that thing. */
const ASKS: readonly ((thing: string) => string)[] = [
  (thing) => `what does ${thing} do`,
  (thing) => `what can ${thing} do`,
  (thing) => `what can ${thing} do for me`,
  (thing) => `how does ${thing} work`,
  (thing) => `what is ${thing}`,
  (thing) => `what's ${thing}`,
  (thing) => `what is ${thing} for`,
  (thing) => `how do I use ${thing}`,
  (thing) => `how to use ${thing}`,
  (thing) => `show me how ${thing} works`,
  (thing) => `tell me how ${thing} works`,
  (thing) => `show me what ${thing} can do`,
  (thing) => `show me how to use ${thing}`,
  (thing) => `talk me through ${thing}`,
  (thing) => `can you walk me through ${thing}`,
  (thing) => `show me around ${thing}`,
  (thing) => `give me a tour of ${thing}`,
  (thing) => `how can ${thing} help me`,
  (thing) => `what can I do with ${thing}`,
  (thing) => `what can I do on ${thing}`,
];
/** Words that a person can use for a part of our site, and also for something about a car, a garage or a sale. */
const NOT_ONLY_OURS = [
  ...["service", "check", "report", "history", "quote", "guide", "garage", "work", "test"],
  ...["card", "letter", "record", "tool", "system", "programme", "result", "answer", "form"],
  ...["comparison", "recall", "warranty", "inspection", "search", "help", "screen", "display"],
  ...["car", "MOT", "advert", "dealer", "seller", "logbook", "number plate", "key", "scan"],
];
const WHOSE = ["the", "this", "your", "my", "a"];
const OPENS = [
  ...each(
    ["", "please", "can you", "could you please", "hi, can you", "I'd like you to"],
    [
      "show me around",
      "show us around",
      "show me round",
      "show me around here",
      "take me through this site",
      "walk me through Kerbscope",
      "give me a tour",
      "give me a quick tour",
    ],
  ),
  ...each(
    ["", "I want", "I'd like", "I would like", "can I have", "could we get"],
    ["a tour", "the tour", "a short tour"],
  ),
  ...each(["show me around", "give me a tour of", "a tour of"], SITES),
  ...each(["what can", "what does"], SITES, ["do"]),
  ...each(["how does"], SITES, ["work"]),
  ...each(["", "so", "hello,"], ["what can you do", "what can this do", "what do you do"]),
  "what else can you do",
  "what can you do for me",
  "what can you do here",
  "what can you help me with",
  "how can you help",
  "how can you help me",
  "what can I do here",
  "what can I ask you here",
  ...ASKS.flatMap((ask) => SITES.map(ask)),
  ...each(["I need", "we need", "I want", "let's have", "let me have", "can I see"], ["a tour"]),
  "what can I ask you",
  "what can we ask you",
  "show me what you can do",
  "tell me what you do",
  "what's this site about",
  // As people type on a phone.
  ...["what can u do", "wat can you do", "what can yuo do", "how do u work"],
  ...["show me arround", "show me aroud", "shwo me around", "show me aronud"],
  ...["give me a tuor", "what is kerbscop", "how does this webiste work", "pls show me around"],
  "tour",
  "start the tour",
  "take the tour again",
];

/** The same words, as people type them. */
const asTyped = (words: string) => [
  words,
  words.toLowerCase(),
  words.toUpperCase(),
  words.charAt(0).toUpperCase() + words.slice(1),
  `${words}?`,
  `${words}.`,
  `${words}, please`,
  `  ${words} !!`,
  words.replaceAll("'", "’"),
  words.replaceAll(" ", "  "),
];

const THINGS = [
  "this car",
  "the car",
  "my car",
  "it",
  "YP17 KRI",
  "a Ford Fiesta",
  "the Fiesta",
  "a dealer",
  "the garage",
  "the seller",
  "this quote",
  "my quote",
  "the MOT",
  "the last MOT",
  "this advisory",
  "a brake disc",
  "the mileage",
  "a recall",
  "my rights",
  "the letter",
  "this fault",
];
const STAYS = [
  ...ASKS.flatMap((ask) =>
    NOT_ONLY_OURS.flatMap((thing) => WHOSE.map((whose) => ask(`${whose} ${thing}`))),
  ),
  // The car's own app, and a page of its logbook.
  ...ASKS.flatMap((ask) => ["the app", "my app", "the car's app", "the page", "it"].map(ask)),
  "what can I ask",
  "what can I ask for",
  "what can I ask you about the dealer",
  "what is this",
  "how do I use this",
  "do I need a tour",
  "do I need a tow bar",
  // The words of the tour, about a car.
  ...each(
    [
      "show me",
      "show me around",
      "take me through",
      "walk me through",
      "guide me through",
      "give me a tour of",
      "what can you do about",
      "what can you do with",
      "what can you do for",
      "what can you tell me about",
      "how can you help me with",
      "how can you help with",
      "what does",
      "what can I do about",
      "what can I do with",
      "what can I ask",
      "show me around before I buy",
    ],
    THINGS,
  ),
  ...each(["what can", "what does", "how does", "what could"], THINGS, ["do", "work"]),
  // A tour, and then a real question.
  ...each(
    ["show me around", "what can you do", "give me a tour", "what can this do"],
    ["and", "if", "when", "then"],
    ["check YP17 KRI", "the dealer says no", "the garage charged VAT", "is this a good buy"],
  ),
  ...each(
    ["is the", "how much is a", "any recalls on the", "compare the"],
    ["Citroen Grand Tourer", "Honda Tourer", "BMW 3 Series Touring", "Skoda tour edition"],
  ),
  // The person's own rights, which the assistant answers.
  "what can I do",
  "What can I do?",
  "what do I do",
  "what can we do",
  "what should I do",
  "what can the dealer do",
  "what can it do",
  "what does it do",
  "what does this do",
  "how does it work",
  "how does this work",
  "what can this car do",
  "what can this car do to the gallon",
  "what do you check",
  "what do you do about finance",
  "what do you do with my data",
  "does this work",
  "can you do an MOT",
  "can you do a history check",
  "do you do valuations",
  "show me",
  "show me the car",
  "show me the report card",
  "show me similar cars",
  "help",
  "help me",
  "can you help me return a car",
  "how can I return a car",
  "look around the car",
  "what should I look for when I look around a car",
  "can the seller show me around the car",
  "what can you",
  "what",
  "around",
  "",
];

it.each([...new Set(OPENS)])("opens the tour for %j, however a person types it", (words) => {
  for (const typed of asTyped(words)) expect(isTourRequest(typed), typed).toBe(true);
});

it.each([...new Set(STAYS)])("leaves %j to the rest of the chat", (words) => {
  for (const typed of asTyped(words)) expect(isTourRequest(typed), typed).toBe(false);
});

it("takes no words away from the cards that our own code opens, or from a number plate", () => {
  for (const words of OPENS) {
    const others = [
      isReportCardQuestion(words),
      isRecallQuestion(words),
      isQuickRecallQuestion(words, undefined),
      isSimilarQuestion(words),
      findComparison(words) !== null,
      readPlateBox(words) !== null,
    ];
    expect(others, words).toEqual(others.map(() => false));
  }
});
