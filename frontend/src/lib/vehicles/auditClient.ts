export interface DvlaVehicleRecord {
  registrationNumber: string;
  make: string;
  model: string;
  yearOfManufacture: number | null;
  colour: string;
  fuelType: string;
  engineCapacityCc: number | null;
  co2Emissions: number | null;
  euroStatus: string;
  taxStatus: string;
  motStatus: string;
  bodyArchetype: string;
  taxDueDate: string | null;
  motExpiryDate: string | null;
  dateOfLastV5CIssued: string | null;
  markedForExport: boolean | null;
  monthOfFirstRegistration: string | null;
}

export interface MotDefect {
  text: string;
  severity: string;
  zone: string;
}

export interface MotTestRecord {
  testNumber: string;
  completedDate: string;
  result: string;
  odometerMiles: number;
  defects: MotDefect[];
  expiryDate: string | null;
  odometerUnit: string;
  odometerAvailable: boolean;
  completedAtUtc: string | null;
}

export interface MileageAndUlezReport {
  ulezCompliant: boolean;
  ulezReason: string;
  clockingDetected: boolean;
  clockingFlags: string[];
  averageAnnualMiles: number;
}

export interface AuditProvenance {
  vehicleSource: string;
  motSource: string;
}

export interface VehicleAuditResponse {
  vehicle: DvlaVehicleRecord;
  motHistory: MotTestRecord[];
  verification: MileageAndUlezReport;
  provenance: AuditProvenance;
}

export interface QuoteDiffItem {
  id: string;
  description: string;
  exVatGbp: number;
  matchesMotDefect: boolean;
  included: boolean;
}

export interface QuoteVatSummary {
  subtotalExVatGbp: number;
  vatGbp: number;
  totalIncVatGbp: number;
  removedExVatGbp: number;
  savingsIncVatGbp: number;
}

export const UK_VAT_RATE = 0.2;

function roundPennies(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateQuoteVat(items: readonly QuoteDiffItem[]): QuoteVatSummary {
  const includedExVat = items
    .filter((item) => item.included)
    .reduce((sum, item) => sum + item.exVatGbp, 0);
  const removedExVat = items
    .filter((item) => !item.included)
    .reduce((sum, item) => sum + item.exVatGbp, 0);

  const subtotalExVatGbp = roundPennies(includedExVat);
  const vatGbp = roundPennies(subtotalExVatGbp * UK_VAT_RATE);
  const totalIncVatGbp = roundPennies(subtotalExVatGbp + vatGbp);
  const removedExVatGbp = roundPennies(removedExVat);
  const savingsIncVatGbp = roundPennies(removedExVatGbp * (1 + UK_VAT_RATE));

  return {
    subtotalExVatGbp,
    vatGbp,
    totalIncVatGbp,
    removedExVatGbp,
    savingsIncVatGbp,
  };
}

export class VehicleAuditError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "VehicleAuditError";
    this.status = status;
  }
}

export async function fetchVehicleAudit(
  registrationNumber: string,
  signal?: AbortSignal,
): Promise<VehicleAuditResponse> {
  const response = await fetch("/api/v1/vehicles/audit", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ registrationNumber }),
    signal,
  });

  if (!response.ok) {
    let errorMessage = `Vehicle audit failed with HTTP ${response.status}.`;
    try {
      const payload = (await response.json()) as {
        error?: string;
        title?: string;
        errors?: Record<string, string[]>;
      };
      if (payload.error) {
        errorMessage = payload.error;
      } else if (payload.errors) {
        const firstError = Object.values(payload.errors).flat()[0];
        if (firstError) {
          errorMessage = firstError;
        }
      } else if (payload.title) {
        errorMessage = payload.title;
      }
    } catch {
      // Keep status-based fallback message when response body is not JSON.
    }

    throw new VehicleAuditError(errorMessage, response.status);
  }

  return (await response.json()) as VehicleAuditResponse;
}
