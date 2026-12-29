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

// Safari on a Mac gives a pressed button no focus. The window around it gets it (#417).
it.each([
  ["a button inside the part", "inside", false],
  ["the window around the part", "window", false],
  ["a button beside the part", "beside", true],
  ["a box outside the window", "outside", true],
])("knows if the person is busy elsewhere, with the focus on %s", (_, id, busy) => {
  at(id).focus();
  expect(document.activeElement).toBe(at(id));
  expect(isBusyElsewhere(at("part"))).toBe(busy);
});

it("is not busy when nothing has the focus", () => {
  expect(isBusyElsewhere(at("part"))).toBe(false);
  expect(isBusyElsewhere(null)).toBe(false);
});
