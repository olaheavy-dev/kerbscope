import { ShieldAlertIcon, ShieldCheckIcon } from "@/components/Icons";
import { ANSWER_ICON_CLASS, type AnswerTone } from "@/lib/vehicles/buyerAnswer";

/** The answer about the car, in one line. The chat's card and the car's window say it the same way. */
export function CarHeadline({ tone, headline }: { tone: AnswerTone; headline: string }) {
  const Icon = tone === "clear" ? ShieldCheckIcon : ShieldAlertIcon;
  return (
    <h2 className="text-text-primary grid grid-cols-[auto_minmax(0,1fr)] gap-2.5 text-xl leading-tight font-bold tracking-tight text-balance sm:text-2xl">
      <span data-testid="verdict-icon" data-tone={tone}>
        <Icon className={`mt-0.5 h-6 w-6 ${ANSWER_ICON_CLASS[tone]}`} />
      </span>
      {headline}
    </h2>
  );
}
