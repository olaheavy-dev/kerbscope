import { useId, type FormEvent, type Ref } from "react";

import { AskCar } from "@/components/chat/AskCar";
import { ChatIcon } from "@/components/Icons";
import { canBecomePlate, findPlate, readPlateBox } from "@/lib/vehicles/plate";

const QUESTION_LIMIT = 1_000;
const PLATE_TEXT_CLASS =
  "text-plate-ink font-mono text-xl font-bold tracking-wider uppercase min-[390px]:@min-[20.5rem]:text-2xl @max-[17.6rem]:tracking-normal";

/**
 * The one box of the chat. It looks like a UK number plate while it waits for one, and like a text box for a
 * question. Its button says what a press does.
 */
export function AskBox({
  value,
  onChange,
  onSubmit,
  label,
  hint,
  shortHint = hint,
  wantsPlate,
  busy,
  isReady,
  problemId,
  isWrong = Boolean(problemId),
  isLarge = false,
  inputRef,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  /** For a screen reader. It stays the same when the look changes. */
  label: string;
  hint: string;
  /** The hint on a phone. */
  shortHint?: string;
  /** A plate comes first here: at the start, and when a question needs a car. */
  wantsPlate: boolean;
  busy: boolean;
  /**
   * False until React runs the page. While the button is disabled, Enter does not make the browser send the form
   * itself, which would load the page again and lose the words (#305):
   * https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#implicit-submission
   */
  isReady: boolean;
  /** The id of the words that say what is wrong, when something is. */
  problemId?: string;
  /** False when the words are not about what was typed, such as a daily limit. */
  isWrong?: boolean;
  /** The box at the start. */
  isLarge?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}) {
  // Keep the draft intact. Native maxLength silently cuts the end off pasted text.
  const lengthProblem = useId();
  const tooLong = value.length > QUESTION_LIMIT;
  const isEmpty = !tooLong && value.trim() === "";
  const isWhole =
    !tooLong &&
    (wantsPlate ? readPlateBox(value)?.kind === "plate" : findPlate(value)?.question === "");
  const isPlate = isWhole || (!tooLong && wantsPlate && (isEmpty || canBecomePlate(value)));
  const action = busy ? "Checking" : isWhole ? "Check" : isPlate ? "Go" : "Ask";
  // With very large letters on a phone, the button goes to the next line, and the box has room for a number plate
  // (#572). At the usual size of text, the box of a phone of 320 px is 18rem wide.
  const height = isLarge ? "min-h-15" : "min-h-13 @max-[17.6rem]:min-h-11";

  return (
    <form
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (isReady && !busy && !tooLong) onSubmit();
      }}
      className="@container flex flex-wrap gap-[min(0.625rem,2.8vw)]"
    >
      <div
        data-look={isPlate ? "plate" : "text"}
        className={`focus-within:outline-focus-ring relative flex items-stretch overflow-hidden rounded-md border transition-colors duration-150 focus-within:outline-2 focus-within:outline-offset-2 motion-reduce:transition-none ${height} ${isLarge ? "min-w-0 flex-[9999_1_11rem] sm:flex-[9999_1_16rem]" : "min-w-0 flex-1 @max-[17.6rem]:basis-full"} ${isPlate ? "bg-plate-bg border-plate-bg" : "bg-bg-secondary border-border-secondary"}`}
      >
        <span
          aria-hidden="true"
          className={`flex shrink-0 items-center justify-center text-sm font-bold transition-colors duration-150 motion-reduce:transition-none sm:w-12 @max-[17.6rem]:w-5 @max-[17.6rem]:text-[0.625rem] ${isLarge ? "w-10" : "w-[min(2.5rem,11.2vw)]"} ${isPlate ? "bg-plate-blue text-white" : "bg-bg-tertiary text-text-secondary"}`}
        >
          {isPlate ? "UK" : <ChatIcon />}
        </span>
        {/* The light of the car on the button. */}
        <span
          aria-hidden="true"
          className={`from-accent-primary/30 pointer-events-none absolute inset-y-0 right-0 w-2/5 max-w-60 bg-linear-to-l to-transparent transition-opacity duration-200 [clip-path:polygon(100%_36%,0_0,0_100%,100%_64%)] motion-reduce:transition-none ${isPlate || isEmpty ? "opacity-0" : "opacity-100"}`}
        />
        {value === "" ? (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 pr-0 text-base leading-tight sm:left-12 @max-[17.6rem]:left-5 @max-[17.6rem]:pl-1.5 ${isLarge ? "left-10" : "left-[min(2.5rem,11.2vw)]"} ${isPlate ? "text-plate-placeholder font-semibold sm:text-lg" : "text-text-secondary"}`}
          >
            <span className="sm:hidden">{shortHint}</span>
            <span className="max-sm:hidden">{hint}</span>
          </span>
        ) : null}
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label={label}
          aria-invalid={tooLong || isWrong || undefined}
          aria-describedby={tooLong ? lengthProblem : problemId}
          autoComplete="off"
          spellCheck={!isPlate}
          enterKeyHint="go"
          className={`relative min-w-0 flex-1 bg-transparent px-3 focus:outline-none @max-[17.6rem]:px-1 ${isPlate && !isEmpty ? PLATE_TEXT_CLASS : `text-base ${isPlate ? "text-plate-ink" : "text-text-primary"}`}`}
        />
      </div>
      <button
        type="submit"
        disabled={busy || !isReady || tooLong}
        // Firefox keeps a button's old state after a reload, unless this is off. React's types do not know it:
        // https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button#autocomplete
        {...{ autoComplete: "off" }}
        className={`bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md text-base font-bold ${tooLong && isReady && !busy ? "disabled:cursor-not-allowed" : "disabled:cursor-wait"} min-[360px]:gap-2 ${isLarge ? "w-21 grow min-[360px]:w-30" : "w-21 px-[min(0.75rem,3vw)] min-[360px]:w-auto min-[360px]:min-w-[min(7.5rem,34vw)] @max-[17.6rem]:grow"} ${height}`}
      >
        <AskCar
          isLit={!isEmpty || busy}
          isMoving={busy}
          className={`h-auto shrink-0 max-[359px]:hidden ${busy ? "w-12" : isLarge ? "w-8" : "w-[min(2rem,8.9vw)]"}`}
        />
        {/* While it works, the car moves on its own. A narrow phone has no car, so it keeps the word. */}
        <span className={busy ? "text-sm min-[360px]:sr-only" : undefined}>{action}</span>
      </button>
      {tooLong ? (
        <p id={lengthProblem} role="alert" className="text-status-danger basis-full text-base">
          Use {QUESTION_LIMIT.toLocaleString("en-GB")} characters or fewer.
        </p>
      ) : null}
    </form>
  );
}
