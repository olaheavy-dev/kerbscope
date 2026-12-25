import { formatDate } from "@/lib/vehicles/dates";

import type { PaymentMethod, RightsReport } from "./rightsForm";

/** What the buyer asks for. Only the first 30 days give a choice. */
export type Wish = "refund" | "repair";

export interface LetterForm {
  wish: Wish | "";
  plate: string;
  fault: string;
  /** Asked for when the law does not treat the fault as there from the start. */
  proof: string;
  to: string;
  from: string;
}

export const LETTER_FIELD = {
  wish: "letter-wish",
  plate: "letter-plate",
  fault: "letter-fault",
  proof: "letter-proof",
  to: "letter-to",
  from: "letter-from",
} as const satisfies Record<keyof LetterForm, string>;

export const canReturn = ({ tier }: RightsReport) => tier === "ShortTermRightToReject";
export const needsProof = ({ tier }: RightsReport) => tier === "BeyondSixMonths";

export const plainPlate = (plate: string) => plate.replace(/[^a-z0-9]/gi, "").toUpperCase();

/** What the letter still needs, by the field's id. Kerbscope never makes a detail up. */
export function letterProblems(form: LetterForm, report: RightsReport): Map<string, string> {
  const problems = new Map<string, string>();
  const need = (field: keyof LetterForm, problem: string) => {
    if (!form[field].trim()) problems.set(LETTER_FIELD[field], problem);
  };
  if (canReturn(report)) need("wish", "Choose what you want.");
  need("plate", "Enter the car's number plate.");
  need("fault", "Say what is wrong with the car.");
  if (needsProof(report)) need("proof", "Say what shows that the fault was there.");
  need("to", "Enter who the letter is to.");
  need("from", "Enter your name.");
  return problems;
}

/** On hire purchase and PCP, the law's duties are usually the finance company's (section 7). */
export const isOnFinance = (payment: PaymentMethod) => payment in FINANCE;

const FINANCE: Partial<Record<PaymentMethod, string>> = {
  HpFinance: " on hire purchase",
  PcpFinance: " on PCP finance",
};

export function rightsLetter({
  form,
  report,
  received,
  noticed,
  payment,
  car,
}: {
  form: LetterForm;
  report: RightsReport;
  received: string;
  noticed: string;
  payment: PaymentMethod;
  /** From DVLA and DVSA records. Null when they could not be read. */
  car: { name: string; lastMot: string | null } | null;
}): string {
  const plate = plainPlate(form.plate);
  const finance = FINANCE[payment];
  const wantsRefund = canReturn(report) && form.wish === "refund";
  const ask = wantsRefund
    ? finance
      ? "I am rejecting the car and ending our agreement, under sections 20 and 22 of the Act. I want back what I have paid. Please tell me how you will collect the car. Please pay the refund within 14 days of agreeing to it, as section 20 says."
      : "I am rejecting the car, and I want a full refund under sections 20 and 22 of the Act. Please tell me how you will collect the car. Please pay the refund within 14 days of agreeing to it, as section 20 says."
    : "Please repair or replace the car at no cost to me and within a reasonable time, under section 23 of the Act.";
  const why = wantsRefund
    ? null
    : needsProof(report)
      ? `The fault was there when I got the car. This shows it: ${form.proof.trim()}`
      : "I noticed the fault within six months of getting the car. Under section 19 of the Act, the fault is treated as there from the start, unless you show that it was not.";

  return [
    `Dear ${form.to.trim()},`,
    car ? `${car.name}, number plate ${plate}` : `Car with the number plate ${plate}`,
    `I got this car ${finance ? `${finance.trim()} ` : "from you "}on ${formatDate(received)}. I first noticed a fault on ${formatDate(noticed)}.`,
    `What is wrong: ${form.fault.trim()}`,
    car?.lastMot
      ? `The car's last MOT test before I got it was on ${formatDate(car.lastMot)}.`
      : null,
    "Because of this fault, the car is not of satisfactory quality, as section 9 of the Consumer Rights Act 2015 requires.",
    why,
    ask,
    "Please reply in writing within 14 days.",
    `Yours faithfully,\n${form.from.trim()}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}
