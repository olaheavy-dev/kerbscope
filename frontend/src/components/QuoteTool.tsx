"use client";

import { useEffect, useId, useRef, useState } from "react";

import {
  ComparedWith,
  LineMatch,
  type MotComparison,
  QuoteMotLines,
  compareQuote,
} from "@/components/QuoteMotLines";
import { CHIP_CLASS, SUBMIT_CLASS } from "@/components/chat/cardClasses";
import { LimitLine } from "@/components/ErrorBox";
import { ErrorReference } from "@/components/ErrorReference";
import { Notice } from "@/components/FinanceAnswer";
import { PlusIcon, SumsIcon } from "@/components/Icons";
import { PLATE_FIELD_CLASS, PlateFrame } from "@/components/PlateInput";
import { QuoteCar } from "@/components/QuoteCar";
import { QuoteMessage } from "@/components/QuoteMessage";
import { type CheckedQuote, QuoteResult, describeQuote } from "@/components/QuoteResult";
import { VatHelp } from "@/components/VatHelp";
import { api } from "@/lib/api/browser";
import { referenceOf } from "@/lib/api/reference";
import { isBusyElsewhere } from "@/lib/focus";
import { useFocusNext } from "@/lib/useFocusNext";
import { thingsToAsk } from "@/lib/quote/garageMessage";
import { parseMoney } from "@/lib/quote/money";
import {
  MAX_DESCRIPTION,
  MAX_LINES,
  type QuoteForm,
  type QuoteLine,
  TOTAL_FIELD,
  VAT_FIELD,
  type VatMode,
  priceField,
  quoteProblems,
  toRequest,
} from "@/lib/quote/quoteForm";
import { VehicleAuditError, fetchVehicleAudit } from "@/lib/vehicles/auditClient";
import { limitOf } from "@/lib/vehicles/limits";

const FAILED = "We could not check the quote just now. Your figures are still here. Try again.";

const STOPPED = "This check stopped when you left this page.";
const MOT_FAILED = "We could not read the last MOT just now. Try again in a few minutes.";

const VAT_MODES: { mode: VatMode; label: string }[] = [
  { mode: "Added", label: "VAT is added at the end" },
  { mode: "Included", label: "The prices include VAT" },
  { mode: "None", label: "There is no VAT" },
];

const FIELD_CLASS =
  "border-border-secondary bg-bg-primary text-text-primary min-h-12 w-full rounded-md border px-3 text-base";

const newLine = (id: number, kind: QuoteLine["kind"]): QuoteLine => ({
  id,
  kind,
  description: "",
  amount: "",
  noVat: false,
});

function reasonFrom(error: unknown): string {
  const reason = (error as { error?: unknown } | undefined)?.error;
  return typeof reason === "string" ? reason : FAILED;
}

function AmountField({
  id,
  label,
  value,
  problem,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  problem: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-text-primary text-sm font-semibold">
        {label}
      </label>
      {problem ? (
        <p id={`${id}-problem`} className="text-status-danger text-sm font-medium">
          {problem}
        </p>
      ) : null}
      <div className="relative">
        <span
          aria-hidden="true"
          className="text-text-secondary pointer-events-none absolute inset-y-0 left-3 flex items-center"
        >
          £
        </span>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-problem` : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={`${FIELD_CLASS} pl-7 tabular-nums ${problem ? "border-status-danger" : ""}`}
        />
      </div>
    </div>
  );
}

/** What one press of "Check the quote" asked about. Each answer on the page keeps the one that made it. */
interface Asked {
  run: number;
  /** Every figure and the number plate, to tell if the person changed one since. */
  key: string;
  plate: string;
  /** The work lines, so that each answer about the MOT stays beside its own line. */
  ids: number[];
  work: { text: string; amount: number }[];
}

export const CHANGED_QUOTE = {
  title: "You changed the quote",
  text: 'Press "Check the quote" for a new answer.',
  /** The card in the chat has no button to check with: the form is in its window. */
  cardText: 'Choose "Change the quote", then press "Check the quote".',
};

/** What the card in the chat says about the quote. */
export interface QuoteSummary {
  /** The person typed something that is worth keeping. */
  isStarted: boolean;
  checking: boolean;
  /** Why the last check gave no answer. */
  failure: string | null;
  checked: CheckedQuote | null;
  /** The person changed the quote after this answer. */
  isOld: boolean;
  /** The answer about the last MOT, or null when there was no number plate. */
  mot: MotSummary | null;
}

interface MotSummary {
  name: string;
  value: string;
  isReading?: boolean;
  /** Why the MOT could not be compared. */
  problem?: string;
}

/** The lines that look like something on the last MOT. The window says which, and how sure we are. */
function motSummary(mot: MotComparison | null): MotSummary | null {
  if (!mot) return null;
  const name = "Last MOT";
  if (mot.status === "loading") return { name, value: "Checking...", isReading: true };
  if (mot.status === "failed") return { name, value: "Not compared", problem: mot.message };
  const comparison = compareQuote(mot);
  if (!comparison) return { name, value: "Not compared" };
  if (!comparison.hasRecorded) return { name, value: "No faults recorded" };
  const count = (kind: string) => comparison.lines.filter((line) => line.kind === kind).length;
  const all = comparison.lines.length;
  // The same words as the window has for each kind.
  const others = [
    { number: count("partly"), words: "partly" },
    { number: count("unclear"), words: "not clear" },
    { number: count("unread"), words: "not compared" },
  ].filter(({ number }) => number > 0);
  return {
    name: "Looks like an MOT item",
    value: [
      `${count("matched")} of ${all} ${all === 1 ? "line" : "lines"}`,
      ...others.map(({ number, words }) => `${number} ${words}`),
    ].join(", "),
  };
}

/**
 * A driver types in a garage's quote, and the API checks its sums. Nothing is saved. More than one can be in
 * the document, so every id and name is its own.
 */
export function QuoteTool({
  firstPlate = "",
  onSummary,
}: {
  firstPlate?: string;
  onSummary?: (summary: QuoteSummary) => void;
}) {
  const uid = useId();
  const idOf = (field: string) => `${uid}-${field}`;
  const [form, setForm] = useState<QuoteForm>({
    lines: [newLine(1, "work")],
    vatMode: "Added",
    vat: "",
    total: "",
  });
  const [plate, setPlate] = useState(firstPlate);
  const [mot, setMot] = useState<{ state: MotComparison; from: Asked } | null>(null);
  // Kept apart from the drafts that the message writes, so that a new check does not lose them.
  const [ownWords, setOwnWords] = useState<string | null>(null);
  const [nextId, setNextId] = useState(2);
  const [problems, setProblems] = useState(new Map<string, string>());
  const [checked, setChecked] = useState<CheckedQuote | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  /** From the API, when it sent one with the failure. */
  const [reference, setReference] = useState<string>();
  const limit = failure ? limitOf(failure) : null;
  const [checking, setChecking] = useState(false);
  /** The figures that the sums on the page were worked out from, or null. */
  const [asked, setAsked] = useState<Asked | null>(null);
  const runs = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const running = useRef<AbortController | null>(null);
  /** A read of the MOT that shows when it arrives, whatever the sums do. An edit does not stop it. */
  const reading = useRef<AbortController | null>(null);
  const waitsForSums = useRef(false);
  const focusNext = useFocusNext((id) => document.getElementById(`${uid}-${id}`)?.focus());
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const linesHeading = useRef<HTMLHeadingElement>(null);
  const shown = useRef<CheckedQuote | null>(null);
  /** What had the focus when the person pressed the button. */
  const atPress = useRef<Element | null>(null);

  useEffect(() => {
    // Next.js runs this again when a person comes back to the page, so each result moves the focus once.
    if (!checked || shown.current === checked) return;
    shown.current = checked;
    // In the chat, the person can be typing somewhere else by now. Then the status line tells them.
    if (isBusyElsewhere(root.current, atPress.current)) return;
    resultHeading.current?.focus({ preventScroll: true });
    resultHeading.current?.closest("section")?.scrollIntoView?.({
      block: "nearest",
    });
  }, [checked]);

  const isStarted =
    plate !== firstPlate ||
    form.vatMode !== "Added" ||
    [form.vat, form.total].some(Boolean) ||
    form.lines.length > 1 ||
    form.lines.some(({ description, amount }) => description || amount);
  const registration = plate.replace(/[^a-z0-9]/gi, "").toUpperCase();
  const key = JSON.stringify([form.lines, form.vatMode, form.vat, form.total, registration]);
  // One rule for every answer (#517): it is old when what made it differs from what is in the form now. An old
  // answer stays where it is, with a mark, and nothing from it can be copied. Under a line and above the lines,
  // only the words and the plate make the note, so a new price leaves them as they are.
  const isOld = (checked !== null && asked?.key !== key) || (mot !== null && mot.from.key !== key);
  const isOtherPlate = mot !== null && mot.from.plate !== registration;
  const car = mot?.state.status === "done" && !isOtherPlate ? mot.state.audit : null;

  useEffect(() => {
    onSummary?.({
      isStarted,
      checking,
      failure,
      checked,
      isOld,
      mot: motSummary(mot?.state ?? null),
    });
  }, [onSummary, isStarted, checking, failure, checked, isOld, mot]);

  // Runs when the person starts again, and when Next.js hides the page because they left it.
  useEffect(
    () => () => {
      running.current?.abort();
      running.current = null;
      reading.current?.abort();
      reading.current = null;
      setMot((current) =>
        current?.state.status === "loading"
          ? { ...current, state: { status: "failed", message: STOPPED } }
          : current,
      );
      if (!waitsForSums.current) return;
      waitsForSums.current = false;
      setChecking(false);
      setFailure(STOPPED);
    },
    [],
  );

  // The answers stay after a change, and the page says that they are old. So nothing moves (#517).
  function change(next: Partial<QuoteForm>, field?: string) {
    running.current?.abort();
    running.current = null;
    waitsForSums.current = false;
    setChecking(false);
    setFailure(null);
    setForm((current) => ({ ...current, ...next }));
    if (field) {
      setProblems((current) => new Map([...current].filter(([name]) => name !== field)));
    }
  }

  function changeLine(id: number, next: Partial<QuoteLine>) {
    change(
      { lines: form.lines.map((line) => (line.id === id ? { ...line, ...next } : line)) },
      "amount" in next ? priceField(id) : undefined,
    );
  }

  function addLine(kind: QuoteLine["kind"]) {
    change({ lines: [...form.lines, newLine(nextId, kind)] });
    focusNext(`description-${nextId}`);
    setNextId(nextId + 1);
  }

  function removeLine(id: number) {
    change({ lines: form.lines.filter((line) => line.id !== id) }, priceField(id));
    focusNext("add-line");
  }

  // A discount is not work, so there is nothing to compare or to ask.
  const workLines = form.lines
    .filter(({ kind }) => kind === "work")
    .map(({ description, amount }) => ({
      text: description.trim(),
      amount: parseMoney(amount) ?? 0,
    }));

  /** What there is to ask, from the result on the page. */
  function toAsk(quote: CheckedQuote) {
    const { question, mayBeRounding = false } = describeQuote(quote);
    return thingsToAsk({
      lines: asked?.work ?? [],
      history: mot?.state.status === "done" ? mot.state.audit.motHistory : [],
      sums: question ? { question, mayBeRounding } : null,
    });
  }

  /** What the last MOT says about these lines. */
  async function compareLines(run: AbortController): Promise<MotComparison> {
    try {
      const audit = await fetchVehicleAudit(registration, run.signal);
      return { status: "done", audit, texts: workLines.map(({ text }) => text) };
    } catch (error) {
      return error instanceof VehicleAuditError
        ? { status: "failed", message: error.message, reference: error.reference }
        : { status: "failed", message: MOT_FAILED };
    }
  }

  async function check() {
    atPress.current = document.activeElement;
    const found = quoteProblems(form);
    setProblems(found);
    const [firstProblem] = found.keys();
    if (firstProblem) {
      focusNext(firstProblem);
      return;
    }

    running.current?.abort();
    const run = new AbortController();
    running.current = run;
    waitsForSums.current = true;
    setChecking(true);
    setFailure(null);
    setReference(undefined);
    runs.current += 1;
    const from: Asked = {
      run: runs.current,
      key,
      plate: registration,
      ids: form.lines.filter(({ kind }) => kind === "work").map(({ id }) => id),
      work: workLines,
    };
    // With old answers on the page, the new ones take their place together, when all have come. A MOT that
    // is still being read is not an old answer: it is read again, and shows when it arrives.
    reading.current?.abort();
    reading.current = null;
    const isHeld = mot ? mot.state.status !== "loading" : checked !== null;
    let held: Promise<MotComparison> | null = null;
    if (isHeld) {
      held = registration ? compareLines(run) : null;
    } else if (registration) {
      const reader = new AbortController();
      reading.current = reader;
      setMot({ state: { status: "loading" }, from });
      void compareLines(reader).then((state) => {
        if (reading.current === reader) setMot({ state, from });
      });
    } else {
      setMot(null);
    }
    const request = toRequest(form);
    try {
      const { data, error } = await api.POST("/v1/verifiers/quote-check", {
        body: request,
        signal: run.signal,
      });
      if (running.current !== run) return;
      if (data) {
        if (isHeld) {
          const state = held ? await held : null;
          if (running.current !== run) return;
          setMot(state ? { state, from } : null);
        }
        setAsked(from);
        setChecked({ request, report: data });
      } else {
        setFailure(reasonFrom(error));
        setReference(referenceOf(error));
      }
    } catch {
      if (running.current !== run) return;
      setFailure(FAILED);
    }
    waitsForSums.current = false;
    setChecking(false);
  }

  const { lines, vatMode, vat, total } = form;
  const isFull = lines.length >= MAX_LINES;
  const comparison = mot?.state.status === "done" ? compareQuote(mot.state) : null;
  // By line, not by place: a line that was added has no answer, and no answer moves to another line.
  const answers = new Map(
    mot?.from.ids.map((id, index) => [
      id,
      { answer: comparison?.lines[index], words: mot.from.work[index]!.text },
    ]),
  );

  function seeLines() {
    linesHeading.current?.focus({ preventScroll: true });
    linesHeading.current?.scrollIntoView?.({ block: "start" });
  }

  return (
    <div
      ref={root}
      className="grid min-w-0 grid-cols-1 content-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,6fr)] lg:items-start"
    >
      <div className="flex min-w-0 flex-col gap-6">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!checking) void check();
          }}
          className="border-border-primary bg-bg-secondary flex flex-col gap-6 rounded-lg border px-[min(1rem,4vw)] py-4 sm:p-6"
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor={idOf("plate")} className="text-text-primary text-lg font-bold">
              Number plate (optional)
            </label>
            <p id={idOf("plate-hint")} className="text-text-secondary text-sm">
              Add it to compare your quote with the last MOT.
            </p>
            <PlateFrame className="w-full max-w-56">
              <input
                id={idOf("plate")}
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={10}
                value={plate}
                aria-describedby={idOf("plate-hint")}
                onChange={(event) => {
                  change({});
                  setPlate(event.target.value);
                }}
                className={PLATE_FIELD_CLASS}
              />
            </PlateFrame>
            {car ? <QuoteCar audit={car} /> : null}
          </div>

          <fieldset>
            <legend className="text-text-primary text-lg font-bold">
              How does the quote show VAT?
            </legend>
            <div className="mt-2 flex flex-col sm:flex-row sm:flex-wrap sm:gap-x-6">
              {VAT_MODES.map(({ mode, label }) => (
                <label
                  key={mode}
                  className="text-text-primary flex min-h-11 cursor-pointer items-center gap-2.5 text-base"
                >
                  <input
                    type="radio"
                    name={idOf("vat-mode")}
                    checked={vatMode === mode}
                    onChange={() => change({ vatMode: mode }, VAT_FIELD)}
                    className="h-5 w-5"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col gap-4">
            <h2
              ref={linesHeading}
              tabIndex={-1}
              className="text-text-primary scroll-mt-16 text-lg font-bold outline-none"
            >
              Lines on your quote
            </h2>
            {comparison ? <ComparedWith comparison={comparison} isOld={isOtherPlate} /> : null}
            {lines.map(({ id, kind, description, amount, noVat }, index) => {
              const made = answers.get(id);
              return (
                <fieldset
                  key={id}
                  className="border-border-primary min-w-0 rounded-md border px-[min(1rem,4vw)] py-4"
                >
                  <legend className="sr-only">Line {index + 1}</legend>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_11rem] sm:items-end">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor={idOf(`description-${id}`)}
                        className="text-text-primary text-sm font-semibold"
                      >
                        What is it for? (optional)
                      </label>
                      <input
                        id={idOf(`description-${id}`)}
                        type="text"
                        autoComplete="off"
                        maxLength={MAX_DESCRIPTION}
                        value={description}
                        onChange={(event) => changeLine(id, { description: event.target.value })}
                        className={FIELD_CLASS}
                      />
                    </div>
                    <AmountField
                      id={idOf(priceField(id))}
                      label={kind === "discount" ? "Discount, in pounds" : "Price, in pounds"}
                      value={amount}
                      problem={problems.get(priceField(id))}
                      onChange={(value) => changeLine(id, { amount: value })}
                    />
                  </div>
                  {vatMode !== "None" || lines.length > 1 ? (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
                      {vatMode === "None" ? (
                        <span />
                      ) : (
                        <label className="text-text-secondary flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
                          <input
                            type="checkbox"
                            checked={noVat}
                            onChange={(event) => changeLine(id, { noVat: event.target.checked })}
                            className="h-5 w-5"
                          />
                          {kind === "discount"
                            ? "No VAT on this discount, such as money off the final total"
                            : "No VAT on this line, such as an MOT fee"}
                        </label>
                      )}
                      {lines.length > 1 ? (
                        <button
                          type="button"
                          aria-label={`Remove line ${index + 1}`}
                          onClick={() => removeLine(id)}
                          className="text-text-primary min-h-11 cursor-pointer px-1 text-sm font-semibold underline underline-offset-4"
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  {made?.answer && comparison ? (
                    <LineMatch
                      line={made.answer}
                      comparison={comparison}
                      isOld={isOtherPlate || made.words !== description.trim()}
                    />
                  ) : null}
                </fieldset>
              );
            })}
            <div className="flex flex-wrap gap-3">
              <button
                id={idOf("add-line")}
                type="button"
                disabled={isFull}
                onClick={() => addLine("work")}
                className={CHIP_CLASS}
              >
                <PlusIcon />
                Add a line
              </button>
              <button
                type="button"
                disabled={isFull}
                onClick={() => addLine("discount")}
                className={CHIP_CLASS}
              >
                <PlusIcon />
                Add a discount
              </button>
            </div>
            {isFull ? (
              <p className="text-text-secondary mt-2 text-sm">
                A quote can have up to {MAX_LINES} lines.
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
            {vatMode === "None" ? null : (
              <AmountField
                id={idOf(VAT_FIELD)}
                label="VAT on the quote, in pounds (optional)"
                value={vat}
                problem={problems.get(VAT_FIELD)}
                onChange={(value) => change({ vat: value }, VAT_FIELD)}
              />
            )}
            <AmountField
              id={idOf(TOTAL_FIELD)}
              label="Total on the quote, in pounds (optional)"
              value={total}
              problem={problems.get(TOTAL_FIELD)}
              onChange={(value) => change({ total: value }, TOTAL_FIELD)}
            />
          </div>

          {limit ? <LimitLine limit={limit} /> : null}
          {failure && !limit ? (
            <p
              role="alert"
              className="border-status-danger/50 bg-bg-primary text-status-danger rounded-md border px-4 py-3 text-sm"
            >
              {failure}
            </p>
          ) : null}
          {failure && reference ? <ErrorReference value={reference} /> : null}
          <button type="submit" aria-disabled={checking} className={SUBMIT_CLASS}>
            <SumsIcon className="h-5 w-5 shrink-0" />
            Check the quote
          </button>
          <p role="status" className="sr-only">
            {checking
              ? "Checking the quote..."
              : isOld
                ? `${CHANGED_QUOTE.title}. ${CHANGED_QUOTE.text}`
                : checked
                  ? describeQuote(checked).heading
                  : ""}
          </p>
        </form>
        <p className="text-text-secondary text-sm leading-relaxed">
          Free, with no account. We do not save your quote.
        </p>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        {isOld ? (
          <Notice tone="plain" title={CHANGED_QUOTE.title}>
            <p>{CHANGED_QUOTE.text}</p>
          </Notice>
        ) : null}
        {checked ? <QuoteResult quote={checked} headingRef={resultHeading} /> : null}
        {mot ? (
          <QuoteMotLines state={mot.state} comparison={comparison} onSeeLines={seeLines} />
        ) : null}
        {checked && mot?.state.status !== "loading" ? (
          <QuoteMessage
            // A new check starts the message again.
            key={asked?.run}
            isOld={isOld}
            things={toAsk(checked)}
            ownWords={ownWords}
            onOwnWords={setOwnWords}
            plate={mot?.state.status === "done" ? mot.state.audit.vehicle.registrationNumber : ""}
          />
        ) : null}
        <VatHelp isOpen={!checked} />
      </div>
    </div>
  );
}
