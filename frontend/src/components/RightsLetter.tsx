import { useEffect, useRef, useState } from "react";

import { DraftToCopy } from "@/components/DraftToCopy";
import { Choices, FieldProblem } from "@/components/FormFields";
import type { CheckedRights } from "@/components/RightsResult";
import {
  LETTER_FIELD,
  type LetterForm,
  type Wish,
  canReturn,
  isOnFinance,
  letterProblems,
  needsProof,
  plainPlate,
  rightsLetter,
} from "@/lib/rights/letter";
import { VehicleAuditError, fetchVehicleAudit } from "@/lib/vehicles/auditClient";
import { carName } from "@/lib/vehicles/carName";

const WISHES: { value: Wish; label: string }[] = [
  { value: "refund", label: "Return the car for a full refund" },
  { value: "repair", label: "Have it repaired or replaced" },
];

const FIELD_CLASS =
  "border-border-secondary bg-bg-primary text-text-primary min-h-12 w-full rounded-md border px-3 text-base";

/** What the person typed. The page keeps it when the answer above changes. */
export interface LetterWords {
  form: LetterForm;
  draft: string | null;
}

export const NO_WORDS: LetterWords = {
  form: { wish: "", plate: "", fault: "", proof: "", to: "", from: "" },
  draft: null,
};

function TextField({
  id,
  label,
  hint,
  value,
  problem,
  isLong = false,
  maxLength,
  className = "",
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  problem: string | undefined;
  isLong?: boolean;
  maxLength: number;
  className?: string;
  onChange: (value: string) => void;
}) {
  const props = {
    id,
    value,
    maxLength,
    "aria-invalid": problem ? true : undefined,
    "aria-describedby":
      [problem ? `${id}-problem` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") ||
      undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    className: `${FIELD_CLASS} ${problem ? "border-status-danger" : ""} ${className}`,
  };
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-text-primary text-base font-bold">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="text-text-secondary text-sm">
          {hint}
        </p>
      ) : null}
      <FieldProblem id={id}>{problem}</FieldProblem>
      {isLong ? (
        <textarea {...props} rows={3} className={`${props.className} py-2.5 leading-relaxed`} />
      ) : (
        <input {...props} type="text" autoComplete="off" />
      )}
    </div>
  );
}

/** Fills in a letter from the answers, asks for what is missing, and leaves sending to the person. */
export function RightsLetter({
  checked,
  words,
  onWords,
}: {
  checked: Extract<CheckedRights, { seller: "Dealer" }>;
  words: LetterWords;
  onWords: (words: LetterWords) => void;
}) {
  const { form, draft } = words;
  const { report, received, noticed, payment } = checked;
  const [problems, setProblems] = useState(new Map<string, string>());
  const [isFromBefore, setIsFromBefore] = useState(draft !== null);
  const [written, setWritten] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [revision, setRevision] = useState(0);
  const running = useRef<AbortController | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const focusNext = useRef<string | null>(null);

  useEffect(() => () => running.current?.abort(), []);
  useEffect(() => {
    if (!focusNext.current) return;
    if (focusNext.current === "draft") box.current?.focus();
    else document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  });

  function change<Name extends keyof LetterForm>(field: Name, value: LetterForm[Name]) {
    running.current?.abort();
    running.current = null;
    setWriting(false);
    onWords({ ...words, form: { ...form, [field]: value } });
    setProblems(
      (current) => new Map([...current].filter(([name]) => name !== LETTER_FIELD[field])),
    );
    setRevision((current) => current + 1);
  }

  function refuse(found: Map<string, string>) {
    setProblems(found);
    focusNext.current = found.keys().next().value ?? null;
  }

  async function write() {
    const found = letterProblems(form, report);
    if (found.size > 0) {
      refuse(found);
      return;
    }
    setProblems(found);
    running.current?.abort();
    const run = new AbortController();
    running.current = run;
    setWriting(true);
    let car: { name: string; lastMot: string | null } | null = null;
    let carNote: string | null = null;
    try {
      const { vehicle, motHistory } = await fetchVehicleAudit(plainPlate(form.plate), run.signal);
      const before = motHistory
        .map(({ completedDate }) => completedDate)
        .filter((date) => date <= received)
        .sort();
      car = { name: carName(vehicle), lastMot: before.at(-1) ?? null };
    } catch (error) {
      if (running.current !== run) return;
      if (error instanceof VehicleAuditError && error.status === 400) {
        setWriting(false);
        refuse(new Map([[LETTER_FIELD.plate, error.message]]));
        return;
      }
      // The demo knows only its sample cars, so a plate that is not found can still be right.
      const reason =
        error instanceof VehicleAuditError && error.status === 404
          ? error.message
          : "We could not read the car's records just now.";
      carNote = `${reason} The letter has only the number plate, so check it.`;
    }
    if (running.current !== run) return;
    const text = rightsLetter({ form, report, received, noticed, payment, car });
    onWords({ form, draft: text });
    setWritten(text);
    setNote(carNote);
    setIsFromBefore(false);
    setWriting(false);
    setRevision((current) => current + 1);
    focusNext.current = "draft";
  }

  const field = (name: Exclude<keyof LetterForm, "wish">) => ({
    id: LETTER_FIELD[name],
    value: form[name],
    problem: problems.get(LETTER_FIELD[name]),
  });
  const onFinance = isOnFinance(payment);

  return (
    <section
      aria-labelledby="rights-letter"
      className="border-border-secondary bg-bg-secondary flex flex-col gap-6 rounded-lg border p-5 sm:p-6"
    >
      <div>
        <h2 id="rights-letter" className="text-text-primary text-2xl font-bold">
          Write to the {onFinance ? "finance company" : "dealer"}
        </h2>
        <p className="text-text-secondary mt-1 max-w-[68ch] text-base leading-relaxed">
          We fill in a letter from your answers and the car&apos;s records. You can change every
          word, and you send it yourself.{onFinance ? " Send a copy to the dealer too." : ""}
        </p>
      </div>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!writing) void write();
        }}
        className="flex flex-col gap-6"
      >
        {canReturn(report) ? (
          <Choices
            id={LETTER_FIELD.wish}
            legend="What do you want?"
            hint="You can ask for a repair first and still return the car later if it does not work."
            options={WISHES}
            value={form.wish}
            problem={problems.get(LETTER_FIELD.wish)}
            onChange={(wish) => change("wish", wish)}
          />
        ) : null}
        <TextField
          {...field("fault")}
          onChange={(value) => change("fault", value)}
          label="What is wrong with the car?"
          hint="Say what happens, and when. For example: the gearbox slips out of third gear."
          isLong
          maxLength={1000}
        />
        {needsProof(report) ? (
          <TextField
            {...field("proof")}
            onChange={(value) => change("proof", value)}
            label="What shows that the fault was there when you got the car?"
            hint="For example: a report from another garage, with its date."
            isLong
            maxLength={1000}
          />
        ) : null}
        <div className="grid items-end gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <TextField
            {...field("plate")}
            onChange={(value) => change("plate", value)}
            label="The car's number plate"
            maxLength={10}
            className="bg-plate-bg! text-plate-ink! font-mono text-xl font-bold tracking-wider uppercase"
          />
          <TextField
            {...field("to")}
            onChange={(value) => change("to", value)}
            label={onFinance ? "The finance company's name" : "The dealer's name"}
            maxLength={100}
          />
          <TextField
            {...field("from")}
            onChange={(value) => change("from", value)}
            label="Your name"
            maxLength={100}
          />
        </div>
        <button
          type="submit"
          className="border-border-secondary text-text-primary hover:bg-surface-hover min-h-12 cursor-pointer rounded-md border px-5 text-base font-semibold"
        >
          {writing
            ? "Writing..."
            : draft === null
              ? "Write the letter"
              : draft === written
                ? "Write it again"
                : "Write it again, without my changes"}
        </button>
      </form>
      {draft === null ? null : (
        <div className="border-border-primary flex flex-col gap-3 border-t pt-5">
          <DraftToCopy
            noun="letter"
            value={draft}
            boxRef={box}
            revision={revision}
            rows={20}
            warning={
              isFromBefore
                ? "You wrote this before your last check. Read it again, because your rights and the dates may have changed."
                : note
            }
            onChange={(text) => onWords({ form, draft: text })}
          />
        </div>
      )}
    </section>
  );
}
