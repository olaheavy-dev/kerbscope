import { LimitLine } from "@/components/ErrorBox";
import { limitOf } from "@/lib/vehicles/limits";
import { type Ref, type ReactNode, useId, useState } from "react";

import { SUBMIT_CLASS } from "@/components/chat/cardClasses";
import { CheckIcon, CopyIcon } from "@/components/Icons";

/**
 * Words that a person reads, changes, confirms and copies. Nothing is sent. They confirm the exact
 * words that they copy, so any change asks them again.
 */
export function DraftToCopy({
  noun,
  value,
  onChange,
  boxRef,
  warning,
  revision = 0,
  rows = 12,
  isOld = false,
}: {
  noun: "message" | "letter";
  value: string;
  onChange: (value: string) => void;
  boxRef?: Ref<HTMLTextAreaElement>;
  warning?: ReactNode;
  /** A new number asks the person to confirm again. */
  revision?: number;
  rows?: number;
  /** The words are about figures that have changed, so they cannot be confirmed or copied. */
  isOld?: boolean;
}) {
  const id = useId();
  const [confirmed, setConfirmed] = useState<{ value: string; revision: number } | null>(null);
  const [copy, setCopy] = useState<{ of: typeof confirmed; worked: boolean } | null>(null);

  const isConfirmed = !isOld && confirmed?.value === value && confirmed.revision === revision;
  // "Copied" must be about the words that are on the page now.
  const result = isConfirmed && copy?.of === confirmed ? copy : null;
  const label = !result
    ? `Copy the ${noun}`
    : result.worked
      ? `${noun === "letter" ? "Letter" : "Message"} copied`
      : "Could not copy. Select the text instead.";

  const limit = typeof warning === "string" ? limitOf(warning) : null;

  async function copyWords() {
    if (!isConfirmed) return;
    let worked = true;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      worked = false;
    }
    setCopy({ of: confirmed, worked });
  }

  return (
    <>
      <label htmlFor={`${id}-draft`} className="text-text-primary text-base font-bold">
        Your {noun}
      </label>
      {limit ? (
        <LimitLine limit={limit} id={`${id}-warning`} isAlert={false} />
      ) : warning ? (
        <p id={`${id}-warning`} className="text-status-warning text-sm leading-relaxed">
          {warning}
        </p>
      ) : null}
      <textarea
        ref={boxRef}
        id={`${id}-draft`}
        aria-describedby={warning ? `${id}-warning` : undefined}
        value={value}
        rows={rows}
        onChange={(event) => {
          setConfirmed(null);
          onChange(event.target.value);
        }}
        className="border-border-secondary bg-bg-primary text-text-primary w-full rounded-md border p-3 text-base leading-relaxed"
      />
      {isOld ? (
        <p id={`${id}-old`} className="text-text-secondary text-sm leading-relaxed">
          The quote has changed. Check it again before you copy this {noun}.
        </p>
      ) : null}
      <label className="text-text-primary flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-base leading-snug">
        <input
          type="checkbox"
          checked={isConfirmed}
          aria-describedby={isOld ? `${id}-old` : undefined}
          disabled={isOld || !value.trim()}
          onChange={(event) => setConfirmed(event.target.checked ? { value, revision } : null)}
          className="mt-0.5 h-5 w-5 shrink-0"
        />
        I have read this {noun}, and it says what I want to say
      </label>
      <button
        type="button"
        disabled={!isConfirmed}
        onClick={() => void copyWords()}
        className={SUBMIT_CLASS}
      >
        {result?.worked ? (
          <CheckIcon className="h-4 w-4 shrink-0" />
        ) : (
          <CopyIcon className="h-4 w-4 shrink-0" />
        )}
        <span>{label}</span>
      </button>
      <p role="status" className="sr-only">
        {result ? label : ""}
      </p>
      <p className="text-text-secondary text-sm leading-relaxed">
        Kerbscope does not send or save this {noun}.
      </p>
    </>
  );
}
