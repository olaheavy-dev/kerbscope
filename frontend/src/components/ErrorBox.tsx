import type { ReactNode } from "react";

import { AmberLightPanel, BonnetUpPanel, NightPanel } from "@/components/BeamPictures";
import { ErrorReference } from "@/components/ErrorReference";
import { ClockIcon, RetryIcon } from "@/components/Icons";
import { MAIN_ACTION_CLASS } from "@/components/Recovery";
import type { Failure } from "@/lib/vehicles/auditClient";
import type { Limit } from "@/lib/vehicles/limits";

/** A picture with a title and a line. Its look is the same for what we could not do and for a limit. */
function MessageBox({
  picture,
  words,
  id,
  isAlert = true,
  children,
}: {
  picture: ReactNode;
  words: Failure;
  /** For the words, when a field is described by them. */
  id?: string;
  /** False when the box is the answer itself, which the page says in its own way. */
  isAlert?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="border-border-primary bg-bg-secondary @container min-w-0 rounded-lg border">
      <div className="flex flex-col @xl:flex-row">
        {picture}
        <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-4 p-[min(1rem,4vw)] @xl:p-6">
          <div role={isAlert ? "alert" : undefined} id={id}>
            <p className="text-text-primary text-xl leading-snug font-bold tracking-tight text-balance">
              {words.title}
            </p>{" "}
            {words.line ? (
              <p className="text-text-secondary mt-1 text-base leading-relaxed">{words.line}</p>
            ) : null}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

const TryAgain = ({
  subject,
  busy,
  onRetry,
}: {
  subject?: string;
  busy: boolean;
  onRetry: () => void;
}) => (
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
);

/** The name of a "Try again" button beside others. It begins with the words that the button shows. */
export const againName = (subject?: string) => (subject ? `Try again for ${subject}` : undefined);

/** Something that Kerbscope could not do, with the car of the full-page error (#513). Not for what a person typed. */
export function ErrorBox({
  failed,
  reference,
  subject,
  id,
  isAlert,
  busy = false,
  onRetry,
}: {
  failed: Failure;
  /** From the API, when it sent one. */
  reference?: string;
  /** What it is about, when the page can show two of these. It goes into the buttons' names. */
  subject?: string;
  id?: string;
  /** False where the page says it in its own way, such as by moving the focus to it. */
  isAlert?: boolean;
  busy?: boolean;
  onRetry: () => void;
}) {
  return (
    <MessageBox picture={<BonnetUpPanel />} words={failed} id={id} isAlert={isAlert}>
      <TryAgain subject={subject} busy={busy} onRetry={onRetry} />
      {reference ? <ErrorReference value={reference} subject={subject} isQuiet /> : null}
    </MessageBox>
  );
}

/** A limit (#514). Nothing is broken, so nothing is red. Before midnight another try cannot work, so it is not offered. */
export function LimitBox({
  limit,
  subject,
  id,
  isAlert,
  busy = false,
  onRetry,
}: {
  limit: Limit;
  /** As for the error box. */
  subject?: string;
  id?: string;
  isAlert?: boolean;
  busy?: boolean;
  onRetry?: () => void;
}) {
  const isBusy = limit.kind === "busy";
  return (
    <MessageBox
      picture={isBusy ? <AmberLightPanel /> : <NightPanel />}
      words={limit}
      id={id}
      isAlert={isAlert}
    >
      {isBusy && onRetry ? <TryAgain subject={subject} busy={busy} onRetry={onRetry} /> : null}
    </MessageBox>
  );
}

/** The same limit in one line, in a window or beside a form. */
export function LimitLine({
  limit,
  id,
  isAlert = true,
}: {
  limit: Limit;
  id?: string;
  isAlert?: boolean;
}) {
  return (
    <div className="bg-bg-tertiary flex items-start gap-3 rounded-md px-4 py-3 forced-colors:border">
      <ClockIcon className="text-accent-primary mt-0.5 h-5 w-5 shrink-0" />
      <p
        id={id}
        role={isAlert ? "alert" : undefined}
        className="text-text-primary min-w-0 text-base leading-normal"
      >
        <strong className="font-bold">{limit.title}</strong>
        {limit.line ? ` ${limit.line}` : ""}
      </p>
    </div>
  );
}
