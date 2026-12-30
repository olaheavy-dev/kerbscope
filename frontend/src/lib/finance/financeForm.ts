import type { components } from "@/lib/api/schema";

import { readAmount, readCount, readPercent } from "./typed";

export type FinanceRequest = components["schemas"]["FinanceCheckRequest"];
export type FinanceReport = components["schemas"]["FinanceCheckReport"];

// Every word here is in the approved design, docs/design-review/2026-review/finance/direction-a.html. The owner
// approved them on 29 December 2026, so a change needs a new answer.

export const GROUPS = [
  {
    title: "The payments",
    isOptional: false,
    fields: ["deposit", "contribution", "monthly", "term", "balloon", "fee"],
  },
  {
    title: "What the offer says",
    isOptional: true,
    fields: ["carPrice", "printedTotal", "apr", "extras"],
  },
  {
    title: "If the agreement has started",
    isOptional: true,
    fields: ["monthsPaid", "missedCount"],
  },
] as const;

export type Field = (typeof GROUPS)[number]["fields"][number];
/** What the person typed, as they typed it. */
export type FinanceForm = Readonly<Record<Field, string>>;
export type Problems = ReadonlyMap<Field, string>;

interface FieldWords {
  label: string;
  kind: "amount" | "count" | "percent";
  isOptional?: boolean;
  hint?: string;
  /** Its name in the API. The APR and the extras are not in any sum, so they stay on the page. */
  sentAs?: keyof FinanceRequest;
}

export const FIELDS: Readonly<Record<Field, FieldWords>> = {
  deposit: {
    label: "Deposit",
    kind: "amount",
    hint: "Your cash, and the value of any part exchange. Enter 0 if there is none.",
    sentAs: "depositGbp",
  },
  contribution: {
    label: "Dealer contribution",
    kind: "amount",
    isOptional: true,
    sentAs: "dealerContributionGbp",
  },
  monthly: { label: "Monthly payment", kind: "amount", sentAs: "monthlyPaymentGbp" },
  term: { label: "Number of monthly payments", kind: "count", sentAs: "numberOfPayments" },
  balloon: {
    label: "Final balloon payment",
    kind: "amount",
    hint: "Enter 0 if there is none.",
    sentAs: "balloonPaymentGbp",
  },
  fee: { label: "Fee at the end", kind: "amount", isOptional: true, sentAs: "feeAtEndGbp" },
  carPrice: {
    label: "Cash price of the car",
    kind: "amount",
    hint: "Shows how much the total is above it.",
    sentAs: "cashPriceGbp",
  },
  printedTotal: {
    label: "Total amount payable",
    kind: "amount",
    hint: "We compare it with our sum.",
    sentAs: "printedTotalGbp",
  },
  apr: { label: "APR", kind: "percent" },
  extras: {
    label: "Extras you can refuse",
    kind: "amount",
    hint: "Such as a service plan. We keep them out of the total.",
  },
  monthsPaid: { label: "Monthly payments made", kind: "count", sentAs: "paymentsMade" },
  missedCount: { label: "Monthly payments missed", kind: "count", sentAs: "paymentsMissed" },
};

export const ALL_FIELDS: readonly Field[] = GROUPS.flatMap(({ fields }) => [...fields]);

/** The figures that every answer needs, and what we call each one when it is missing. */
export const NEEDED = {
  deposit: "the deposit",
  monthly: "the monthly payment",
  term: "the number of payments",
  balloon: "the final balloon payment (0 if there is none)",
} as const satisfies Partial<Record<Field, string>>;
export type NeededField = keyof typeof NEEDED;

export const EMPTY_FORM = Object.fromEntries(
  ALL_FIELDS.map((field) => [field, ""]),
) as unknown as FinanceForm;

const READERS = { amount: readAmount, count: readCount, percent: readPercent };
const WRONG = {
  amount: "Enter an amount of 0 or more, such as 295 or 295.50.",
  count: "Enter a whole number, such as 48.",
  percent: "Enter a percentage, such as 11.9.",
};

/** The exact figure that the text says, or null when it is empty or not clear. */
export const readField = (form: FinanceForm, field: Field): string | null =>
  READERS[FIELDS[field].kind](form[field]);

const isEmpty = (form: FinanceForm, field: Field) => form[field].trim() === "";

/** What the text of each field gets wrong. The API checks what the figures say together. */
export function typedProblems(form: FinanceForm): Problems {
  const problems = new Map<Field, string>();
  for (const field of ALL_FIELDS) {
    if (isEmpty(form, field)) continue;
    const figure = readField(form, field);
    if (figure === null) problems.set(field, WRONG[FIELDS[field].kind]);
    else if (field === "term" && figure === "0") problems.set(field, "Enter at least 1 payment.");
  }
  return problems;
}

export const missingFields = (form: FinanceForm): NeededField[] =>
  (Object.keys(NEEDED) as NeededField[]).filter((field) => isEmpty(form, field));

export const isEmptyForm = (form: FinanceForm) => ALL_FIELDS.every((field) => isEmpty(form, field));
export const isSameForm = (one: FinanceForm, two: FinanceForm) =>
  ALL_FIELDS.every((field) => one[field] === two[field]);

/** The figures as exact text, which the API reads as decimals. An empty field is not sent. */
export function toRequest(form: FinanceForm): FinanceRequest {
  const figures = ALL_FIELDS.flatMap((field) => {
    const { sentAs } = FIELDS[field];
    const figure = readField(form, field);
    return sentAs && figure !== null ? [[sentAs, figure] as const] : [];
  });
  return Object.fromEntries(figures);
}

/** The fields that a 400 names, with the API's words. They are the approved ones (backend FinanceCheck.cs). */
export function apiProblems(error: unknown): Problems {
  const errors = (error as { errors?: Record<string, unknown> } | null | undefined)?.errors ?? {};
  const problems = new Map<Field, string>();
  for (const field of ALL_FIELDS) {
    const { sentAs } = FIELDS[field];
    const name = Object.keys(errors).find((each) => each.toLowerCase() === sentAs?.toLowerCase());
    const words = name ? errors[name] : undefined;
    if (Array.isArray(words) && typeof words[0] === "string") problems.set(field, words[0]);
  }
  return problems;
}
