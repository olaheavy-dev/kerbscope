import { Activity } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { api } from "@/lib/api/browser";
import type { RightsReport } from "@/lib/rights/rightsForm";
import { VehicleAuditError, fetchVehicleAudit } from "@/lib/vehicles/auditClient";
import { pressAsSoonAsShown } from "@/testing/pressAsSoonAsShown";

import { RightsTool } from "./RightsTool";

vi.mock("@/lib/api/browser", () => ({ api: { GET: vi.fn(), POST: vi.fn() } }));
vi.mock("@/lib/vehicles/auditClient", async (original) => ({
  ...(await original<object>()),
  fetchVehicleAudit: vi.fn(),
}));

const audit = vi.mocked(fetchVehicleAudit);
const writeText = vi.fn();

function apiAnswers(tier: RightsReport["tier"]) {
  vi.mocked(api.POST).mockResolvedValue({
    data: {
      tier,
      daysSincePurchase: 10,
      daysRemainingInCurrentWindow: 20,
      creditCardLiability: "NotCreditCard",
      statutoryCitation: "",
      summary: "",
      lastDayToReject: "2026-04-09",
      lastDayOfSixMonths: "2026-09-09",
    },
    response: new Response(null, { status: 200 }),
  } as never);
}

const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const letter = () => screen.getByLabelText<HTMLTextAreaElement>("Your letter");
const confirm = () => screen.getByRole("checkbox", { name: /^I have read this letter/ });
const copy = () => screen.getByRole("button", { name: /Copy the letter|Letter copied/ });

async function openLetter(
  tier: RightsReport["tier"] = "ShortTermRightToReject",
  payment = "Debit card, bank transfer, cash or a bank loan",
  page = <RightsTool />,
  starts = true,
) {
  apiAnswers(tier);
  const view = render(page);
  choose("A dealer");
  type("When did you get the car?", "2026-03-10");
  type("When did you first notice the fault?", "2026-03-15");
  choose(payment);
  press("Check your rights");
  await screen.findByRole("heading", { name: /^Write to the/ });
  if (starts) press("Start the letter");
  return view;
}

function fillIn() {
  type("What is wrong with the car?", "The gearbox slips out of third gear.");
  type("The car's number plate", "yp17 kri");
  const lender = screen.queryByLabelText("The finance company's name");
  if (lender) {
    fireEvent.change(lender, { target: { value: "Kerb Finance Ltd" } });
    type("Your agreement number", "KF 1234");
  }
  type("The dealer's name", "Kerb Cars Ltd");
  type("Your name", "Sam Driver");
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-20T12:00:00Z") });
  writeText.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  audit.mockReset().mockResolvedValue({
    vehicle: { yearOfManufacture: 2017, make: "FORD", model: "FIESTA" },
    motHistory: [
      { completedDate: "2025-03-14" },
      { completedDate: "2026-03-01" },
      { completedDate: "2026-03-18" },
    ],
  } as never);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("fills in the car, the fault, the dates and the last MOT before the sale", async () => {
  await openLetter();
  fillIn();
  choose("Return the car for a full refund");
  press("Write the letter");
  await waitFor(() => expect(letter()).toHaveFocus());
  expect(letter().value).toBe(`20 March 2026

Dear Kerb Cars Ltd,

2017 Ford Fiesta, number plate YP17KRI

I got this car from you on 10 March 2026. I first noticed a fault on 15 March 2026.

What is wrong: The gearbox slips out of third gear.

The car's last MOT test before I got it was on 1 March 2026.

Because of this fault, the car is not of satisfactory quality, as section 9 of the Consumer Rights Act 2015 requires.

I believe that the fault was there when I got the car.

I am rejecting the car, and I want a full refund under sections 20 and 22 of the Act. Please tell me how you will collect the car. Please pay the refund without undue delay, and within 14 days of agreeing to it, as section 20 says.

Please reply in writing within 14 days.

Yours faithfully,
Sam Driver`);
  expect(screen.getByText(/They must get it by 9 April 2026/)).toBeInTheDocument();
});

it("asks for every missing detail and makes none up", async () => {
  await openLetter();
  press("Write the letter");
  await waitFor(() =>
    expect(screen.getByRole("radio", { name: "Return the car for a full refund" })).toHaveFocus(),
  );
  for (const problem of [
    "Choose what you want.",
    "Enter the car's number plate.",
    "Say what is wrong with the car.",
    "Enter who the letter is to.",
    "Enter your name.",
  ]) {
    expect(screen.getByText(problem)).toBeInTheDocument();
  }
  expect(screen.queryByLabelText("Your letter")).toBeNull();
  expect(audit).not.toHaveBeenCalled();
});

it("goes to the letter's first field when it is started as soon as the answer appears", async () => {
  apiAnswers("ShortTermRightToReject");
  render(<RightsTool />);
  const pressed = pressAsSoonAsShown("Start the letter");
  choose("A dealer");
  type("When did you get the car?", "2026-03-10");
  type("When did you first notice the fault?", "2026-03-15");
  choose("Debit card, bank transfer, cash or a bank loan");
  press("Check your rights");
  const wish = await screen.findByRole("radio", { name: "Return the car for a full refund" });
  await waitFor(() => expect(wish).toHaveFocus());
  expect(pressed()).toBe(1);
});

it("goes to the first field in Safari on a Mac too, where the press leaves the focus around it", async () => {
  const { container } = await openLetter("ShortTermRightToReject", undefined, undefined, false);
  container.tabIndex = -1;
  container.focus();
  press("Start the letter");
  const wish = await screen.findByRole("radio", { name: "Return the car for a full refund" });
  await waitFor(() => expect(wish).toHaveFocus());
});

it("asks for a repair in the first six months, and never for a full refund", async () => {
  await openLetter("SixMonthRepairOrReplace");
  expect(screen.queryByRole("radio", { name: "Return the car for a full refund" })).toBeNull();
  fillIn();
  press("Write the letter");
  await waitFor(() => expect(letter().value).toContain("Please repair or replace the car"));
  expect(letter().value).toContain("treated as there from the start");
  expect(letter().value).toContain("or this kind of car or fault is an exception");
  expect(screen.getByText("Has a repair already failed?")).toBeInTheDocument();
  expect(letter().value).not.toMatch(/rejecting|refund/);
});

it("asks for proof after six months, and does not claim that the law assumes the fault", async () => {
  await openLetter("BeyondSixMonths");
  fillIn();
  press("Write the letter");
  expect(screen.getByText("Say what shows that the fault was there.")).toBeInTheDocument();
  type(/^What shows that the fault was there/, "A report from Hill Garage on 2 March 2026.");
  press("Write the letter");
  await waitFor(() => expect(letter().value).toContain("This shows it: A report from Hill Garage"));
  expect(letter().value).not.toContain("treated as there from the start");
});

it("does not say that a finance customer bought the car from the person they write to", async () => {
  await openLetter("SixMonthRepairOrReplace", "PCP finance");
  fillIn();
  press("Write the letter");
  await waitFor(() =>
    expect(letter().value).toContain("I got this car on PCP finance on 10 March"),
  );
  expect(letter().value).not.toContain("from you");
});

it("ends a finance agreement, and asks for what was paid", async () => {
  await openLetter("ShortTermRightToReject", "Hire purchase (HP)");
  expect(screen.getByRole("heading", { name: "Write to the finance company" })).toBeInTheDocument();
  fillIn();
  choose("Return the car and get back what you have paid");
  press("Write the letter");
  await waitFor(() => expect(letter().value).toContain("ending our agreement"));
  expect(letter().value).toContain("I want back what I have paid.");
  expect(letter().value).not.toContain("full refund");
  expect(letter().value).toContain("Agreement number: KF 1234\nDealer: Kerb Cars Ltd");
});

it("copies only words that were confirmed, and any change asks again", async () => {
  await openLetter("SixMonthRepairOrReplace");
  fillIn();
  press("Write the letter");
  await screen.findByLabelText("Your letter");
  expect(copy()).toBeDisabled();
  fireEvent.click(confirm());
  expect(copy()).toBeEnabled();

  const before = letter().value;
  type("Your letter", `${before} More.`);
  expect(copy()).toBeDisabled();
  type("Your letter", before);
  expect(confirm()).not.toBeChecked();

  fireEvent.click(confirm());
  type("Your name", "Sam B Driver");
  expect(copy()).toBeDisabled();

  fireEvent.click(confirm());
  await act(async () => fireEvent.click(copy()));
  expect(writeText).toHaveBeenCalledExactlyOnceWith(before);
  expect(screen.getByRole("button", { name: "Letter copied" })).toBeInTheDocument();
});

it("explains a number plate that cannot be real", async () => {
  audit.mockRejectedValue(new VehicleAuditError("That is not a UK number plate.", 400));
  await openLetter("SixMonthRepairOrReplace");
  fillIn();
  press("Write the letter");
  await waitFor(() => expect(screen.getByLabelText("The car's number plate")).toHaveFocus());
  expect(screen.getByLabelText("The car's number plate")).toHaveAccessibleDescription(
    "That is not a UK number plate.",
  );
  expect(screen.getByLabelText("The car's number plate").parentElement).toHaveClass(
    "border-status-danger",
  );
  expect(screen.queryByLabelText("Your letter")).toBeNull();
});

it.each([
  [
    404,
    "We could not find that number plate.",
    /We could not find that number plate\. The letter has only/,
  ],
  [503, "down", /We could not read the car's records just now\. The letter has only/],
  [
    429,
    "You have reached today's limit for car checks. You can check more cars after midnight.",
    /today's limit for car checks\. You can check more cars after midnight\. The letter has only/,
  ],
])(
  "still writes the letter without the records (%i), and says so",
  async (status, message, warning) => {
    audit.mockRejectedValue(new VehicleAuditError(message, status));
    await openLetter("SixMonthRepairOrReplace");
    fillIn();
    press("Write the letter");
    await waitFor(() => expect(letter().value).toContain("Car with the number plate YP17KRI"));
    expect(letter().value).not.toContain("MOT");
    expect(letter()).toHaveAccessibleDescription(warning);
  },
);

it("keeps the person's words when a date changes, and asks them to read them again", async () => {
  await openLetter("SixMonthRepairOrReplace");
  fillIn();
  press("Write the letter");
  await screen.findByLabelText("Your letter");
  type("Your letter", "My own words");
  fireEvent.click(confirm());
  press("Change my answers");
  type("When did you first notice the fault?", "2026-03-16");
  expect(screen.queryByLabelText("Your letter")).toBeNull();
  press("Check your rights");
  await screen.findByLabelText("Your letter");
  expect(letter()).toHaveValue("My own words");
  expect(letter()).toHaveAccessibleDescription(/You wrote this before your last check/);
  expect(copy()).toBeDisabled();
});

/** A record that arrives only when the test says so, and fails like fetch when it is cancelled. */
function slowRecord() {
  let arrive = () => {};
  audit.mockImplementation(
    (_plate, signal) =>
      new Promise((resolve, reject) => {
        arrive = () =>
          resolve({ vehicle: { make: "FORD", model: "FIESTA" }, motHistory: [] } as never);
        signal?.addEventListener("abort", () => reject(new DOMException("", "AbortError")));
      }),
  );
  return () => act(async () => arrive());
}

it("writes no letter from old dates when one changes during the wait", async () => {
  slowRecord();
  await openLetter("SixMonthRepairOrReplace");
  fillIn();
  press("Write the letter");
  press("Change my answers");
  await act(async () => type("When did you first notice the fault?", "2026-03-16"));
  press("Check your rights");
  await screen.findByRole("heading", { name: "Write to the dealer" });
  expect(screen.queryByLabelText("Your letter")).toBeNull();
  expect(screen.getByRole("button", { name: "Write the letter" })).toBeInTheDocument();
});

it("can write a letter after the person leaves the page during the wait and returns", async () => {
  const page = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <RightsTool />
    </Activity>
  );
  slowRecord();
  const { rerender } = await openLetter("SixMonthRepairOrReplace", undefined, page("visible"));
  fillIn();
  press("Write the letter");
  await act(async () => rerender(page("hidden")));
  await act(async () => rerender(page("visible")));
  expect(screen.queryByLabelText("Your letter")).toBeNull();
  const arrive = slowRecord();
  press("Write the letter");
  await arrive();
  expect(letter().value).toContain("Kerb Cars Ltd");
});

it.each([
  ["goes on to read the text around the letter", false, false],
  ["presses in Safari on a Mac, where the window has the focus from the press on", true, true],
])("moves to the letter or not when the person %s", async (_, startsAround, moves) => {
  const { container } = await openLetter("SixMonthRepairOrReplace");
  container.tabIndex = -1;
  fillIn();
  const arrive = slowRecord();
  (startsAround ? container : screen.getByRole("button", { name: "Write the letter" })).focus();
  press("Write the letter");
  container.focus();
  await arrive();
  expect(moves ? letter() : container).toHaveFocus();
});

it("keeps words that the person types while the letter is written again", async () => {
  await openLetter("SixMonthRepairOrReplace");
  fillIn();
  press("Write the letter");
  await screen.findByLabelText("Your letter");
  const arrive = slowRecord();
  press("Write it again");
  type("Your letter", "My own words");
  await arrive();
  expect(letter()).toHaveValue("My own words");
});

it("says when an answer changed after the letter was written", async () => {
  await openLetter();
  fillIn();
  choose("Return the car for a full refund");
  press("Write the letter");
  await screen.findByLabelText("Your letter");
  choose("Have it repaired or replaced");
  expect(letter()).toHaveAccessibleDescription(/You changed an answer/);
  press("Write it again");
  await waitFor(() => expect(letter().value).toContain("Please repair or replace the car"));
  expect(letter()).not.toHaveAccessibleDescription();
});

it("goes to the first mistake on the page, and refuses a plate of symbols and a very long fault", async () => {
  await openLetter("SixMonthRepairOrReplace");
  press("Write the letter");
  await waitFor(() => expect(screen.getByLabelText("What is wrong with the car?")).toHaveFocus());
  fillIn();
  type("The car's number plate", "???");
  type("What is wrong with the car?", "x".repeat(1001));
  press("Write the letter");
  expect(screen.getByText("Enter the car's number plate.")).toBeInTheDocument();
  expect(screen.getByText("Use 1,000 characters or fewer.")).toBeInTheDocument();
  expect(audit).not.toHaveBeenCalled();
});

it("says when the MOT history was not read, and leaves out a test on the day of the sale", async () => {
  const vehicle = { make: "FORD", model: "FIESTA" };
  audit.mockResolvedValue({ vehicle, motHistory: [], motHistoryRead: false } as never);
  await openLetter("SixMonthRepairOrReplace");
  fillIn();
  press("Write the letter");
  await waitFor(() =>
    expect(letter()).toHaveAccessibleDescription(/could not read the MOT history/),
  );
  audit.mockResolvedValue({ vehicle, motHistory: [{ completedDate: "2026-03-10" }] } as never);
  press("Write it again");
  await waitFor(() => expect(letter()).not.toHaveAccessibleDescription());
  expect(letter().value).not.toContain("MOT");
});
