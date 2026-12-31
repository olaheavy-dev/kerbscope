import { HEADLINES, RULES } from "@/lib/vehicles/buyerAnswer";

import type { SavedAnswerItem, SavedCarItem } from "./calls";
import { cardOf, conversationsOf, spacedPlate } from "./cards";

const TODAY = "2026-12-31";
const FIESTA: SavedCarItem = {
  registrationNumber: "YP17KRI",
  make: "FORD",
  model: "FIESTA",
  motExpiryDate: "2027-03-13",
  checkedOn: "2026-12-31",
  colour: "BLUE",
  bodyArchetype: "hatchback",
  shortAnswer: { code: "items", count: "2" },
  savedAnswers: "2",
};

it("says what is saved, in today's words", () => {
  expect(cardOf(FIESTA, TODAY)).toEqual({
    plate: "YP17 KRI",
    name: "Ford Fiesta",
    isSavedCar: true,
    answer: {
      tone: "attention",
      headline: "Worth viewing, but ask about 2 items from the last MOT",
    },
    mot: { text: "MOT until 13 March 2027", hasEnded: false },
    checked: "Checked 31 December 2026",
    answers: 2,
    picture: { make: "FORD", model: "FIESTA", archetype: "hatchback", colour: "BLUE" },
  });
});

it("asks for a new MOT once it has ended, in place of every answer that comes after that one", () => {
  const old = { ...FIESTA, shortAnswer: { code: "clear" }, motExpiryDate: "2026-12-30" };
  const said = (code: string) =>
    cardOf({ ...old, shortAnswer: { code, count: code === "items" ? 2 : null } }, TODAY).answer;
  const newMot = { tone: "warning", headline: "Ask for a new MOT before you buy" };
  for (const code of ["clear", "mot", ...RULES.slice(RULES.indexOf("mot"))])
    expect(said(code), code).toEqual(newMot);
  // These are more serious, and time does not end them.
  for (const code of ["mileage", "faults", "recall"] as const)
    expect(said(code), code).toEqual(HEADLINES[code]);
  // Nothing was kept, so nothing is made up.
  expect(said("new")).toBeNull();
  expect(cardOf(old, TODAY).mot).toEqual({
    text: "MOT ended on 30 December 2026",
    hasEnded: true,
  });
  // It lasts until the end of its last day.
  expect(cardOf({ ...old, motExpiryDate: TODAY }, TODAY)).toMatchObject({
    answer: { tone: "clear" },
    mot: { hasEnded: false },
  });
});

it("has a card for a car that only has a conversation, and for unknown parts", () => {
  const only: SavedCarItem = {
    ...FIESTA,
    make: null,
    model: null,
    motExpiryDate: null,
    checkedOn: null,
    colour: null,
    bodyArchetype: null,
    shortAnswer: null,
  };
  expect(cardOf(only, TODAY)).toEqual({
    plate: "YP17 KRI",
    name: null,
    isSavedCar: false,
    answer: null,
    mot: null,
    checked: null,
    answers: 2,
    picture: null,
  });
  expect(
    cardOf({ ...FIESTA, model: "Unknown", motExpiryDate: null, shortAnswer: { code: "new" } }),
  ).toMatchObject({ name: "Ford", answer: null, mot: { text: "No current MOT date" } });
});

it("puts the space only in today's style of plate", () => {
  expect(["YP17KRI", "YP17 KRI", "ABZ1234"].map(spacedPlate)).toEqual([
    "YP17 KRI",
    "YP17 KRI",
    "ABZ1234",
  ]);
});

it("groups the answers by conversation, the newest first, each in its own order", () => {
  const at = (conversationId: string | null, askedAt: string) =>
    ({ conversationId, askedAt }) as SavedAnswerItem;
  const [a1, a2, b1, old] = [
    at("a", "2026-12-28T10:00:00Z"),
    at("a", "2026-12-31T10:00:00.5+00:00"),
    at("b", "2026-12-30T10:00:00Z"),
    at(null, "2026-12-01T10:00:00Z"),
  ] as const;
  expect(conversationsOf([a2, b1, a1, old])).toEqual([
    { id: "a", answers: [a1, a2] },
    { id: "b", answers: [b1] },
    { id: null, answers: [old] },
  ]);
  expect(conversationsOf([])).toEqual([]);
});
