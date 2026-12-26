import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { ComparePage } from "@/components/ComparePage";
import { setCarPair } from "@/lib/compare/pair";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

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

afterEach(() => {
  cleanup();
  act(() => setCarPair(null));
});

test("one source line when both cars have the same one, and one for each car when not", () => {
  setCarPair([car("YP17 KRI", MOCK), car("LD21 VWI", MOCK)]);
  render(<ComparePage />);
  expect(screen.getByText(/^Sample data, not a real car\. The pictures/)).toBeTruthy();
  act(() => setCarPair([car("YP17 KRI", MOCK), car("LD21 VWI", LIVE)]));
  expect(
    screen.getByText(/^YP17 KRI: Sample data, not a real car\. LD21 VWI: .*live/),
  ).toBeTruthy();
});
