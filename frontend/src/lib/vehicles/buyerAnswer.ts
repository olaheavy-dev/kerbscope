import type { MileageAndUlezReport, RecallStatus } from "@/lib/vehicles/auditClient";
import {
  currentPass,
  mileageGap,
  MILEAGE_GAP_SENTENCES,
  motProblem,
  resolveMileageStatus,
  resolveUlezStatus,
  saysNotValid,
  todayInUk,
  type DatedAudit,
} from "@/lib/vehicles/checks";
import { formatDate, withPlainDates } from "@/lib/vehicles/dates";
import { failsBeforePass, isFault, withoutRuleNumber } from "@/lib/vehicles/faults";
import { RECALL_LINES } from "@/lib/vehicles/recalls";
import { motResultTone, severityTone } from "@/lib/vehicles/severity";

// The one place that answers "should I buy it?". Code picks the answer, so the same records always
// give the same words, and both pages show them.

/** "warning" is a problem, "attention" is worth viewing, with a question, "neutral" means something was not checked. */
export type AnswerTone = "clear" | "attention" | "warning" | "neutral";

export const ANSWER_ICON_CLASS: Record<AnswerTone, string> = {
  clear: "text-status-success",
  attention: "text-status-warning",
  warning: "text-status-danger",
  neutral: "text-text-secondary",
};

/** Most important first: the first rule with a finding gives the headline. */
export const RULES = [
  "mileage",
  "faults",
  "recall",
  "mot",
  "unread",
  "incomplete",
  "failed",
  "items",
  "export",
  "record",
  "costs",
  "unknown",
] as const;
export type Rule = (typeof RULES)[number];

export const HEADLINES: Record<Exclude<Rule, "items">, { tone: AnswerTone; headline: string }> = {
  mileage: {
    tone: "warning",
    headline: "Walk away unless the seller can explain the mileage",
  },
  faults: { tone: "warning", headline: "Do not buy it until the MOT faults are fixed" },
  recall: { tone: "warning", headline: "Ask for the safety recall to be fixed before you buy" },
  mot: { tone: "warning", headline: "Ask for a new MOT before you buy" },
  unread: {
    tone: "neutral",
    headline: "We cannot answer yet, because the MOT history could not be checked",
  },
  incomplete: {
    tone: "neutral",
    headline: "We cannot answer yet, because the MOT record is not complete",
  },
  failed: {
    tone: "attention",
    headline: "Worth viewing, but ask why it failed its MOT before it passed",
  },
  export: { tone: "attention", headline: "Worth viewing, but ask why it is marked for export" },
  record: { tone: "attention", headline: "Worth viewing, but check the MOT record first" },
  costs: { tone: "attention", headline: "Worth viewing, but check the running costs" },
  unknown: {
    tone: "neutral",
    headline: "No current problems found, but we could not check everything",
  },
};

export const itemsHeadline = (count: number) =>
  `Worth viewing, but ask about ${count} ${count === 1 ? "item" : "items"} from the last MOT`;

export interface BuyerAnswer {
  /** The rule that gave the headline, or null when nothing was found. */
  rule: Rule | null;
  tone: AnswerTone;
  headline: string;
  /** Every finding, most important first. */
  reasons: string[];
  /** The one that only counts the items on the latest MOT. A place that lists the items can leave it out. */
  itemCount?: string;
  /** How many items the headline names. Only for the rule "items". */
  items?: number;
}

export interface AnswerAudit extends DatedAudit {
  vehicle: DatedAudit["vehicle"] & { markedForExport?: boolean | null };
  recall?: RecallStatus | null;
  verification: Pick<
    MileageAndUlezReport,
    "ulezStatus" | "ulezCompliant" | "ulezReason" | "clockingDetected" | "clockingFlags"
  >;
}

const DAY_MS = 86_400_000;

/**
 * DVLA and DVSA answers are cached apart, so DVLA can know about a test that we have not read. A
 * month's difference allows for small mismatches; a new test moves the date by far more.
 */
export function hasUnreadNewerMot(audit: DatedAudit): boolean {
  const newestRead = audit.motHistory
    .map(({ expiryDate }) => expiryDate)
    .filter((date) => date != null)
    .sort()
    .at(-1);
  const dvla = audit.vehicle.motExpiryDate;
  return Boolean(newestRead && dvla && Date.parse(dvla) - Date.parse(newestRead) > 31 * DAY_MS);
}

function passedReasons(audit: AnswerAudit, latestDate: string): string[] {
  const fail = audit.motHistory.filter(({ result }) => motResultTone(result) === "fail").at(-1);
  return [
    `It passed its latest MOT on ${formatDate(latestDate)}.`,
    ...(fail
      ? [`It failed an earlier test on ${formatDate(fail.completedDate)}, and has passed since.`]
      : []),
  ];
}

export const NOT_CHECKED_SENTENCE =
  "We did not check for money owed on the car, theft or write-offs.";

/** Faults on the last MOT. PRS items were put right at the test station before the result was recorded. */
const openItemsOf = (audit: AnswerAudit) =>
  (audit.motHistory.at(-1)?.defects ?? []).filter(
    (item) => isFault(item) && item.severity.toUpperCase() !== "PRS",
  );

/** The answer as text to copy, with its reasons, every open item and its limits. */
export function answerLines(audit: AnswerAudit): string[] {
  const { headline, reasons } = buyerAnswer(audit);
  const items = openItemsOf(audit).map(({ text }) => withoutRuleNumber(text).replace(/\.$/, ""));
  return [
    headline,
    ...reasons.map((reason) => `- ${reason}`),
    ...(items.length > 0 ? [`On the last MOT: ${items.join("; ")}.`] : []),
    NOT_CHECKED_SENTENCE,
  ];
}

/** What the mileage check found, and the innocent reasons for it. */
export function mileageProblem({
  clockingFlags,
}: Pick<MileageAndUlezReport, "clockingFlags">): string {
  const flags = clockingFlags.map(withPlainDates).join(" ");
  return `${flags || "The mileage went down between two tests."} That can mean clocking, a replaced dial or a typing mistake.`;
}

/** "No current problems" needs every check to have run and found nothing. */
export function buyerAnswer(audit: AnswerAudit, today = todayInUk()): BuyerAnswer {
  const { vehicle, verification } = audit;
  const findings: { rule: Rule; reason: string }[] = [];
  const add = (rule: Rule, reason: string) => findings.push({ rule, reason });

  const mileage = resolveMileageStatus(audit);
  if (mileage === "flagged") {
    add("mileage", mileageProblem(verification));
  } else if (mileage === "not_checked") {
    add(
      "unread",
      "The MOT history could not be checked, so we do not know about faults or mileage.",
    );
  } else if (audit.motHistory.length === 0) {
    add("unknown", "There are no MOT tests on record for this car.");
  } else if (mileage === "not_enough") {
    add("unknown", MILEAGE_GAP_SENTENCES[mileageGap(audit) ?? "too_few"]);
  }

  const latest = audit.motHistory.at(-1);
  let openItems = 0;
  let itemCount: string | undefined;
  if (latest) {
    const date = formatDate(latest.completedDate);
    const result = motResultTone(latest.result);
    if (result === "fail") add("faults", `The latest MOT (${date}) was a fail.`);
    if (result === "unknown") {
      add("incomplete", `The result of the latest MOT (${date}) is not recorded.`);
    }
    const open = openItemsOf(audit);
    openItems = open.length;
    if (open.length > 0) {
      const serious = open.some(({ severity }) => severityTone(severity) === "danger");
      itemCount = `The latest MOT (${date}) recorded ${open.length} ${open.length === 1 ? "item" : "items"}.`;
      add(serious ? "faults" : "items", itemCount);
    }
  }

  // Only a recall that is known changes the answer. DVSA often says "unknown", and the card says so.
  if (audit.recall === "Outstanding") add("recall", RECALL_LINES["to-fix"]);

  const failed = failsBeforePass(audit.motHistory);
  if (failed) add("failed", failed.sentence);

  const problem = motProblem(audit, today);
  const pass = currentPass(audit, today);
  if (problem) {
    add("mot", problem);
  } else if (pass?.expiryDate && saysNotValid(vehicle.motStatus)) {
    add(
      "record",
      `DVLA says the MOT is not valid, but DVSA has a pass on ${formatDate(pass.completedDate)} that lasts until ${formatDate(pass.expiryDate)}. DVLA's record may be behind.`,
    );
  } else if (latest && !pass && vehicle.motStatus.toLowerCase() !== "valid") {
    add("incomplete", "The MOT status is not known.");
  }
  if (hasUnreadNewerMot(audit)) {
    add("incomplete", "DVLA shows a newer MOT that we could not read. It may list new faults.");
  }
  if (vehicle.markedForExport) add("export", "DVLA has it marked for export.");

  const tax = vehicle.taxStatus.toLowerCase();
  if (tax === "sorn") {
    add("costs", "The car is declared off the road (SORN).");
  } else if (tax === "untaxed" || tax.startsWith("not taxed")) {
    add("costs", "The car is not taxed.");
  } else if (tax !== "taxed") {
    add("unknown", "The tax status is not known.");
  } else if (vehicle.taxDueDate && vehicle.taxDueDate < today) {
    add("costs", `The tax was due on ${formatDate(vehicle.taxDueDate)}. Check that it was paid.`);
  }

  const ulez = resolveUlezStatus(verification);
  if (ulez === "non_compliant" || ulez === "probably_non_compliant") {
    add("costs", verification.ulezReason || "It does not meet the ULEZ standard.");
  } else if (ulez === "unknown") {
    // An older API sends no status, and its reason can then say more than we know.
    const why = verification.ulezStatus ? ` ${verification.ulezReason}` : "";
    add("unknown", `The ULEZ status is not known.${why}`);
  }

  findings.sort((a, b) => RULES.indexOf(a.rule) - RULES.indexOf(b.rule));
  const reasons = findings.map(({ reason }) => reason);
  const rule = findings[0]?.rule;
  if (!rule) {
    return {
      rule: null,
      tone: "clear",
      headline: "No current problems on its official records",
      reasons: [
        ...(latest ? passedReasons(audit, latest.completedDate) : []),
        ...(ulez === "probably_compliant" ? [verification.ulezReason] : []),
      ],
    };
  }
  if (rule === "items") {
    return {
      rule,
      tone: "attention",
      headline: itemsHeadline(openItems),
      reasons,
      itemCount,
      items: openItems,
    };
  }
  return { rule, ...HEADLINES[rule], reasons, itemCount };
}
