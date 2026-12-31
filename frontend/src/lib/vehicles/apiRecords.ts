import type { components } from "@/lib/api/schema";
import type {
  AgentRunResult,
  FailedPartName,
  SimilarCars,
  VehicleAuditResponse,
} from "./auditClient";
import { FAILED_PART_ICONS } from "./carParts";

type Schemas = components["schemas"];

// ASP.NET accepts integer strings too. Never turn an empty value into a zero.
function integer(value: number | string): number {
  if (typeof value !== "number" && (typeof value !== "string" || !/^-?\d+$/.test(value)))
    throw new TypeError("Invalid count");
  const result = Number(value);
  if (!Number.isSafeInteger(result)) throw new TypeError("Invalid count");
  return result;
}

const optional = (value: number | string | null | undefined) =>
  value == null ? null : integer(value);

function knownPart(part: string): part is FailedPartName {
  return Object.hasOwn(FAILED_PART_ICONS, part);
}

function similarCars(record: Schemas["SimilarCarsResult"]): SimilarCars {
  return {
    status: record.status,
    model: record.model ?? null,
    age: optional(record.age),
    year: optional(record.year),
    tests: optional(record.tests),
    failed: optional(record.failed),
    allTests: optional(record.allTests),
    allFailed: optional(record.allFailed),
    milesLow: optional(record.milesLow),
    milesHigh: optional(record.milesHigh),
    parts:
      record.parts?.map(({ part, failed }) => {
        if (!knownPart(part)) throw new TypeError("Unknown part");
        return { part, failed: integer(failed) };
      }) ?? null,
    byAge:
      record.byAge?.map((row) => ({
        age: integer(row.age),
        tests: integer(row.tests),
        failed: integer(row.failed),
        allTests: integer(row.allTests),
        allFailed: integer(row.allFailed),
      })) ?? null,
  };
}

export function auditRecord(data: Schemas["VehicleAuditResponse"]): VehicleAuditResponse {
  const { vehicle, verification, modelRecalls } = data;
  return {
    ...data,
    vehicle: {
      ...vehicle,
      yearOfManufacture: optional(vehicle.yearOfManufacture),
      engineCapacityCc: optional(vehicle.engineCapacityCc),
      co2Emissions: optional(vehicle.co2Emissions),
      taxDueDate: vehicle.taxDueDate ?? null,
      motExpiryDate: vehicle.motExpiryDate ?? null,
      dateOfLastV5CIssued: vehicle.dateOfLastV5CIssued ?? null,
      markedForExport: vehicle.markedForExport ?? null,
      monthOfFirstRegistration: vehicle.monthOfFirstRegistration ?? null,
    },
    motHistory: data.motHistory.map((test) => ({
      ...test,
      odometerMiles: integer(test.odometerMiles),
      expiryDate: test.expiryDate ?? null,
      completedAtUtc: test.completedAtUtc ?? null,
    })),
    verification: {
      ...verification,
      averageAnnualMiles: integer(verification.averageAnnualMiles),
      ulezCompliant: verification.ulezCompliant ?? false,
    },
    modelRecalls: modelRecalls
      ? {
          ...modelRecalls,
          model: modelRecalls.model ?? null,
          readOn: modelRecalls.readOn ?? null,
          items:
            modelRecalls.items?.map((item) => ({
              ...item,
              vehicleCount: optional(item.vehicleCount),
            })) ?? null,
        }
      : null,
    similarCars: data.similarCars ? similarCars(data.similarCars) : null,
  };
}

export function assistantRecord(data: Schemas["AgentRunResult"]): AgentRunResult {
  const { card, earlier } = data;
  return {
    ...data,
    draftLetter: data.draftLetter ?? null,
    earlier: earlier ? { ...earlier, number: integer(earlier.number) } : undefined,
    goesOnFrom: optional(data.goesOnFrom) ?? undefined,
    card: card
      ? {
          ...card,
          car: card.car
            ? { ...card.car, yearOfManufacture: optional(card.car.yearOfManufacture) }
            : null,
        }
      : card,
  };
}
