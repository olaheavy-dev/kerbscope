import { BonnetUpPanel } from "@/components/BeamPictures";
import { ErrorReference } from "@/components/ErrorReference";
import { RetryIcon } from "@/components/Icons";
import { MAIN_ACTION_CLASS } from "@/components/Recovery";
import type { Failure } from "@/lib/vehicles/auditClient";

/** The name of a "Try again" button beside others. It begins with the words that the button shows. */
export const againName = (subject?: string) => (subject ? `Try again for ${subject}` : undefined);

/** Something that Kerbscope could not do, with the car of the full-page error (#513). Not for what a person typed. */
export function ErrorBox({
  failed,
  reference,
  subject,
  id,
  isAlert = true,
  busy = false,
  onRetry,
}: {
  failed: Failure;
  /** From the API, when it sent one. */
  reference?: string;
  /** What it is about, when the page can show two of these. It goes into the buttons' names. */
  subject?: string;
  /** For the words, when a field is described by them. */
  id?: string;
  /** False where the page says it in its own way, such as by moving the focus to it. */
  isAlert?: boolean;
  busy?: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="border-border-primary bg-bg-secondary @container min-w-0 overflow-hidden rounded-lg border">
      <div className="flex flex-col @xl:flex-row">
        <BonnetUpPanel />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-4 p-[min(1rem,4vw)] @xl:p-6">
          <div role={isAlert ? "alert" : undefined} id={id}>
            <p className="text-text-primary text-xl leading-snug font-bold tracking-tight text-balance">
              {failed.title}
            </p>{" "}
            {failed.line ? (
              <p className="text-text-secondary mt-1 text-base leading-relaxed">{failed.line}</p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label={againName(subject)}
            onClick={onRetry}
            disabled={busy}
            className={`${MAIN_ACTION_CLASS} gap-2 disabled:cursor-default disabled:opacity-60`}
          >
            <RetryIcon />
            Try again
          </button>
          {reference ? <ErrorReference value={reference} subject={subject} isQuiet /> : null}
        </div>
      </div>
    </div>
  );
}
