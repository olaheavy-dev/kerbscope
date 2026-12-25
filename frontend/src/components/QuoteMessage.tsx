import { useEffect, useId, useRef, useState } from "react";

import { CheckIcon, CopyIcon } from "@/components/Icons";
import { type AskAbout, garageMessage } from "@/lib/quote/garageMessage";

const COPY_LABEL = {
  ready: "Copy the message",
  copied: "Message copied",
  failed: "Could not copy. Select the text instead.",
};

const BOX_CLASS = "accent-accent-primary mt-0.5 h-5 w-5 shrink-0";

/** The driver picks what to ask, changes the draft, confirms it and copies it. Nothing is sent. */
export function QuoteMessage({
  things,
  plate,
  ownWords,
  onOwnWords,
}: {
  things: readonly AskAbout[];
  plate: string;
  /** What the person wrote before the quote changed, or null. */
  ownWords: string | null;
  onOwnWords: (words: string | null) => void;
}) {
  const id = useId();
  const [picked, setPicked] = useState(
    () => new Set(things.filter(({ isSuggested }) => isSuggested).map((thing) => thing.id)),
  );
  const [draft, setDraft] = useState(ownWords);
  const [isFromBefore, setIsFromBefore] = useState(ownWords !== null);
  const [written, setWritten] = useState<string | null>(null);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [copy, setCopy] = useState<keyof typeof COPY_LABEL>("ready");

  const version = useRef(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const focusBox = useRef(false);

  useEffect(() => {
    if (!focusBox.current) return;
    focusBox.current = false;
    box.current?.focus();
  });

  // The person confirms the exact words that they copy, so any change asks them again.
  function changed() {
    version.current += 1;
    setIsConfirmed(false);
    setCopy("ready");
  }

  function write() {
    const questions = things.filter((thing) => picked.has(thing.id));
    const text = garageMessage(
      questions.map(({ question }) => question),
      plate,
    );
    setDraft(text);
    setWritten(text);
    setIsFromBefore(false);
    onOwnWords(null);
    focusBox.current = true;
    changed();
  }

  async function copyMessage() {
    if (!isConfirmed || draft === null) return;
    const copied = version.current;
    let result: keyof typeof COPY_LABEL = "copied";
    try {
      await navigator.clipboard.writeText(draft);
    } catch {
      result = "failed";
    }
    // "Copied" must be about the words that are on the page now.
    if (version.current === copied) setCopy(result);
  }

  const isEdited = draft !== written;
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="border-border-secondary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5 sm:p-6"
    >
      <div>
        <h2 id={`${id}-title`} className="text-text-primary text-xl font-bold">
          Ask the garage
        </h2>
        <p className="text-text-secondary mt-1 text-base leading-relaxed">
          Choose what to ask about. You can change every word, and you send it yourself.
        </p>
      </div>

      <fieldset>
        <legend className="sr-only">What to ask about</legend>
        {things.map((thing) => (
          <label
            key={thing.id}
            className="text-text-primary flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-base leading-snug"
          >
            <input
              type="checkbox"
              checked={picked.has(thing.id)}
              onChange={(event) => {
                const next = new Set(picked);
                if (event.target.checked) next.add(thing.id);
                else next.delete(thing.id);
                setPicked(next);
                changed();
              }}
              className={BOX_CLASS}
            />
            <span className="min-w-0 break-words">{thing.label}</span>
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        disabled={picked.size === 0}
        onClick={write}
        className="border-border-secondary text-text-primary hover:bg-surface-hover min-h-11 cursor-pointer rounded-md border px-4 text-base font-semibold disabled:cursor-default disabled:opacity-60"
      >
        {draft === null
          ? "Write the message"
          : isEdited
            ? "Write it again, without my changes"
            : "Write it again"}
      </button>
      {picked.size === 0 ? (
        <p className="text-text-secondary text-sm">Tick at least one thing to ask about.</p>
      ) : null}

      {draft === null ? null : (
        <div className="border-border-primary flex flex-col gap-3 border-t pt-4">
          <label htmlFor={`${id}-draft`} className="text-text-primary text-base font-bold">
            Your message
          </label>
          {isFromBefore ? (
            <p id={`${id}-before`} className="text-status-warning text-sm leading-relaxed">
              You wrote this before the quote was last checked. Read it again, because the figures
              may have changed.
            </p>
          ) : null}
          <textarea
            ref={box}
            id={`${id}-draft`}
            aria-describedby={isFromBefore ? `${id}-before` : undefined}
            value={draft}
            rows={12}
            onChange={(event) => {
              setDraft(event.target.value);
              onOwnWords(event.target.value);
              changed();
            }}
            className="border-border-secondary bg-bg-primary text-text-primary w-full rounded-md border p-3 text-base leading-relaxed"
          />
          <label className="text-text-primary flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-base leading-snug">
            <input
              type="checkbox"
              checked={isConfirmed}
              disabled={!draft.trim()}
              onChange={(event) => {
                setIsConfirmed(event.target.checked);
                setCopy("ready");
              }}
              className={BOX_CLASS}
            />
            I have read this message, and it says what I want to say
          </label>
          <button
            type="button"
            disabled={!isConfirmed}
            onClick={() => void copyMessage()}
            className="bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-md px-5 text-base font-bold disabled:cursor-default disabled:opacity-60"
          >
            {copy === "copied" ? (
              <CheckIcon className="h-4 w-4 shrink-0" />
            ) : (
              <CopyIcon className="h-4 w-4 shrink-0" />
            )}
            <span>{COPY_LABEL[copy]}</span>
          </button>
          <p role="status" className="sr-only">
            {copy === "ready" ? "" : COPY_LABEL[copy]}
          </p>
          <p className="text-text-secondary text-sm leading-relaxed">
            Kerbscope does not send or save this message.
          </p>
        </div>
      )}
    </section>
  );
}
