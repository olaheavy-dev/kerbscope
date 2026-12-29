import type { ReactNode, Ref } from "react";

/**
 * On a dark panel the border is a light red, which is hard to see beside yellow. There a gap shows the panel between
 * the two.
 */
const PROBLEM_CLASS =
  "border-status-danger border-2 in-[.dark-panel]:bg-clip-content in-[.dark-panel]:p-0.5";

/** The yellow plate with its blue band. Every box for a number plate stands in it, so they all look the same. */
export function PlateFrame({
  className = "min-h-12",
  hasProblem = false,
  children,
}: {
  className?: string;
  hasProblem?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`focus-within:outline-focus-ring bg-plate-bg flex min-w-0 items-stretch overflow-hidden rounded-md focus-within:outline-2 focus-within:outline-offset-2 forced-colors:border ${hasProblem ? PROBLEM_CLASS : ""} ${className}`}
    >
      <span
        aria-hidden="true"
        className="bg-plate-blue flex items-center px-3 text-sm font-bold text-white"
      >
        UK
      </span>
      {children}
    </div>
  );
}

/** For an input inside the frame. */
export const PLATE_FIELD_CLASS =
  "text-plate-ink min-h-12 w-full min-w-0 flex-1 bg-transparent px-3 font-mono text-xl font-bold tracking-wider uppercase focus:outline-none";

/** The box that looks like a number plate. */
export function PlateInput({
  id,
  label,
  value,
  onChange,
  problemId,
  isWrong = Boolean(problemId),
  inputRef,
}: {
  id: string;
  /** Its name, when no label on the page gives it one. */
  label?: string;
  value: string;
  onChange: (value: string) => void;
  /** The id of the words that say what is wrong, when something is. */
  problemId?: string;
  /** False when the words are not about the plate, such as a daily limit. */
  isWrong?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}) {
  return (
    <PlateFrame className="min-h-15 flex-[1_1_13rem]" hasProblem={isWrong}>
      <input
        ref={inputRef}
        id={id}
        aria-label={label}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={isWrong || undefined}
        aria-describedby={problemId}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        maxLength={10}
        placeholder="Number plate"
        className="text-plate-ink placeholder:text-plate-placeholder min-w-0 flex-1 bg-transparent px-3 font-mono text-2xl font-bold tracking-wider uppercase placeholder:font-sans placeholder:text-lg placeholder:font-semibold placeholder:tracking-normal placeholder:normal-case focus:outline-none sm:text-3xl"
      />
    </PlateFrame>
  );
}
