// One place that decides how an MOT item or result looks, so no page can show a fault as a pass.

export type SeverityTone = "danger" | "warning" | "neutral";

/** Anything we do not recognise stays neutral, never green. */
export function severityTone(severity: string): SeverityTone {
  switch (severity.toUpperCase()) {
    case "DANGEROUS":
    case "MAJOR":
    case "FAIL":
      return "danger";
    case "MINOR":
    case "ADVISORY":
      return "warning";
    default:
      return "neutral";
  }
}

export const SEVERITY_BADGE_CLASS: Record<SeverityTone, string> = {
  danger: "border-status-danger/40 bg-bg-tertiary text-status-danger",
  warning: "border-status-warning/40 bg-bg-tertiary text-status-warning",
  neutral: "border-border-primary bg-bg-tertiary text-text-secondary",
};

export const SEVERITY_PIN_CLASS: Record<SeverityTone, string> = {
  danger: "border-bg-primary bg-status-danger text-text-inverse ring-1 ring-text-primary",
  warning: "border-bg-primary bg-status-warning text-text-inverse ring-1 ring-text-primary",
  neutral: "border-bg-primary bg-text-secondary text-text-inverse ring-1 ring-text-primary",
};

/** A pin on the far side of the 3D car is hollow, with its severity colour on the outline. */
export const HIDDEN_PIN_CLASS: Record<SeverityTone, string> = {
  danger: "data-[hidden=true]:border-status-danger",
  warning: "data-[hidden=true]:border-status-warning",
  neutral: "data-[hidden=true]:border-border-secondary",
};

/** The chosen pin keeps its severity colour and gains a ring. */
export const SELECTED_PIN_CLASS = "ring-text-primary z-10 ring-3";

export type MotResultTone = "pass" | "fail" | "unknown";

/** DVSA sends PASSED and FAILED. Older records may use the short forms. */
export function motResultTone(result: string): MotResultTone {
  switch (result.toUpperCase()) {
    case "PASSED":
    case "PASS":
      return "pass";
    case "FAILED":
    case "FAIL":
      return "fail";
    default:
      return "unknown";
  }
}
