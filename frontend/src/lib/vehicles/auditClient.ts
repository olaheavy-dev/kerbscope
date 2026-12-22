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
  included: boolean;
}

export interface QuoteMathReport {
  subtotalExVatGbp: number;
  vatAmountGbp: number;
  totalIncVatGbp: number;
  unmatchedExVatGbp: number;
  potentialSavingsIncVatGbp: number;
}

export interface KnowledgeCitation {
  sectionRef: string;
  title: string;
  canonicalUrl: string;
  licence: string;
}

export interface KnowledgeSearchHit {
  sectionRef: string;
  collection: string;
  title: string;
  content: string;
  score: number;
  lexicalRank: number | null;
  semanticRank: number | null;
  citation: KnowledgeCitation;
}

export interface KnowledgeSearchResponse {
  query: string;
  totalChunksIndexed: number;
  hits: KnowledgeSearchHit[];
}

export interface AgentHandoff {
  fromAgent: string;
  toAgent: string;
  toAgentId: string;
  intent: string;
  reasonCode: string;
}

export interface AgentToolReceipt {
  toolName: string;
  succeeded: boolean;
  summary: string;
  executedAt: string;
}

export interface AgentRunEvent {
  runId: string;
  agentName: string;
  type: string;
  occurredAt: string;
  data: Record<string, unknown>;
}

export interface AgentRunResult {
  runId: string;
  handoff: AgentHandoff;
  status: "Completed" | "PolicyBlocked" | "EvidenceUnavailable" | string;
  summary: string;
  effectiveTools: string[];
  toolReceipts: AgentToolReceipt[];
  citations: KnowledgeCitation[];
  requiresHumanApproval: boolean;
  approvalNote: string | null;
  events: AgentRunEvent[];
  draftLetter: string | null;
}

export interface AgentCraCheckInput {
  purchaseDate: string;
  faultReportedDate: string;
  sellerType: "Dealer" | "Private";
  paymentMethod: "Cash" | "CreditCard" | "PcpFinance" | "HpFinance";
}

export interface AgentRunRequestPayload {
  message: string;
  registrationNumber?: string;
  craInput?: AgentCraCheckInput;
}

export class VehicleAuditError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "VehicleAuditError";
    this.status = status;
  }
}

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const payload = (await response.json()) as {
      error?: string;
      title?: string;
      errors?: Record<string, string[]>;
    };
    if (payload.error) {
      return payload.error;
    }
    if (payload.errors) {
      const firstError = Object.values(payload.errors).flat()[0];
      if (firstError) {
        return firstError;
      }
    }
    if (payload.title) {
      return payload.title;
    }
  } catch {
    // Keep status-based fallback message when response body is not JSON.
  }

  return fallback;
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
    const message = await parseErrorMessage(
      response,
      `Vehicle audit failed with HTTP ${response.status}.`,
    );
    throw new VehicleAuditError(message, response.status);
  }

  return (await response.json()) as VehicleAuditResponse;
}

async function postQuoteMath(
  payload: Array<{ description: string; exVatAmountGbp: number; matchesMotDefect: boolean }>,
  signal?: AbortSignal,
): Promise<QuoteMathReport> {
  const response = await fetch("/api/v1/verifiers/quote-math", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    const message = await parseErrorMessage(
      response,
      `Quote verifier failed with HTTP ${response.status}.`,
    );
    throw new VehicleAuditError(message, response.status);
  }

  return (await response.json()) as QuoteMathReport;
}

export async function verifyQuoteMath(
  items: readonly QuoteDiffItem[],
  signal?: AbortSignal,
): Promise<QuoteMathReport> {
  const keptPayload = items
    .filter((item) => item.included)
    .map((item) => ({
      description: item.description,
      exVatAmountGbp: item.exVatGbp,
      matchesMotDefect: true,
    }));

  const fullPayload = items.map((item) => ({
    description: item.description,
    exVatAmountGbp: item.exVatGbp,
    matchesMotDefect: item.included,
  }));

  const [keptReport, fullReport] = await Promise.all([
    postQuoteMath(keptPayload, signal),
    postQuoteMath(fullPayload, signal),
  ]);

  return {
    subtotalExVatGbp: keptReport.subtotalExVatGbp,
    vatAmountGbp: keptReport.vatAmountGbp,
    totalIncVatGbp: keptReport.totalIncVatGbp,
    unmatchedExVatGbp: fullReport.unmatchedExVatGbp,
    potentialSavingsIncVatGbp: fullReport.potentialSavingsIncVatGbp,
  };
}

export async function searchKnowledgeBase(
  query: string,
  topK = 3,
  signal?: AbortSignal,
): Promise<KnowledgeSearchResponse> {
  const response = await fetch("/api/v1/knowledge/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ query, topK }),
    signal,
  });

  if (!response.ok) {
    const message = await parseErrorMessage(
      response,
      `Knowledge search failed with HTTP ${response.status}.`,
    );
    throw new VehicleAuditError(message, response.status);
  }

  return (await response.json()) as KnowledgeSearchResponse;
}

export async function runAssistant(
  payload: AgentRunRequestPayload,
  signal?: AbortSignal,
): Promise<AgentRunResult> {
  const response = await fetch("/api/v1/assistant/run", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    const message = await parseErrorMessage(
      response,
      `Assistant run failed with HTTP ${response.status}.`,
    );
    throw new VehicleAuditError(message, response.status);
  }

  return (await response.json()) as AgentRunResult;
}
