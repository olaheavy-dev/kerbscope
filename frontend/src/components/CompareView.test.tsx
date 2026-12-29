import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { CompareLimits, CompareQuestions, CompareRows } from "@/components/CompareView";
import type { CarPair } from "@/lib/compare/pair";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const car = (registrationNumber: string, provenance: object) =>
  ({
    vehicle: {
      registrationNumber,
      make: "FORD",
      model: "FIESTA",
      yearOfManufacture: 2017,
      fuelType: "PETROL",
      taxStatus: "Taxed",
      motStatus: "Valid",
      bodyArchetype: "hatchback",
    },
    motHistory: [],
    motHistoryRead: true,
    verification: { ulezStatus: "Compliant", clockingDetected: false, clockingFlags: [] },
    provenance,
  }) as unknown as VehicleAuditResponse;
const MOCK = { vehicleSource: "mock", motSource: "mock" };
const LIVE = { vehicleSource: "live-production", motSource: "live" };

test("each car's name goes with its own check and its own questions", () => {
  const golf = car("LD21 VWI", MOCK);
  Object.assign(golf.vehicle, {
    model: "GOLF",
    yearOfManufacture: 2021,
    markedForExport: true,
  });
  const pair: CarPair = [car("YP17 KRI", MOCK), golf];
  const { container } = render(
    <>
      <CompareRows pair={pair} />
      <CompareQuestions pair={pair} />
    </>,
  );
  const cells = [...container.querySelectorAll('[data-check="Age and fuel"] .grid > div')].map(
    ({ textContent }) => textContent,
  );
  expect(cells).toEqual(["FiestaMade in 2017. Petrol.", "GolfMade in 2021. Petrol."]);
  const asks = (name: string) =>
    within(screen.getByRole("heading", { name: `Ask the seller of the ${name}` }).parentElement!)
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent);
  expect(asks("Golf")).toContain("Why is the car marked for export?");
  // The Fiesta has no question of its own, and every other one is for both sellers.
  expect(screen.queryByRole("heading", { name: "Ask the seller of the Fiesta" })).toBeNull();
  expect(
    within(screen.getByRole("heading", { name: "Ask both sellers" }).parentElement!).getByText(
      "Is any finance still owed on the car?",
    ),
  ).toBeInTheDocument();
});

afterEach(cleanup);

test("one source line when both cars have the same one, and one for each car when not", () => {
  const { rerender } = render(
    <CompareLimits pair={[car("YP17 KRI", MOCK), car("LD21 VWI", MOCK)]} />,
  );
  expect(screen.getByText(/^Sample data, not a real car\. The pictures/)).toBeTruthy();
  rerender(<CompareLimits pair={[car("YP17 KRI", MOCK), car("LD21 VWI", LIVE)]} />);
  expect(
    screen.getByText(/^YP17 KRI: Sample data, not a real car\. LD21 VWI: .*live/),
  ).toBeTruthy();
});
