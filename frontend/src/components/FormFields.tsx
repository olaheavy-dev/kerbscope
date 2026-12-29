import { Fragment, type ReactNode } from "react";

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
  hint?: ReactNode;
  options: readonly {
    value: Value;
    label: string;
    /** Under this answer: what a person needs to know to choose it. */
    hint?: string;
    /** An info button beside this answer. */
    info?: ReactNode;
  }[];
  value: Value | "";
  problem: string | undefined;
  onChange: (value: Value) => void;
}) {
  return (
    <fieldset
      aria-describedby={hint ? describedBy(id, problem) : problem ? `${id}-problem` : undefined}
    >
      <legend className="text-text-primary text-lg font-bold">{legend}</legend>
      {hint ? (
        <p id={`${id}-hint`} className="text-text-secondary mt-1.5 text-sm">
          {hint}
        </p>
      ) : null}
      <FieldProblem id={id}>{problem}</FieldProblem>
      <div className="mt-1 flex flex-col sm:flex-row sm:flex-wrap sm:gap-x-6">
        {options.map((option, index) => {
          const answer = (
            <label className="text-text-primary flex min-h-11 cursor-pointer items-center gap-2.5 text-base">
              <input
                // The first answer has the question's id, so a mistake can move the focus there.
                id={index === 0 ? id : undefined}
                type="radio"
                name={id}
                checked={value === option.value}
                aria-describedby={option.hint ? `${id}-${option.value}-hint` : undefined}
                onChange={() => onChange(option.value)}
                className="h-5 w-5 shrink-0"
              />
              {option.label}
            </label>
          );
          if (!option.hint) return <Fragment key={option.value}>{answer}</Fragment>;
          return (
            // The explanation opens under the hint, so both can be read together.
            <div key={option.value} data-explained>
              <div className="flex flex-wrap items-center gap-1">
                {answer}
                {option.info}
              </div>
              <p
                id={`${id}-${option.value}-hint`}
                className="text-text-secondary -mt-1.5 mb-1 pl-7.5 text-sm"
              >
                {option.hint}
              </p>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
