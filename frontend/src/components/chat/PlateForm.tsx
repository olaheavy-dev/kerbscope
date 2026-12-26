import { type FormEvent, type ReactNode, type Ref, useId } from "react";

import { PlateInput } from "@/components/PlateInput";

/** A number plate and its button. What was typed stays when the check fails. */
export function PlateForm({
  value,
  onChange,
  onCheck,
  problem,
  onRetry,
  busy,
  inputRef,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  onCheck: () => void;
  problem: string | null;
  /** Set when trying the same plate again can help. */
  onRetry?: () => void;
  busy: boolean;
  inputRef?: Ref<HTMLInputElement>;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <form
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (!busy) onCheck();
      }}
      className="border-border-secondary bg-bg-secondary flex flex-col gap-3 rounded-lg border p-4 sm:p-5"
    >
      <label htmlFor={`${id}-plate`} className="text-text-primary text-base font-bold">
        Number plate
      </label>
      <div className="flex flex-wrap gap-3">
        <PlateInput
          id={`${id}-plate`}
          value={value}
          onChange={onChange}
          problemId={problem ? `${id}-problem` : undefined}
          inputRef={inputRef}
        />
        <button
          type="submit"
          disabled={busy}
          className="bg-cta-bg text-cta-ink hover:bg-cta-hover min-h-15 flex-[1_0_10rem] cursor-pointer rounded-md px-6 text-base font-bold disabled:cursor-wait disabled:opacity-60"
        >
          Check this car
        </button>
      </div>
      {problem ? (
        <div
          role="alert"
          className="border-status-danger/50 bg-bg-primary flex flex-wrap items-center justify-between gap-2 rounded-md border px-4 py-3"
        >
          <span id={`${id}-problem`} className="text-status-danger text-base">
            {problem}
          </span>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              disabled={busy}
              className="border-border-secondary text-text-primary hover:bg-surface-hover min-h-11 cursor-pointer rounded-full border px-4 text-sm font-semibold disabled:opacity-60"
            >
              Try again
            </button>
          ) : null}
        </div>
      ) : null}
      {children}
    </form>
  );
}
