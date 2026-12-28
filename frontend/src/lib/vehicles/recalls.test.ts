import { expect, it } from "vitest";

import { isQuickRecallQuestion, isRecallQuestion, oneOf, shortened } from "@/lib/vehicles/recalls";

const PLAIN = [
  "Any recalls on this car?",
  "Has it been recalled?",
  "Is there a safety recall?",
  "Is there an outstanding recall on it?",
  "recall check",
  "Recall?",
  "Can I ask for the recall letter",
  "What recalls does this car have?",
  "What are the recalls?",
  "What is the recall?",
  "Is there an airbag recall?",
  "Any Takata recall?",
  "Is it under recall?",
  "Has it had its recall done?",
  "How much does a recall repair cost?",
  "Is the right airbag under recall?",
  "What recalls does it have?",
];

it.each(PLAIN)("answers %s from the records", (text) => expect(isRecallQuestion(text)).toBe(true));

it.each([
  "What is a recall?",
  "What does a safety recall mean?",
  "What are recalls?",
  "I can't recall the mileage",
  "I recall that the seller said it was new",
  "Is the brake disc serious?",
  "What does an outstanding recall mean?",
  "What is a manufacturer recall?",
  "What does it mean if a car is recalled?",
  "How do recalls work?",
  "Can I reject it? I got a recall letter last week",
  "Write a recall letter to the dealer",
  "Can I reject the car because of a recall?",
  "The dealer refused to do the recall repair, what are my rights?",
  "Write a letter about the recall repair",
  "The seller recalled that the clutch was new. Is that likely?",
  "Was the car recalled and is the MOT valid?",
])("leaves %s to the assistant", (text) => expect(isRecallQuestion(text)).toBe(false));

const FORD = { make: "FORD", model: "FIESTA", registrationNumber: "YP17 KRI" };

it.each(PLAIN)("needs no AI for %s", (text) => {
  expect(isQuickRecallQuestion(text, FORD)).toBe(true);
  expect(isQuickRecallQuestion(text)).toBe(true);
});

it.each([
  "Any recalls on my Ford Fiesta?",
  "Are there recalls for the Fiesta's brakes?",
  "Any recalls on YP17 KRI?",
  "any recalls on yp17kri",
  "What’s the recall on this car?",
  "Has this vehicle got any open safety recalls, please?",
])("needs no AI for %s with that car open", (text) =>
  expect(isQuickRecallQuestion(text, FORD)).toBe(true),
);

it.each([
  "Any recalls on my washing machine?",
  "Has my washing machine been recalled?",
  "is there a recall on tesco hummus",
  "Any recalls on my Golf?",
  "Any recalls on AB12 CDE?",
  "Any recalls on thsi car?",
  "Any other recalls on this car?",
  "Any recalls on my other car?",
  "Есть recall?",
  "What is a recall?",
])("does not answer %s at once", (text) => expect(isQuickRecallQuestion(text, FORD)).toBe(false));

it("knows the open car's model in the ways that people write it", () => {
  const honda = { make: "HONDA", model: "CR-V", registrationNumber: "AB12 CDE" };
  expect(isQuickRecallQuestion("Any recalls on the CR-V?", honda)).toBe(true);
  expect(isQuickRecallQuestion("Any recalls on the CRV?", honda)).toBe(true);
  expect(isQuickRecallQuestion("Any recalls on my Fiesta?")).toBe(false);
});

// Things at home that share a word with a part of a car. Each one must go to the assistant.
const HOUSEHOLD = [
  "heater",
  "electric heater",
  "oil heater",
  "electric fire",
  "fire",
  "computer",
  "software",
  "light",
  "lights",
  "lamp",
  "lamps",
  "bag",
  "air bag",
  "battery",
  "charging cable",
  "lock",
  "door lock",
  "cable",
  "wiring",
  "mirror",
  "window",
  "windows",
  "door",
  "seat",
  "seats",
  "car seat",
  "car seats",
  "seat belt",
  "fan",
  "electric fan",
  "pump",
  "fuel pump",
  "filter",
  "oil filter",
  "key",
  "keys",
  "tank",
  "radiator",
  "horn",
  "boot",
  "roof",
  "belt",
  "chain",
  "sensor",
  "leak",
  "plate",
  "bonnet",
  "electrics",
  "exhaust",
  "cooling pump",
  "turbo",
  "headlamp",
  "timing",
];
const WAYS = [
  (thing: string) => `Has my ${thing} been recalled?`,
  (thing: string) => `Any recalls on my ${thing}?`,
  (thing: string) => `Is there a safety recall on the ${thing}?`,
  (thing: string) => `recall ${thing}`,
  (thing: string) => `${thing} recall`,
  (thing: string) => `Is my ${thing} under recall?`,
  (thing: string) => `I'm asking about a recall for this ${thing}`,
];
const OPEN_CARS = [
  FORD,
  { make: "VOLKSWAGEN", model: "GOLF LIFE", registrationNumber: "LD21 VWI" },
  { make: "MINI", model: "COOPER", registrationNumber: "AB12 CDE" },
  { make: "SMART", model: "FORTWO", registrationNumber: "AB12 CDE" },
  { make: "SEAT", model: "IBIZA SPORT", registrationNumber: "AB12 CDE" },
];

it("never shows a card at once for a thing at home", () => {
  const shown: string[] = [];
  for (const car of [undefined, ...OPEN_CARS]) {
    const things = [
      ...HOUSEHOLD,
      // A trim word is not the car's name, and some makes are also words for small or clever things.
      ...(car?.make === "MINI" ? ["mini fan", "mini heater"] : []),
      ...(car?.make === "SMART" ? ["smart lock", "smart light"] : []),
      ...(car?.model === "IBIZA SPORT" ? ["sport bag"] : []),
      ...(car?.model === "GOLF LIFE" ? ["life light"] : []),
    ];
    for (const thing of things) {
      for (const way of WAYS) {
        // A car's own seat is still asked about, because it can be a child's seat.
        if (isQuickRecallQuestion(way(thing), car)) shown.push(`${car?.make}: ${way(thing)}`);
      }
    }
  }
  expect(shown).toEqual([]);
});

it("shows the card at once for a question that names the open car", () => {
  const questions = [
    (car: string) => `Any recalls on ${car}?`,
    (car: string) => `Has ${car} been recalled?`,
    (car: string) => `Any recalls on the battery of ${car}?`,
    (car: string) => `Is the electric heater on ${car} under recall?`,
    (car: string) => `Is there a recall for the door lock or the lights on ${car}?`,
    (car: string) => `Is ${car} affected by a fuel pump recall?`,
    (car: string) => `I'd like the recall history for ${car}`,
    (car: string) => `I'm asking whats been recalled on ${car}`,
    (car: string) => `Hasn't the seat belt recall on ${car} been carried out?`,
    (car: string) => `Haven't all recalls for ${car} been completed, or are any pending?`,
  ];
  const cars = [
    {
      car: { ...FORD, yearOfManufacture: 2017 },
      names: [
        "my car",
        "this vehicle",
        "the van",
        "my Ford",
        "my Fiesta",
        "the Fiestas",
        "YP17 KRI",
      ],
      more: ["my 2017 Fiesta", "my 2017 car"],
    },
    {
      car: { make: "VOLKSWAGEN", model: "GOLF", registrationNumber: "LD21 VWI" },
      names: ["my VW", "my Volkswagen Golf", "the Golfs"],
      more: [],
    },
    {
      car: { make: "MERCEDES-BENZ", model: "A CLASS", registrationNumber: "AB12 CDE" },
      names: ["my Merc", "my Mercedes", "my A Class"],
      more: [],
    },
    {
      car: { make: "MINI", model: "COOPER", registrationNumber: "AB12 CDE" },
      names: ["my Mini", "my Mini Cooper"],
      more: [],
    },
  ];
  const missed = cars.flatMap(({ car, names, more }) =>
    [...names, ...more].flatMap((name) =>
      questions.map((ask) => ask(name)).filter((text) => !isQuickRecallQuestion(text, car)),
    ),
  );
  expect(missed).toEqual([]);
});

it.each([
  "Any airbag recalls?",
  "Is there a gearbox recall?",
  "Has the clutch been recalled?",
  "Any handbrake or tyre recalls?",
  "towbar recall",
])("needs no car named for %s, a part that only a car has", (text) =>
  expect(isQuickRecallQuestion(text, FORD)).toBe(true),
);

it.each(["Any recalls on my 2012 Fiesta?", "Any recalls on my Golf GTI?"])(
  "reads %s first, because the words may mean another car",
  (text) => {
    const car = { ...FORD, yearOfManufacture: 2017 };
    expect(isQuickRecallQuestion(text, car)).toBe(false);
  },
);

it.each([
  ["GOLF", "a Golf"],
  ["ASTRA", "an Astra"],
  ["3 SERIES", "a 3 Series"],
  ["X5", "an X5"],
  ["CR-V", "a CR-V"],
  ["MX-5", "an MX-5"],
  ["C CLASS", "a C Class"],
  ["500", "a 500"],
  ["UP", "a Up"],
  ["I10", "an I10"],
  ["MINI", "a Mini"],
  ["MOKKA", "a Mokka"],
  ["XC60", "an XC60"],
  ["LEAF", "a Leaf"],
  ["MAZDA 3", "a Mazda 3"],
  ["MG 4", "an MG 4"],
  ["FIESTA", "a Fiesta"],
])("writes %s as %s", (model, text) => expect(oneOf(model)).toBe(text));

it("cuts a long text at a word, and leaves a short one", () => {
  expect(shortened("Short.", 20)).toBe("Short.");
  expect(shortened("The steering, may fail at speed", 14)).toBe("The steering...");
  expect(shortened("The steering, may fail at speed", 19)).toBe("The steering, may...");
});
