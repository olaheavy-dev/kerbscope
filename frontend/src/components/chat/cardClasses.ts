/** The looks that the chat's cards share. They have their own file, so no two cards import each other. */
import type { AnswerTone } from "@/lib/vehicles/buyerAnswer";
import type { SeverityTone } from "@/lib/vehicles/severity";

export const CARD_CLASS =
  "border-border-primary bg-bg-secondary flex min-w-0 flex-col gap-4 rounded-lg border p-[min(1rem,5vw)] sm:p-6";
export const CHIP_CLASS =
  "border-border-secondary bg-bg-secondary text-text-primary hover:bg-surface-hover inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold disabled:cursor-default disabled:opacity-60";
export const MAIN_CHIP_CLASS =
  "bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-bold disabled:cursor-default disabled:opacity-60";
/** The main button of a form in the chat or in a large window. */
export const SUBMIT_CLASS =
  "bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex min-h-13 cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-base font-bold disabled:cursor-default disabled:opacity-60 aria-disabled:cursor-wait aria-disabled:opacity-60";
/** The tinted panel that holds a card's answer. */
export const PANEL_CLASS: Record<AnswerTone, string> = {
  clear: "bg-status-success-soft",
  attention: "bg-status-warning/10",
  warning: "bg-status-danger/10",
  neutral: "bg-bg-tertiary",
};
/** An answer about what a person may ask for. Green is only for "checked and good". */
export const RIGHT_PANEL_CLASS = "bg-accent-soft";
export const SEVERITY_TILE_CLASS: Record<SeverityTone, string> = {
  danger: "bg-status-danger/10",
  warning: "bg-status-warning/10",
  neutral: "bg-bg-tertiary",
};
export const LINK_CLASS =
  "text-text-link inline-flex min-h-11 items-center gap-1.5 underline underline-offset-4";
