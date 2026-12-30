import { useId, useRef, useState } from "react";

import { CHIP_CLASS } from "@/components/chat/cardClasses";
import { PencilIcon } from "@/components/Icons";
import { DraftToCopy } from "@/components/DraftToCopy";
import { type AskAbout, garageMessage } from "@/lib/quote/garageMessage";
import { useFocusNext } from "@/lib/useFocusNext";

const BOX_CLASS = "mt-0.5 h-5 w-5 shrink-0";

/** The driver picks what to ask, changes the draft, confirms it and copies it. Nothing is sent. */
export function QuoteMessage({
  things,
  plate,
  ownWords,
  onOwnWords,
  isOld,
}: {
  things: readonly AskAbout[];
  plate: string;
  /** What the person wrote before the quote changed, or null. */
  ownWords: string | null;
  onOwnWords: (words: string | null) => void;
  /** The quote changed since this was checked, so it cannot be copied. */
  isOld: boolean;
}) {
  const id = useId();
  const [picked, setPicked] = useState(
    () => new Set(things.filter(({ isSuggested }) => isSuggested).map((thing) => thing.id)),
  );
  const [draft, setDraft] = useState(ownWords);
  const [isFromBefore, setIsFromBefore] = useState(ownWords !== null);
  const [written, setWritten] = useState<string | null>(null);
  // A new number asks the person to confirm the words again.
  const [revision, setRevision] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const focusNext = useFocusNext(() => box.current?.focus());

  const changed = () => setRevision((current) => current + 1);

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
    focusNext("draft");
    changed();
  }

  const isEdited = draft !== written;
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5 sm:p-6"
    >
      <div>
        <h2
          id={`${id}-title`}
          data-part="message"
          tabIndex={-1}
          className="text-text-primary scroll-mt-5 text-xl font-bold outline-none"
        >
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
        className={`${CHIP_CLASS} justify-center`}
      >
        <PencilIcon />
        {draft === null
          ? "Write the message"
          : isEdited
            ? "Write it again, without my changes"
            : "Write it again"}
      </button>
      {picked.size === 0 ? (
        <p className="text-text-secondary text-sm">Choose at least one item to ask about.</p>
      ) : null}

      {draft === null ? null : (
        <div className="border-border-primary flex flex-col gap-3 border-t pt-4">
          <DraftToCopy
            noun="message"
            isOld={isOld}
            value={draft}
            boxRef={box}
            revision={revision}
            warning={
              isFromBefore
                ? "You wrote this before the quote was last checked. Read it again, because the figures may have changed."
                : null
            }
            onChange={(words) => {
              setDraft(words);
              onOwnWords(words);
            }}
          />
        </div>
      )}
    </section>
  );
}
