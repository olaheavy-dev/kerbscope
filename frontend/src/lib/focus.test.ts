import { beforeEach, expect, it } from "vitest";

import { isBusyElsewhere } from "./focus";

beforeEach(() => {
  document.body.innerHTML = `
    <div id="window" tabindex="-1">
      <form id="part"><button id="inside">Check your rights</button></form>
      <button id="beside">Close</button>
    </div>
    <input id="outside" />`;
});

const at = (id: string) => document.getElementById(id)!;

it.each([
  ["a button inside the part", "inside", false],
  ["the window around the part", "window", true],
  ["a button beside the part", "beside", true],
  ["a box outside the window", "outside", true],
])("knows if the person is busy elsewhere, with the focus on %s", (_, id, busy) => {
  at(id).focus();
  expect(document.activeElement).toBe(at(id));
  expect(isBusyElsewhere(at("part"), at("inside"))).toBe(busy);
});

it("is not busy when nothing has the focus", () => {
  expect(isBusyElsewhere(at("part"), at("inside"))).toBe(false);
  expect(isBusyElsewhere(null, null)).toBe(false);
});

// Safari on a Mac gives a pressed button no focus. The window around it gets it (#417).
it("is not busy when the focus is still around the part, as at the press", () => {
  at("window").focus();
  expect(isBusyElsewhere(at("part"), at("window"))).toBe(false);
});

it("is busy after a press on a box outside, even when that box had the focus before", () => {
  at("outside").focus();
  expect(isBusyElsewhere(at("part"), at("outside"))).toBe(true);
});
