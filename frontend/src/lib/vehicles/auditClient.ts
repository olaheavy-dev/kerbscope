import { auditRecord, assistantRecord } from "./apiRecords";
import { api } from "@/lib/api/browser";
import { referenceOf } from "@/lib/api/reference";
import type { components } from "@/lib/api/schema";
import type { AnswerCard } from "@/lib/assistant/answerCard";
import type { HelpTopic } from "@/lib/assistant/topics";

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
  /** DVLA's type of vehicle. "M1" is a car. */
  typeApproval?: string | null;
}

export type MotDefect = components["schemas"]["MotDefect"];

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
  /** Absent when an older API answers, for example during a deploy. */
  ulezStatus?:
    "Compliant" | "NotCompliant" | "ProbablyCompliant" | "ProbablyNotCompliant" | "Unknown";
  ulezCompliant: boolean;
  ulezReason: string;
  clockingDetected: boolean;
  clockingFlags: string[];
  averageAnnualMiles: number;
}

export interface AuditProvenance {
  vehicleSource: string;
  motSource: string;
  /** When the older of the two records was fetched. Absent for sample cars. */
  fetchedAtUtc?: string | null;
}

/** What DVSA says about this car. "Unknown" is the usual answer, and never a clean one. */
export type RecallStatus = NonNullable<components["schemas"]["RecallStatus"]>;

/** One recall from DVSA's file, in DVSA's own words. */
export interface ModelRecall {
  number: string;
  launchedOn: string;
  listedFor: string[];
  defect: string;
  remedy: string;
  vehicleCount: number | null;
  saysDoNotDrive: boolean;
  hasBuildDates: boolean;
}

/** The recalls that may apply to a car of this model and age. */
export interface ModelRecalls {
  status: "Ready" | "ModelNotFound" | "Unavailable";
  model: string | null;
  readOn: string | null;
  items: ModelRecall[] | null;
}

/** The parts that the API counts. SimilarCarsTable.cs has the same list: change both together. */
export type FailedPartName =
  | "brakes"
  | "tyres"
  | "suspension"
  | "lights"
  | "view"
  | "leaks"
  | "shafts"
  | "body"
  | "steering"
  | "belts"
  | "wheels";

/** What DVSA's open MOT results say about cars of the same make, model and age. Never about this car. */
export interface SimilarCars {
  status: "NotRead" | "NoMot" | "AgeNotKnown" | "ModelNotKnown" | "TooFewTests" | "Ready";
  model: string | null;
  age: number | null;
  year: number | null;
  tests: number | null;
  failed: number | null;
  allTests: number | null;
  allFailed: number | null;
  milesLow: number | null;
  milesHigh: number | null;
  /** Most failures first. */
  parts: Array<{ part: FailedPartName; failed: number }> | null;
  byAge: Array<{
    age: number;
    tests: number;
    failed: number;
    allTests: number;
    allFailed: number;
  }> | null;
}

export interface VehicleAuditResponse {
  vehicle: DvlaVehicleRecord;
  motHistory: MotTestRecord[];
  /** False when no history was read, so an empty list does not mean there are no tests. */
  motHistoryRead?: boolean;
  /** DVSA's first MOT date for a new registration. Absent from an older API. */
  motTestDueDate?: components["schemas"]["VehicleAuditResponse"]["motTestDueDate"];
  /** Null when DVSA said nothing, and absent from an older API. */
  recall?: RecallStatus | null;
  /** Absent from an older API. */
  modelRecalls?: ModelRecalls | null;
  /** Absent from an older API. */
  similarCars?: SimilarCars | null;
  verification: MileageAndUlezReport;
  provenance: AuditProvenance;
}

export type KnowledgeCitation = components["schemas"]["RagCitation"];

export type AgentHandoff = components["schemas"]["AgentHandoff"];

export type AgentToolReceipt = components["schemas"]["AgentToolReceipt"];

export type EarlierFact = Omit<components["schemas"]["EarlierFact"], "number"> & {
  /** The number of the question in `history` that it is about. */
  number: number;
};

export interface AgentRunEvent {
  runId: string;
  agentName: string;
  type: string;
  occurredAt: string;
  data: Record<string, unknown>;
}

/** A passage in short words, with its full text when there is more to read. */
export type GuidePassage = components["schemas"]["GuidePassage"];
export type PassageWords = components["schemas"]["PassageWords"];

export interface AgentRunResult {
  runId: string;
  handoff: AgentHandoff;
  status:
    | "Completed"
    | "PolicyBlocked"
    | "EvidenceUnavailable"
    | "TopicNeeded"
    | "OffTopic"
    | "Greeting"
    | "LimitReached"
    | string;
  summary: string;
  effectiveTools: string[];
  toolReceipts: AgentToolReceipt[];
  citations: KnowledgeCitation[];
  requiresHumanApproval: boolean;
  approvalNote: string | null;
  events: AgentRunEvent[];
  draftLetter: string | null;
  synthesisMode?: string;
  modelId?: string | null;
  verificationPassed?: boolean;
  verificationReasonCode?: string;
  /** The checked facts that the summary shows, by id. */
  factIds?: string[];
  /** The passages of our sources that the summary shows (#539). Missing from an older API. */
  guides?: GuidePassage[];
  /** The number of the question in `history` that says what this one was about. */
  goesOnFrom?: number | null;
  /** The fact of an earlier question, for a new one such as "is that dangerous?". Absent from an older API. */
  earlier?: EarlierFact | null;
  /** The same facts for the page to draw. Missing for an answer that is not about a car, or from an older API. */
  card?: AnswerCard | null;
  /** The recall card takes the summary's place. Absent from an older API, which also saves the summary. */
  showsRecallCard?: boolean;
  /** What a person sends back to save this answer. Missing for a reply that is no answer, and from an older API. */
  saveSeal?: components["schemas"]["SealedAnswer"] | null;
}

export interface AgentRunRequestPayload {
  message: string;
  registrationNumber?: string;
  /** Set by a button that says what the person needs, so no AI chooses. */
  topic?: HelpTopic;
  /** The words ask about safety recalls, so the recall card can take the answer's place. */
  recallQuestion?: boolean;
  /** The last questions of this chat, oldest first: see lib/chat/earlier.ts. */
  history?: components["schemas"]["EarlierQuestion"][];
}

/** What Kerbscope could not do, in one sentence, and what the person can know or do about it. */
export type Failure = { title: string; line?: string };

const inWords = ({ title, line }: Failure) => (line ? `${title} ${line}` : title);

export class VehicleAuditError extends Error {
  readonly status: number;
  /** For our logs, when the API sent one. */
  readonly reference?: string;
  /** Only when Kerbscope or a service behind it failed. A refusal, such as a wrong plate or a limit, has none. */
  readonly failure?: Failure;

  constructor(words: string | Failure, status: number, reference?: string) {
    super(typeof words === "string" ? words : inWords(words));
    if (typeof words !== "string") this.failure = words;
    this.name = "VehicleAuditError";
    this.status = status;
    this.reference = reference;
  }
}

function errorMessage(payload: unknown, status: number, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  if ("error" in payload && typeof payload.error === "string" && payload.error)
    return payload.error;
  if ("errors" in payload && payload.errors && typeof payload.errors === "object") {
    const first = Object.values(payload.errors).flat()[0];
    if (typeof first === "string" && first) return first;
  }
  if (status < 500 && "title" in payload && typeof payload.title === "string" && payload.title)
    return payload.title;
  return fallback;
}

const ASSISTANT_FAILED: Failure = {
  title: "Kerbscope could not answer just now.",
  line: "Your car checks are not affected.",
};
export const AUDIT_FAILED: Failure = {
  title: "We could not check this car just now.",
  line: "Try again in a few minutes.",
};

/** DVLA or DVSA failed. The API sends its sentences apart, because it knows where they end (ProviderException.cs). */
function providerFailure(payload: unknown): Failure | undefined {
  const { title, line } = (payload ?? {}) as { title?: unknown; line?: unknown };
  return typeof title === "string" && typeof line === "string" ? { title, line } : undefined;
}

function auditError(payload: unknown, status: number) {
  const ours = status >= 500 ? (providerFailure(payload) ?? AUDIT_FAILED) : AUDIT_FAILED;
  const words = errorMessage(payload, status, inWords(ours));
  return new VehicleAuditError(
    words === inWords(ours) ? ours : words,
    status,
    referenceOf(payload),
  );
}

function assistantError(payload: unknown, status: number) {
  const ours = inWords(ASSISTANT_FAILED);
  const words = status >= 500 ? ours : errorMessage(payload, status, ours);
  return new VehicleAuditError(
    words === ours ? ASSISTANT_FAILED : words,
    status,
    referenceOf(payload),
  );
}

export async function fetchVehicleAudit(
  registrationNumber: string,
  signal?: AbortSignal,
): Promise<VehicleAuditResponse> {
  const { data, error, response } = await api.POST("/v1/vehicles/audit", {
    body: { registrationNumber },
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) throw auditError(error, response.status);
  if (!data) throw new VehicleAuditError(AUDIT_FAILED, 502);
  return auditRecord(data);
}

export async function runAssistant(
  payload: AgentRunRequestPayload,
  signal?: AbortSignal,
): Promise<AgentRunResult> {
  const { data, error, response } = await api.POST("/v1/assistant/run", {
    body: { dealerLetter: false, recallQuestion: false, ...payload },
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) throw assistantError(error, response.status);
  if (!data) throw new VehicleAuditError(ASSISTANT_FAILED, 502);
  return assistantRecord(data);
}

export interface AssistantStreamHandlers {
  onEvent?: (event: AgentRunEvent) => void;
  onTextDelta?: (delta: string) => void;
}

export async function runAssistantStream(
  payload: AgentRunRequestPayload,
  handlers: AssistantStreamHandlers = {},
  signal?: AbortSignal,
): Promise<AgentRunResult> {
  const response = await fetch("/api/v1/assistant/stream", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream, application/json",
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (response.status === 404 || response.status === 405) {
    return runAssistant(payload, signal);
  }

  if (!response.ok) {
    throw assistantError(await response.json().catch(() => null), response.status);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream") || !response.body) {
    return (await response.json()) as AgentRunResult;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: AgentRunResult | null = null;
  let reference: string | undefined;

  const processBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = "";
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice("event:".length).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice("data:".length).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");

    try {
      const parsed = JSON.parse(rawData) as unknown;
      if (eventName === "final-result") {
        finalResult = parsed as AgentRunResult;
        return;
      }

      // The answer broke after it had started. This event has only the reference.
      if (eventName === "error") {
        reference = referenceOf(parsed);
        return;
      }

      const evt = parsed as AgentRunEvent;
      handlers.onEvent?.(evt);
      if (eventName === "text-delta" && typeof evt.data?.delta === "string") {
        handlers.onTextDelta?.(evt.data.delta);
      }
    } catch {
      // Ignore malformed SSE frames gracefully.
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\r?\n\r?\n/);
    buffer = parts.pop() ?? "";
    for (const block of parts) {
      if (block.trim()) processBlock(block);
    }
  }

  if (buffer.trim()) {
    processBlock(buffer);
  }

  if (!finalResult) {
    throw new VehicleAuditError(ASSISTANT_FAILED, 502, reference);
  }

  return finalResult;
}

/** The made-up cars to offer: an empty list when real records are used, and null when we cannot tell. */
export async function fetchSamplePlates(signal?: AbortSignal): Promise<string[] | null> {
  try {
    const { data } = await api.GET("/v1/vehicles/sample-cars", { signal });
    return data?.plates ?? null;
  } catch {
    return null;
  }
}
