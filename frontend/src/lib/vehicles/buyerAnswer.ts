import type { MileageAndUlezReport } from "@/lib/vehicles/auditClient";
import {
  currentPass,
  MILEAGE_NOT_CHECKED_SENTENCE,
  motProblem,
  resolveMileageStatus,
  resolveUlezStatus,
  saysNotValid,
  todayInUk,
  type DatedAudit,
} from "@/lib/vehicles/checks";
import { formatDate, withPlainDates } from "@/lib/vehicles/dates";
import { motResultTone, severityTone } from "@/lib/vehicles/severity";

// The one place that answers "should I buy it?". Code picks the answer, so the same records always
// give the same words, and both pages show them.

/** "warning" is a problem, "attention" is worth a look, "neutral" means something was not checked. */
export type AnswerTone = "clear" | "attention" | "warning" | "neutral";

export const ANSWER_ICON_CLASS: Record<AnswerTone, string> = {
  clear: "text-accent-primary",
  attention: "text-status-warning",
  warning: "text-status-danger",
  neutral: "text-text-secondary",
};

/** Most important first: the first rule with a finding gives the headline. */
const RULES = [
  "mileage",
  "faults",
  "mot",
  "unread",
  "items",
  "record",
  "costs",
  "unknown",
] as const;
type Rule = (typeof RULES)[number];

const HEADLINES: Record<Exclude<Rule, "items">, { tone: AnswerTone; headline: string }> = {
  mileage: {
    tone: "warning",
    headline: "Walk away unless the seller can explain the mileage",
  },
  faults: { tone: "warning", headline: "Do not buy it until the MOT faults are fixed" },
  mot: { tone: "warning", headline: "Ask for a new MOT before you buy" },
  unread: {
    tone: "neutral",
    headline: "We cannot answer yet, because the MOT history could not be checked",
  },
  record: { tone: "attention", headline: "Worth a look, but check the MOT record first" },
  costs: { tone: "attention", headline: "Worth a look, but check the running costs" },
  unknown: {
    tone: "neutral",
    headline: "Nothing worrying found, but we could not check everything",
  },
};

const NAMED_ITEMS = 3;

export interface BuyerAnswer {
  tone: AnswerTone;
  headline: string;
  /** Every finding, most important first. */
  reasons: string[];
}

export interface AnswerAudit extends DatedAudit {
  verification: Pick<
    MileageAndUlezReport,
    "ulezStatus" | "ulezCompliant" | "ulezReason" | "clockingDetected" | "clockingFlags"
  >;
}

/** "Nothing worrying" needs every check to have run and found nothing. */
export function buyerAnswer(audit: AnswerAudit, today = todayInUk()): BuyerAnswer {
  const { vehicle, verification } = audit;
  const findings: { rule: Rule; reason: string }[] = [];
  const add = (rule: Rule, reason: string) => findings.push({ rule, reason });

  const mileage = resolveMileageStatus(audit);
  if (mileage === "flagged") {
    const flags = verification.clockingFlags.map(withPlainDates).join(" ");
    add(
      "mileage",
      `${flags || "The mileage went down between two tests."} That can mean clocking, a changed dial or a typing mistake.`,
    );
  } else if (mileage === "not_checked") {
    add("unread", MILEAGE_NOT_CHECKED_SENTENCE);
  } else if (mileage === "not_enough") {
    add("unknown", "There are not enough mileage readings to compare.");
  }

  const latest = audit.motHistory.at(-1);
  let openItems = 0;
  if (latest) {
    const date = formatDate(latest.completedDate);
    const result = motResultTone(latest.result);
    if (result === "fail") add("faults", `The latest MOT (${date}) was a fail.`);
    if (result === "unknown") {
      add("unknown", `The result of the latest MOT (${date}) is not recorded.`);
    }
    // PRS items were put right at the test station before the result was recorded.
    const open = latest.defects.filter(({ severity }) => severity.toUpperCase() !== "PRS");
    openItems = open.length;
    if (open.length > 0) {
      const serious = open.some(({ severity }) => severityTone(severity) === "danger");
      const named = open.slice(0, NAMED_ITEMS).map(({ text }) => text.replace(/\.$/, ""));
      const more = open.length - named.length;
      add(
        serious ? "faults" : "items",
        `The latest MOT (${date}) recorded ${open.length} ${open.length === 1 ? "item" : "items"}: ${named.join("; ")}${more > 0 ? `; and ${more} more` : ""}.`,
      );
    }
  }

  const problem = motProblem(audit, today);
  const pass = currentPass(audit, today);
  if (problem) {
    add("mot", problem);
  } else if (pass?.expiryDate && saysNotValid(vehicle.motStatus)) {
    add(
      "record",
      `DVLA says the MOT is not valid, but DVSA has a pass on ${formatDate(pass.completedDate)} that lasts until ${formatDate(pass.expiryDate)}. DVLA's record may be behind.`,
    );
  } else if (!pass && vehicle.motStatus.toLowerCase() !== "valid") {
    add("unknown", "The MOT status is not known.");
  }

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
  if (ulez === "non_compliant") {
    add("costs", `It does not meet the ULEZ standard. ${verification.ulezReason}`);
  } else if (ulez === "unknown") {
    add("unknown", `The ULEZ status is not known. ${verification.ulezReason}`);
  }

  findings.sort((a, b) => RULES.indexOf(a.rule) - RULES.indexOf(b.rule));
  const reasons = findings.map(({ reason }) => reason);
  const rule = findings[0]?.rule;
  if (!rule) {
    return {
      tone: "clear",
      headline: "Nothing worrying on its records",
      reasons: latest ? [`It passed its latest MOT on ${formatDate(latest.completedDate)}.`] : [],
    };
  }
  if (rule === "items") {
    return {
      tone: "attention",
      headline: `Worth a look, but ask about ${openItems} ${openItems === 1 ? "thing" : "things"} from the last MOT`,
      reasons,
    };
  }
  return { ...HEADLINES[rule], reasons };
}
