import { ShieldAlertIcon, ShieldCheckIcon } from "@/components/Icons";
import { ANSWER_ICON_CLASS, type AnswerTone } from "@/lib/vehicles/buyerAnswer";

/** The answer about the car, in one line. The chat's card and the car's window say it the same way. */
export function CarHeadline({ tone, headline }: { tone: AnswerTone; headline: string }) {
  const Icon = tone === "clear" ? ShieldCheckIcon : ShieldAlertIcon;
  // The words go under the icon when their longest one does not fit beside it, as with very large letters (#530).
  return (
    <h2 className="text-text-primary flex flex-wrap gap-2.5 text-xl leading-tight font-bold tracking-tight sm:text-2xl">
      <span data-testid="verdict-icon" data-tone={tone}>
        <Icon className={`mt-0.5 h-6 w-6 ${ANSWER_ICON_CLASS[tone]}`} />
      </span>
      <span className="min-w-0 grow basis-[min-content] text-balance break-words">{headline}</span>
    </h2>
  );
}
