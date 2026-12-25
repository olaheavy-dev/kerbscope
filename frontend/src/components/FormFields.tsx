import type { ReactNode } from "react";

export function FieldProblem({ id, children }: { id: string; children: string | undefined }) {
  return children ? (
    <p id={`${id}-problem`} className="text-status-danger text-sm font-medium">
      {children}
    </p>
  ) : null;
}

export const describedBy = (id: string, problem: string | undefined) =>
  problem ? `${id}-problem ${id}-hint` : `${id}-hint`;

/** A question with a few answers. A mistake shows above the answers. */
export function Choices<Value extends string>({
  id,
  legend,
  hint,
  options,
  value,
  problem,
  onChange,
}: {
  id: string;
  legend: string;
  hint: ReactNode;
  options: readonly { value: Value; label: string }[];
  value: Value | "";
  problem: string | undefined;
  onChange: (value: Value) => void;
}) {
  return (
    <fieldset aria-describedby={describedBy(id, problem)}>
      <legend className="text-text-primary text-lg font-bold">{legend}</legend>
      <p id={`${id}-hint`} className="text-text-secondary mt-1.5 text-sm">
        {hint}
      </p>
      <FieldProblem id={id}>{problem}</FieldProblem>
      <div className="mt-1 flex flex-col sm:flex-row sm:flex-wrap sm:gap-x-6">
        {options.map((option, index) => (
          <label
            key={option.value}
            className="text-text-primary flex min-h-11 cursor-pointer items-center gap-2.5 text-base"
          >
            <input
              // The first answer has the question's id, so a mistake can move the focus there.
              id={index === 0 ? id : undefined}
              type="radio"
              name={id}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="accent-accent-primary h-5 w-5 shrink-0"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
