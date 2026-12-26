import { ShieldAlertIcon, ShieldCheckIcon } from "@/components/Icons";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { ANSWER_ICON_CLASS, buyerAnswer, type AnswerTone } from "@/lib/vehicles/buyerAnswer";

const EDGE_CLASS: Record<AnswerTone, string> = {
  clear: "border-accent-primary",
  attention: "border-status-warning",
  warning: "border-status-danger",
  neutral: "border-border-secondary",
};

/** The answer to "should I buy it?", first on the page, with every finding under it. */
export function BuyerAnswer({ audit }: { audit: VehicleAuditResponse }) {
  const { tone, headline, reasons } = buyerAnswer(audit);
  const Icon = tone === "clear" ? ShieldCheckIcon : ShieldAlertIcon;

  return (
    <section
      aria-labelledby="buyer-answer"
      data-tone={tone}
      className={`bg-bg-secondary rounded-lg border-2 p-5 sm:p-7 ${EDGE_CLASS[tone]}`}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-3 sm:gap-x-4">
        <Icon className={`mt-0.5 h-7 w-7 shrink-0 sm:h-9 sm:w-9 ${ANSWER_ICON_CLASS[tone]}`} />
        <h2
          id="buyer-answer"
          className="text-text-primary text-2xl leading-tight font-extrabold tracking-tight text-balance sm:text-4xl"
        >
          {headline}
        </h2>
        <ul className="text-text-primary col-span-2 flex max-w-[70ch] flex-col gap-2 text-base leading-relaxed sm:col-span-1 sm:col-start-2">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const NOT_CHECKED = [
  {
    title: "Money owed on it",
    text: "If finance is still owed, the lender may own the car.",
  },
  {
    title: "Stolen or written off",
    text: "We do not have these records. Get a full history check before you pay.",
  },
  {
    title: "How it drives today",
    text: "An MOT shows the car on the day of the test. See it before you pay. Drive it only when that is safe and legal.",
  },
];

/** Always shown, so a good answer never looks like a full history check. */
export function NotChecked() {
  return (
    <section
      aria-labelledby="not-checked"
      className="border-border-primary bg-bg-secondary flex flex-col gap-3 rounded-lg border p-5"
    >
      <h2 id="not-checked" className="text-text-primary text-xl font-bold">
        What we did not check
      </h2>
      <ul className="flex flex-col gap-4">
        {NOT_CHECKED.map(({ title, text }) => (
          <li key={title}>
            <p className="text-text-primary text-base font-semibold">{title}</p>
            <p className="text-text-secondary text-sm leading-relaxed">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
