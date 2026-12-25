import type { components } from "@/lib/api/schema";

type Schemas = components["schemas"];
export type SellerType = Schemas["SellerType"];
export type PaymentMethod = Schemas["PaymentMethod"];
export type RightsReport = Schemas["CraEligibilityReport"];

export interface RightsForm {
  seller: SellerType | "";
  /** Dates as a date field gives them, such as "2026-03-10". Empty until the date is complete. */
  received: string;
  fault: string;
  payment: PaymentMethod | "";
}

export const EMPTY_FORM: RightsForm = { seller: "", received: "", fault: "", payment: "" };

/** Each field's id on the page. A choice has the id of its first answer. */
export const FIELD = {
  seller: "rights-seller",
  received: "rights-received",
  fault: "rights-fault",
  payment: "rights-payment",
} as const satisfies Record<keyof RightsForm, string>;

/** The Consumer Rights Act 2015 covers contracts made from this day. */
const LAW_STARTS = "2015-10-01";

const UNFINISHED = "Finish the date. It needs a day, a month and a year.";

function receivedProblem(received: string, today: string): string | null {
  if (!received) return "Enter the day you got the car.";
  if (received > today) return "This date is in the future. Check the date on your paperwork.";
  if (received < LAW_STARTS)
    return "We can only check cars from 1 October 2015, when this law started.";
  return null;
}

function faultProblem(fault: string, received: string, today: string): string | null {
  if (!fault) return "Enter the day you first noticed the fault.";
  if (fault > today)
    return "This date is in the future. Enter the day you first noticed the fault.";
  if (received && fault < received)
    return "This is before the day you got the car. Check both dates.";
  return null;
}

/** What is wrong with each field, by the field's id and in the order of the page. */
export function rightsProblems(
  form: RightsForm,
  today: string,
  /** The ids of date fields that hold only a part of a date. */
  unfinished: readonly string[] = [],
): Map<string, string> {
  const problems = new Map<string, string>();
  const add = (field: string, problem: string | null) => problem && problems.set(field, problem);
  add(FIELD.seller, form.seller ? null : "Choose who sold you the car.");
  // These questions are only asked about a dealer.
  if (form.seller === "Private") return problems;
  add(
    FIELD.received,
    unfinished.includes(FIELD.received) ? UNFINISHED : receivedProblem(form.received, today),
  );
  add(
    FIELD.fault,
    unfinished.includes(FIELD.fault) ? UNFINISHED : faultProblem(form.fault, form.received, today),
  );
  add(FIELD.payment, form.payment ? null : "Choose how you paid.");
  return problems;
}
