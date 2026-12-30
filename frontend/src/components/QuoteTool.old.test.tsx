import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import type { api } from "@/lib/api/browser";

import { QuoteTool } from "./QuoteTool";

// Edits, checks, failures and undo in many orders (#517). After each one, whatever shows without a mark is
// what a check of the form as it is now would say, and nothing marked can be copied. The orders come from a
// fixed seed, so a failure can be run again.

/** The sums and the MOT reads that have not been answered yet. */
const sums: ((isRefused: boolean) => void)[] = [];
const reads: (() => void)[] = [];

vi.mock("@/lib/api/browser", async () => {
  const { api: client } = await import("@/lib/api/browserForTests");
  return {
    api: {
      ...client,
      POST: (...args: Parameters<typeof api.POST>) => {
        if (args[0] !== "/v1/verifiers/quote-check") return client.POST(...args);
        const { lines } = (args[1] as { body: { lines: { amountGbp: number }[] } }).body;
        const total = lines.reduce((sum, line) => sum + line.amountGbp, 0);
        return new Promise((resolve) =>
          sums.push((isRefused) =>
            resolve(
              isRefused
                ? { error: { error: "Too many checks." }, response: new Response(null) }
                : {
                    data: {
                      subtotalExVatGbp: total,
                      vatAmountGbp: 0,
                      totalGbp: total,
                      vatDifferenceGbp: null,
                      totalDifferenceGbp: null,
                      result: "NoTotalGiven",
                    },
                  },
            ),
          ),
        );
      },
    },
  };
});

/** Each plate has its own day and its own fault. */
const CARS = {
  YP17KRI: { day: "2026-03-14", said: "14 March 2026", fault: "Nearside front brake disc worn" },
  LD21VWI: { day: "2025-11-02", said: "2 November 2025", fault: "Offside rear tyre worn" },
};
const WORDS = ["Front brake discs", "Rear tyre"];
const PRICES = ["100", "250"];

function auditOf(plate: keyof typeof CARS) {
  const { day, fault } = CARS[plate];
  return {
    vehicle: {
      registrationNumber: plate,
      make: "FORD",
      model: "FIESTA",
      yearOfManufacture: 2017,
      bodyArchetype: "Hatchback",
      colour: "BLUE",
      motStatus: "Valid",
      taxStatus: "Taxed",
      fuelType: "PETROL",
      euroStatus: "EURO 6",
      engineCapacityCc: 998,
      co2Emissions: 99,
      taxDueDate: null,
      motExpiryDate: null,
      dateOfLastV5CIssued: null,
      markedForExport: false,
      monthOfFirstRegistration: null,
    },
    motHistory: [
      {
        testNumber: "1",
        completedDate: day,
        result: "PASSED",
        odometerMiles: 100,
        defects: [{ text: fault, severity: "ADVISORY", zone: "general" }],
      },
    ],
    motHistoryRead: true,
    verification: {
      averageAnnualMiles: 6000,
      ulezReason: "",
      clockingDetected: false,
      clockingFlags: [],
    },
    provenance: { vehicleSource: "mock", motSource: "mock" },
  };
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const PLATE = "Number plate (optional)";
const WORK = "What is it for? (optional)";
const PRICE = "Price, in pounds";

const MOVES = [
  () => type(PRICE, PRICES[0]!),
  () => type(PRICE, PRICES[1]!),
  () => type(WORK, WORDS[0]!),
  () => type(WORK, WORDS[1]!),
  () => type(PLATE, "YP17KRI"),
  () => type(PLATE, "LD21VWI"),
  () => fireEvent.click(screen.getByRole("button", { name: "Check the quote" })),
  () => fireEvent.click(screen.getByRole("button", { name: "Check the quote" })),
  () => sums.shift()?.(false),
  () => sums.shift()?.(true),
  () => reads.shift()?.(),
  () => {
    const write = screen.queryByRole("button", { name: /^Write (the message|it again)/ });
    if (write) fireEvent.click(write);
  },
];

function rules(after: string) {
  const changed = screen.queryByText("You changed the quote") !== null;
  const price = field(PRICE).value;
  const words = field(WORK).value;
  const car = CARS[field(PLATE).value as keyof typeof CARS];

  const heading = screen.queryByRole("heading", { name: /^The total should be/ });
  if (heading && !changed) expect(heading.textContent, after).toContain(`£${price}.00`);

  const match = screen.queryByTestId("line-match");
  if (match && !within(match).queryByText("From before your change")) {
    // The note is the one that these words and this car give.
    const isAboutIt = car.fault.toLowerCase().includes(words === WORDS[0] ? "brake" : "tyre");
    expect(within(match).queryByText(car.fault) !== null, after).toBe(isAboutIt);
  }
  const above = screen.queryByText(/^The last MOT was on/);
  if (above && !above.classList.contains("invisible")) {
    expect(above.textContent, after).toContain(car.said);
  }

  // A wait for the MOT ends: there is a read that can still answer it.
  if (screen.queryByText("Checking the last MOT...")) {
    expect(reads.length, after).toBeGreaterThan(0);
  }

  const confirm = screen.queryByRole("checkbox", { name: /^I have read this message/ });
  if (confirm && changed) expect(confirm, after).toBeDisabled();
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function orderOf(seed: number, length: number): number[] {
  let state = seed;
  return Array.from({ length }, () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * MOVES.length);
  });
}

it.each(Array.from({ length: 40 }, (_, index) => index + 1))(
  "shows nothing old without its mark, in order %i",
  async (seed) => {
    sums.length = 0;
    reads.length = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_, init) => {
      const { registrationNumber } = JSON.parse(init!.body as string) as {
        registrationNumber: keyof typeof CARS;
      };
      return new Promise((resolve, reject) => {
        const answer = () => resolve(Response.json(auditOf(registrationNumber)));
        reads.push(answer);
        // A read that was stopped can answer no more.
        init?.signal?.addEventListener("abort", () => {
          reads.splice(reads.indexOf(answer) >>> 0, reads.includes(answer) ? 1 : 0);
          reject(new DOMException("", "AbortError"));
        });
      });
    });
    render(<QuoteTool />);
    type(PLATE, "YP17KRI");
    type(WORK, WORDS[0]!);
    type(PRICE, PRICES[0]!);
    const done: number[] = [];
    for (const move of orderOf(seed, 30)) {
      done.push(move);
      await act(async () => {
        MOVES[move]!();
      });
      rules(`after moves ${done.join(", ")}`);
    }
  },
);
