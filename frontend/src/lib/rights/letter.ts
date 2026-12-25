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
  /** The dealer and the agreement, asked for only when the letter is to a finance company. */
  dealer: string;
  agreement: string;
  from: string;
}

export const LETTER_FIELD = {
  wish: "letter-wish",
  plate: "letter-plate",
  fault: "letter-fault",
  proof: "letter-proof",
  to: "letter-to",
  dealer: "letter-dealer",
  agreement: "letter-agreement",
  from: "letter-from",
} as const satisfies Record<keyof LetterForm, string>;

export const canReturn = ({ tier }: RightsReport) => tier === "ShortTermRightToReject";
export const needsProof = ({ tier }: RightsReport) => tier === "BeyondSixMonths";

export const plainPlate = (plate: string) => plate.replace(/[^a-z0-9]/gi, "").toUpperCase();

const LONGEST = 1000;

/** What the letter still needs, by the field's id and in page order. Kerbscope never makes a detail up. */
export function letterProblems(
  form: LetterForm,
  report: RightsReport,
  payment: PaymentMethod,
): Map<string, string> {
  const problems = new Map<string, string>();
  const need = (field: keyof LetterForm, problem: string) => {
    const text = field === "plate" ? plainPlate(form.plate) : form[field].trim();
    if (!text) problems.set(LETTER_FIELD[field], problem);
    else if (text.length > LONGEST) {
      problems.set(LETTER_FIELD[field], "Use 1,000 characters or fewer.");
    }
  };
  if (canReturn(report)) need("wish", "Choose what you want.");
  need("fault", "Say what is wrong with the car.");
  if (needsProof(report)) need("proof", "Say what shows that the fault was there.");
  need("plate", "Enter the car's number plate.");
  need("to", "Enter who the letter is to.");
  if (isOnFinance(payment)) {
    need("dealer", "Enter the dealer's name.");
    need("agreement", "Enter the agreement number. It is on your finance papers.");
  }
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
  today,
  car,
}: {
  form: LetterForm;
  report: RightsReport;
  received: string;
  noticed: string;
  payment: PaymentMethod;
  today: string;
  /** From DVLA and DVSA records. Null when they could not be read. */
  car: { name: string; lastMot: string | null } | null;
}): string {
  const plate = plainPlate(form.plate);
  const finance = FINANCE[payment];
  const wantsRefund = canReturn(report) && form.wish === "refund";
  const ask = wantsRefund
    ? finance
      ? "I am rejecting the car and ending our agreement, under sections 20 and 22 of the Act. I want back what I have paid. Please tell me how you will collect the car. Please pay the refund without undue delay, and within 14 days of agreeing to it, as section 20 says."
      : "I am rejecting the car, and I want a full refund under sections 20 and 22 of the Act. Please tell me how you will collect the car. Please pay the refund without undue delay, and within 14 days of agreeing to it, as section 20 says."
    : "Please repair or replace the car at no cost to me and within a reasonable time, under section 23 of the Act.";
  // Section 19(14) does not cover a full refund, so a refund letter does not quote it.
  const why = wantsRefund
    ? "I believe that the fault was there when I got the car."
    : needsProof(report)
      ? `The fault was there when I got the car. This shows it: ${form.proof.trim()}`
      : "I noticed the fault within six months of getting the car. Under section 19(14) and (15) of the Act, the fault is treated as there from the start, unless you show that it was not, or this kind of car or fault is an exception.";

  return [
    formatDate(today),
    `Dear ${form.to.trim()},`,
    car ? `${car.name}, number plate ${plate}` : `Car with the number plate ${plate}`,
    finance ? `Agreement number: ${form.agreement.trim()}\nDealer: ${form.dealer.trim()}` : null,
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
