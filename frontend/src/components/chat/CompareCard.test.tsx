import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Activity } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { CompareCard } from "@/components/chat/CompareCard";
import { DetailsDialog } from "@/components/DetailsDialog";
import type { CarPair } from "@/lib/compare/pair";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

afterEach(cleanup);

const car = (registrationNumber: string, model: string) =>
  ({
    vehicle: {
      registrationNumber,
      make: "FORD",
      model,
      yearOfManufacture: 2017,
      taxStatus: "Taxed",
      motStatus: "Valid",
      bodyArchetype: "hatchback",
      markedForExport: false,
    },
    motHistory: [],
    motHistoryRead: true,
    verification: {
      ulezStatus: "Compliant",
      ulezCompliant: true,
      ulezReason: "",
      clockingDetected: false,
      clockingFlags: [],
      averageAnnualMiles: null,
    },
    provenance: { vehicleSource: "mock", motSource: "mock" },
  }) as unknown as VehicleAuditResponse;

it("takes the focus once, and not again when the person comes back to the page", () => {
  const pair: CarPair = [car("YP17 KRI", "FIESTA"), car("LD21 VWI", "FOCUS")];
  const page = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <CompareCard pair={pair} busy={false} onOpen={vi.fn()} onChange={vi.fn()} />
    </Activity>
  );
  const { rerender } = render(page("visible"));
  const card = screen.getByRole("article");
  expect(card).toHaveFocus();
  card.blur();
  rerender(page("hidden"));
  rerender(page("visible"));
  expect(document.body).toHaveFocus();
});

it.each([
  ["around the card, as Safari does after a press", "turn", true],
  ["in the question box", "box", false],
])("with the focus %s", (_, place, takesFocus) => {
  const pair: CarPair = [car("YP17 KRI", "FIESTA"), car("LD21 VWI", "FOCUS")];
  const page = (isCompared: boolean) => (
    <>
      <section data-testid="turn" tabIndex={-1}>
        {isCompared ? (
          <CompareCard pair={pair} busy={false} onOpen={vi.fn()} onChange={vi.fn()} />
        ) : null}
      </section>
      <input data-testid="box" />
    </>
  );
  const { rerender } = render(page(false));
  screen.getByTestId(place).focus();
  rerender(page(true));
  expect(screen.getByRole("article") === document.activeElement).toBe(takesFocus);
});

it("closes on a press beside the window, but not when a selection ends there", () => {
  render(
    <DetailsDialog title="Two cars">
      <p>Ask the seller</p>
    </DetailsDialog>,
  );
  fireEvent.click(screen.getByRole("button", { name: "View details" }));
  const dialog = screen.getByRole("dialog");
  // The browser sends the click to the dialog when the press began inside it and ended beside it.
  fireEvent.pointerDown(screen.getByText("Ask the seller"));
  fireEvent.click(dialog);
  expect(dialog).toHaveAttribute("open");
  fireEvent.pointerDown(dialog);
  fireEvent.click(dialog);
  expect(dialog).not.toHaveAttribute("open");
});
