import { type RefObject, useEffect, useId, useRef, useState } from "react";

import { CHIP_CLASS, SUBMIT_CLASS } from "@/components/chat/cardClasses";
import { IconTile } from "@/components/IconTile";
import { LetterIcon, PencilIcon } from "@/components/Icons";
import { PLATE_FIELD_CLASS, PlateFrame } from "@/components/PlateInput";
import { DraftToCopy } from "@/components/DraftToCopy";
import { Choices, FieldProblem } from "@/components/FormFields";
import type { CheckedRights } from "@/components/RightsResult";
import { isBusyElsewhere } from "@/lib/focus";
import { useFocusNext } from "@/lib/useFocusNext";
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
import { wasMotHistoryRead } from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";

// On finance the refund is what the person has paid so far (section 20(14)).
const wishes = (onFinance: boolean): { value: Wish; label: string }[] => [
  {
    value: "refund",
    label: onFinance
      ? "Return the car and get back what you have paid"
      : "Return the car for a full refund",
  },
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
  form: { wish: "", plate: "", fault: "", proof: "", to: "", dealer: "", agreement: "", from: "" },
  draft: null,
};

function TextField({
  id,
  label,
  hint,
  value,
  problem,
  isLong = false,
  isPlate = false,
  maxLength,
  autoComplete = "off",
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  problem: string | undefined;
  isLong?: boolean;
  isPlate?: boolean;
  maxLength?: number;
  autoComplete?: "name" | "off";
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
    className: `${FIELD_CLASS} ${problem ? "border-status-danger" : ""}`,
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
      ) : isPlate ? (
        <PlateFrame hasProblem={Boolean(problem)}>
          <input {...props} type="text" autoComplete="off" className={PLATE_FIELD_CLASS} />
        </PlateFrame>
      ) : (
        <input {...props} type="text" autoComplete={autoComplete} />
      )}
    </div>
  );
}

/** Fills in a letter from the answers, asks for what is missing, and leaves sending to the person. */
export function RightsLetter({
  checked,
  tool,
  words,
  onWords,
  isOpen,
  onStart,
}: {
  checked: Extract<CheckedRights, { seller: "Dealer" }>;
  /** The rights check that this letter is a part of. */
  tool: RefObject<HTMLElement | null>;
  words: LetterWords;
  onWords: (words: LetterWords) => void;
  /** False until the person asks for the letter: then only what it is shows. */
  isOpen: boolean;
  onStart: () => void;
}) {
  const uid = useId();
  const { form, draft } = words;
  const { report, received, noticed, payment, today } = checked;
  const onFinance = isOnFinance(payment);
  const [problems, setProblems] = useState(new Map<string, string>());
  const [isFromBefore, setIsFromBefore] = useState(draft !== null);
  const [isBehind, setIsBehind] = useState(false);
  const [written, setWritten] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [stopped, setStopped] = useState(false);
  /** What a screen reader hears when the writing ends. */
  const [said, setSaid] = useState("");
  const [revision, setRevision] = useState(0);
  const running = useRef<AbortController | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  /** What had the focus when the person pressed the button. */
  const atPress = useRef<Element | null>(null);
  const focusNext = useFocusNext((id) => {
    // Reading the records takes a moment, so the person can be typing somewhere else by now.
    if (isBusyElsewhere(tool.current, atPress.current)) return;
    if (id === "draft") box.current?.focus();
    else document.getElementById(`${uid}-${id}`)?.focus();
  });

  // Runs when the person starts again, and when Next.js hides the page because they left it.
  useEffect(
    () => () => {
      if (running.current) setStopped(true);
      stop();
    },
    [],
  );

  /** Ends the letter being written, so that it never appears after the person moved on. */
  function stop() {
    running.current?.abort();
    running.current = null;
    setWriting(false);
    setSaid("");
  }

  function change<Name extends keyof LetterForm>(field: Name, value: LetterForm[Name]) {
    stop();
    setStopped(false);
    if (draft !== null) setIsBehind(true);
    onWords({ ...words, form: { ...form, [field]: value } });
    setProblems(
      (current) => new Map([...current].filter(([name]) => name !== LETTER_FIELD[field])),
    );
    setRevision((current) => current + 1);
  }

  function refuse(found: Map<string, string>) {
    setProblems(found);
    const [first] = found.keys();
    if (first) focusNext(first);
  }

  async function write() {
    atPress.current = document.activeElement;
    const found = letterProblems(form, report, payment);
    if (found.size > 0) {
      refuse(found);
      return;
    }
    setProblems(found);
    running.current?.abort();
    const run = new AbortController();
    running.current = run;
    setStopped(false);
    setWriting(true);
    let car: { name: string; lastMot: string | null } | null = null;
    let carNote: string | null = null;
    try {
      const audit = await fetchVehicleAudit(plainPlate(form.plate), run.signal);
      const { vehicle, motHistory } = audit;
      const before = motHistory
        .map(({ completedDate }) => completedDate)
        .filter((date) => date < received)
        .sort();
      car = { name: carName(vehicle), lastMot: before.at(-1) ?? null };
      if (!wasMotHistoryRead(audit)) {
        carNote =
          "We could not read the MOT history just now, so the letter does not name an MOT test.";
      }
    } catch (error) {
      if (running.current !== run) return;
      if (error instanceof VehicleAuditError && error.status === 400) {
        stop();
        setSaid(error.message);
        refuse(new Map([[LETTER_FIELD.plate, error.message]]));
        return;
      }
      // Our own testing knows only the made-up cars, so a plate that is not found can still be right.
      const reason =
        // Also the words for a visitor who has checked enough cars today (#62).
        error instanceof VehicleAuditError && [404, 429].includes(error.status)
          ? error.message
          : "We could not read the car's records just now.";
      carNote = `${reason} The letter has only the number plate, so check it.`;
    }
    if (running.current !== run) return;
    const text = rightsLetter({ form, report, received, noticed, payment, today, car });
    onWords({ form, draft: text });
    setWritten(text);
    setNote(carNote);
    setIsFromBefore(false);
    setIsBehind(false);
    stop();
    setSaid("Your letter is ready.");
    setRevision((current) => current + 1);
    focusNext("draft");
  }

  const field = (name: Exclude<keyof LetterForm, "wish">) => ({
    id: `${uid}-${LETTER_FIELD[name]}`,
    value: form[name],
    problem: problems.get(LETTER_FIELD[name]),
  });

  return (
    <section
      aria-labelledby={`${uid}-title`}
      className="border-border-primary bg-bg-secondary flex flex-col gap-6 rounded-lg border p-5 sm:p-6"
    >
      <div>
        {/* With large text, the title goes under its icon when its longest word has no room beside it. */}
        <div className="flex flex-wrap items-center gap-3.5">
          <IconTile Icon={LetterIcon} />
          <h2
            id={`${uid}-title`}
            data-part="letter"
            tabIndex={-1}
            className="text-text-primary min-w-min flex-1 scroll-mt-5 text-xl leading-tight font-bold outline-none sm:text-2xl"
          >
            Write to the {onFinance ? "finance company" : "dealer"}
          </h2>
        </div>
        <p className="text-text-secondary mt-3 max-w-[68ch] text-base leading-relaxed">
          We fill in a letter from your answers and the car&apos;s records. You can change every
          word, and you send it yourself.{onFinance ? " Send a copy to the dealer too." : ""}
        </p>
        {canReturn(report) ? null : (
          <p className="text-text-primary mt-3 max-w-[68ch] text-base leading-relaxed">
            <strong>Has a repair already failed?</strong> You may be able to return the car or pay
            less for it. This letter does not ask for that, so get free help before you send it.
          </p>
        )}
      </div>
      {isOpen ? null : (
        <button
          type="button"
          onClick={() => {
            atPress.current = document.activeElement;
            focusNext(canReturn(report) ? LETTER_FIELD.wish : LETTER_FIELD.fault);
            onStart();
          }}
          className={`${SUBMIT_CLASS} sm:self-start sm:px-8`}
        >
          <PencilIcon />
          Start the letter
        </button>
      )}
      {isOpen ? (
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
              id={`${uid}-${LETTER_FIELD.wish}`}
              legend="What do you want?"
              hint="If you ask for a repair, you must give them a reasonable time to do it before you can return the car."
              options={wishes(onFinance)}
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
          />
          {needsProof(report) ? (
            <TextField
              {...field("proof")}
              onChange={(value) => change("proof", value)}
              label="What shows that the fault was there when you got the car?"
              hint="For example: a report from another garage, with its date."
              isLong
            />
          ) : null}
          <div className="grid items-end gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <TextField
              {...field("plate")}
              onChange={(value) => change("plate", value)}
              label="The car's number plate"
              maxLength={10}
              isPlate
            />
            <TextField
              {...field("to")}
              onChange={(value) => change("to", value)}
              label={onFinance ? "The finance company's name" : "The dealer's name"}
              maxLength={100}
            />
            {onFinance ? (
              <>
                <TextField
                  {...field("dealer")}
                  onChange={(value) => change("dealer", value)}
                  label="The dealer's name"
                  maxLength={100}
                />
                <TextField
                  {...field("agreement")}
                  onChange={(value) => change("agreement", value)}
                  label="Your agreement number"
                  maxLength={40}
                />
              </>
            ) : null}
            <TextField
              {...field("from")}
              onChange={(value) => change("from", value)}
              label="Your name"
              autoComplete="name"
              maxLength={100}
            />
          </div>
          <button type="submit" className={`${CHIP_CLASS} min-h-12! justify-center text-base!`}>
            <PencilIcon />
            {writing
              ? "Writing..."
              : draft === null
                ? "Write the letter"
                : draft === written
                  ? "Write it again"
                  : "Write it again, without my changes"}
          </button>
        </form>
      ) : null}
      {stopped ? (
        <p role="alert" className="text-status-danger text-base font-medium">
          We stopped writing the letter when you left this page. Write it again.
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {writing ? "Writing the letter." : said}
      </p>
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
                : isBehind
                  ? "You changed an answer, and the letter still has the old one. Write it again, or change the letter."
                  : note
            }
            onChange={(text) => {
              // The person's own words win over a letter that is still being written.
              stop();
              onWords({ form, draft: text });
            }}
          />
          {canReturn(report) && form.wish === "refund" && report.lastDayToReject ? (
            <p className="text-text-primary text-base leading-relaxed">
              <strong>Send it in time.</strong> They must get it by{" "}
              {formatDate(report.lastDayToReject)}. Keep proof of when you sent it.
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
