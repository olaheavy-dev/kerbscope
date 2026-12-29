import type { Ref } from "react";

/** The box that looks like a number plate. */
export function PlateInput({
  id,
  value,
  onChange,
  problemId,
  inputRef,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** The id of the words that say what is wrong, when something is. */
  problemId?: string;
  inputRef?: Ref<HTMLInputElement>;
}) {
  return (
    <div className="focus-within:outline-focus-ring bg-plate-bg flex min-h-15 min-w-0 flex-[1_1_13rem] items-stretch overflow-hidden rounded-md outline-2 outline-offset-2 outline-transparent">
      <span
        aria-hidden="true"
        className="bg-plate-blue flex items-center px-3 text-sm font-bold text-white"
      >
        UK
      </span>
      <input
        ref={inputRef}
        id={id}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={problemId ? true : undefined}
        aria-describedby={problemId}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        maxLength={10}
        placeholder="Number plate"
        className="text-plate-ink placeholder:text-plate-placeholder min-w-0 flex-1 bg-transparent px-3 font-mono text-2xl font-bold tracking-wider uppercase placeholder:font-sans placeholder:text-lg placeholder:font-semibold placeholder:tracking-normal placeholder:normal-case focus:outline-none sm:text-3xl"
      />
    </div>
  );
}
