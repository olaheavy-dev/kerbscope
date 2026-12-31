"use client";

import {
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";

import { CHIP_CLASS, SUBMIT_CLASS } from "@/components/chat/cardClasses";
import { LimitLine } from "@/components/ErrorBox";
import { ErrorReference } from "@/components/ErrorReference";
import { Choices, FieldProblem, describedBy } from "@/components/FormFields";
import { IconTile } from "@/components/IconTile";
import { InfoButton } from "@/components/InfoButton";
import { ChecklistIcon, PencilIcon, ScalesIcon } from "@/components/Icons";
import { type LetterWords, NO_WORDS, RightsLetter } from "@/components/RightsLetter";
import {
  type CheckedRights,
  RightsNotes,
  RightsResult,
  TimeLimits,
} from "@/components/RightsResult";
import { api } from "@/lib/api/browser";
import { referenceOf } from "@/lib/api/reference";
import { isBusyElsewhere } from "@/lib/focus";
import { useFocusNext } from "@/lib/useFocusNext";
import {
  EMPTY_FORM,
  FIELD,
  type PaymentMethod,
  type RightsForm,
  type SellerType,
  rightsProblems,
} from "@/lib/rights/rightsForm";
import { todayInUk } from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import { limitOf } from "@/lib/vehicles/limits";

const FAILED = "We could not check your dates just now. They are still here. Try again.";
const STOPPED = "This check stopped when you left this page.";
const REFUSED = "We could not use these dates. Check them, and check the date on your device.";

/** A limit for a short time, in the API's own words. One for the day names another check, so it gets ours, as any other refusal does. */
function reasonFrom(error: unknown, status: number): string {
  const reason = (error as { error?: unknown } | undefined)?.error;
  if (typeof reason === "string" && limitOf(reason)?.kind === "busy") return reason;
  return status === 400 ? REFUSED : FAILED;
}

const SELLERS: { value: SellerType; label: string; hint?: string; info?: ReactNode }[] = [
  {
    value: "Dealer",
    label: "A dealer",
    // It stays in view: a person who buys from somebody's home could choose the wrong answer.
    hint: "Anyone who sells cars as a business.",
    info: (
      <InfoButton about="About dealers">
        A dealer is anyone who sells cars as a business, even from home or online, and even if the
        advert says private.
      </InfoButton>
    ),
  },
  { value: "Private", label: "A private seller" },
];

const PAYMENTS: { value: PaymentMethod; label: string }[] = [
  { value: "Cash", label: "Debit card, bank transfer, cash or a bank loan" },
  { value: "CreditCard", label: "Credit card" },
  { value: "HpFinance", label: "Hire purchase (HP)" },
  { value: "PcpFinance", label: "PCP finance" },
];

function DateField({
  id,
  label,
  hint,
  value,
  problem,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  problem: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-text-primary text-lg font-bold">
        {label}
      </label>
      <p id={`${id}-hint`} className="text-text-secondary text-sm">
        {hint}
      </p>
      <FieldProblem id={id}>{problem}</FieldProblem>
      <input
        id={id}
        type="date"
        value={value}
        aria-invalid={problem ? true : undefined}
        aria-describedby={describedBy(id, problem)}
        onChange={(event) => onChange(event.target.value)}
        className={`bg-bg-primary text-text-primary mt-auto min-h-12 w-full max-w-72 min-w-0 rounded-md border px-3 text-base ${
          problem ? "border-status-danger" : "border-border-secondary"
        }`}
      />
    </div>
  );
}

/** What the person answered, in one line, with the way back to the questions. */
function AnswersGiven({ checked, onChange }: { checked: CheckedRights; onChange: () => void }) {
  const seller = SELLERS.find(({ value }) => value === checked.seller)!.label;
  return (
    <section
      aria-label="Your answers"
      className="border-border-primary bg-bg-secondary flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border p-4 sm:px-6"
    >
      <div className="flex min-w-0 flex-1 basis-64 items-center gap-3.5">
        <IconTile Icon={ChecklistIcon} />
        <p className="text-text-primary min-w-0 text-base leading-relaxed">
          {checked.seller === "Dealer"
            ? `${seller}, ${formatDate(checked.received)}. Fault noticed ${formatDate(checked.noticed)}. ${PAYMENTS.find(({ value }) => value === checked.payment)!.label}.`
            : `${seller}.`}
        </p>
      </div>
      <button type="button" onClick={onChange} className={CHIP_CLASS}>
        <PencilIcon />
        Change my answers
      </button>
    </section>
  );
}

/** What a button outside the tool can open in it. */
export interface RightsToolHandle {
  show: (part: "result" | "letter" | "answers") => void;
}

/** What the card in the chat says about the person's rights. */
export interface RightsSummary {
  /** The person answered something that is worth keeping. */
  isStarted: boolean;
  checking: boolean;
  /** Why the last check gave no answer. */
  failure: string | null;
  checked: CheckedRights | null;
}

/**
 * Four questions, the person's rights and a letter. Nothing is saved. More than one can be in the document,
 * so every id and name is its own.
 */
export function RightsTool({
  plate = "",
  onSummary,
  ref,
}: {
  /** The car that the letter is about, when it is known. */
  plate?: string;
  onSummary?: (summary: RightsSummary) => void;
  ref?: Ref<RightsToolHandle>;
}) {
  const uid = useId();
  const idOf = (field: string) => `${uid}-${field}`;
  const [form, setForm] = useState<RightsForm>(EMPTY_FORM);
  const [problems, setProblems] = useState(new Map<string, string>());
  // An answer goes when a date changes, but words that a person typed do not.
  const [letter, setLetter] = useState<LetterWords>({
    ...NO_WORDS,
    form: { ...NO_WORDS.form, plate },
  });
  const [checked, setChecked] = useState<CheckedRights | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  /** From the API, when it sent one with the failure. */
  const [reference, setReference] = useState<string>();
  const limit = failure ? limitOf(failure) : null;
  const [checking, setChecking] = useState(false);
  /** The person opened the questions again. The answer stays until one of them changes. */
  const [isEditing, setIsEditing] = useState(false);
  const [isLetterOpen, setIsLetterOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const running = useRef<AbortController | null>(null);
  const focusNext = useFocusNext((id) => document.getElementById(`${uid}-${id}`)?.focus());
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const shown = useRef<CheckedRights | null>(null);
  /** What had the focus when the person pressed the button. */
  const atPress = useRef<Element | null>(null);

  function changeAnswers() {
    // The questions can be open already, and then nothing changes that would move the focus later.
    const field = document.getElementById(idOf(FIELD.seller));
    if (field) {
      field.focus();
      return;
    }
    focusNext(FIELD.seller);
    setIsEditing(true);
  }
  useImperativeHandle(ref, () => ({
    show(part) {
      if (part === "answers") {
        changeAnswers();
        return;
      }
      // The letter moves when it opens, so it must stand in its place before the window scrolls to it.
      flushSync(() => {
        setIsEditing(false);
        if (part === "letter") setIsLetterOpen(true);
      });
    },
  }));

  // A layout effect runs as the answer appears. With a later one, a quick press on "Write the letter"
  // could move the focus first, and the answer would then take it back.
  useLayoutEffect(() => {
    // Next.js runs this again when a person comes back to the page, so each result moves the focus once.
    if (!checked || shown.current === checked) return;
    shown.current = checked;
    // In the chat, the person can be typing somewhere else by now. Then the status line tells them.
    if (isBusyElsewhere(root.current, atPress.current)) return;
    resultHeading.current?.focus({ preventScroll: true });
    resultHeading.current?.closest("section")?.scrollIntoView?.({ block: "start" });
  }, [checked]);

  useEffect(() => {
    if (checked?.seller !== "Dealer") return;
    // An answer counts days, so one from yesterday goes when the person comes back to the page. They
    // come back from another app, or from another page here, when Next.js runs this effect again.
    const { today } = checked;
    const clearOldAnswer = () => {
      if (!document.hidden && todayInUk() !== today) setChecked(null);
    };
    clearOldAnswer();
    document.addEventListener("visibilitychange", clearOldAnswer);
    return () => document.removeEventListener("visibilitychange", clearOldAnswer);
  }, [checked]);

  const isStarted = Object.values(form).some(Boolean);
  useEffect(() => {
    onSummary?.({ isStarted, checking, failure, checked });
  }, [onSummary, isStarted, checking, failure, checked]);

  // Runs when the person starts again, and when Next.js hides the page because they left it.
  useEffect(
    () => () => {
      if (!running.current) return;
      running.current.abort();
      running.current = null;
      setChecking(false);
      setFailure(STOPPED);
    },
    [],
  );

  // A result belongs to the answers it was worked out from, so any change takes it away.
  function change(field: keyof RightsForm, value: string) {
    running.current?.abort();
    running.current = null;
    setChecking(false);
    setChecked(null);
    setFailure(null);
    setForm((current) => ({ ...current, [field]: value }));
    // The two dates are checked against each other, so a new one can put the other right.
    const fixed: string[] =
      field === "received" || field === "fault" ? [FIELD.received, FIELD.fault] : [FIELD[field]];
    setProblems((current) => new Map([...current].filter(([name]) => !fixed.includes(name))));
  }

  async function check() {
    atPress.current = document.activeElement;
    const today = todayInUk();
    const unfinished = [FIELD.received, FIELD.fault].filter((id) => {
      const field = document.getElementById(idOf(id));
      return field instanceof HTMLInputElement && field.validity.badInput;
    });
    const found = rightsProblems(form, today, unfinished);
    setProblems(found);
    const [firstProblem] = found.keys();
    if (firstProblem) {
      focusNext(firstProblem);
      return;
    }
    const { seller, received, fault, payment } = form;
    setFailure(null);
    setReference(undefined);
    setIsEditing(false);
    if (seller === "Private") {
      setChecked({ seller });
      return;
    }
    if (!seller || !payment) return;

    running.current?.abort();
    const run = new AbortController();
    running.current = run;
    setChecking(true);
    setChecked(null);
    try {
      const { data, error, response } = await api.POST("/v1/verifiers/cra-window", {
        body: {
          purchaseDate: received,
          faultReportedDate: fault,
          sellerType: seller,
          paymentMethod: payment,
        },
        signal: run.signal,
      });
      if (running.current !== run) return;
      if (data) setChecked({ seller, report: data, received, noticed: fault, payment, today });
      else {
        setFailure(reasonFrom(error, response.status));
        setReference(referenceOf(error));
      }
    } catch {
      if (running.current !== run) return;
      setFailure(FAILED);
    }
    running.current = null;
    setChecking(false);
  }

  const isPrivate = form.seller === "Private";
  const isFolded = checked !== null && !isEditing;
  const isLetterBeside = isFolded && checked.seller === "Dealer" && !isLetterOpen;

  return (
    <div ref={root} className="flex min-w-0 flex-col gap-6">
      {/* It stays when the form goes, or a screen reader would not hear it. */}
      <p role="status" className="sr-only">
        {checked ? "Your answer is ready." : ""}
      </p>
      {isFolded ? <AnswersGiven checked={checked} onChange={changeAnswers} /> : null}
      {/* One grid for both looks, so the answer and the letter keep what the person opened and wrote in them. */}
      <div
        className={`grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-2 ${isLetterBeside ? "lg:grid-rows-[auto_auto_1fr]" : "lg:grid-rows-[auto_1fr]"}`}
      >
        {isFolded ? null : (
          <div key="form" className="flex min-w-0 flex-col gap-6 lg:row-span-2">
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                if (!checking) void check();
              }}
              className="border-border-primary bg-bg-secondary flex flex-col gap-6 rounded-lg border p-4 sm:p-6"
            >
              <Choices
                id={idOf(FIELD.seller)}
                legend="Who sold you the car?"
                options={SELLERS}
                value={form.seller}
                problem={problems.get(FIELD.seller)}
                onChange={(seller) => change("seller", seller)}
              />
              {isPrivate ? null : (
                <>
                  <div className="grid gap-6 sm:grid-cols-2">
                    <DateField
                      id={idOf(FIELD.received)}
                      label="When did you get the car?"
                      hint="The day you collected it, or it was delivered."
                      value={form.received}
                      problem={problems.get(FIELD.received)}
                      onChange={(received) => change("received", received)}
                    />
                    <DateField
                      id={idOf(FIELD.fault)}
                      label="When did you first notice the fault?"
                      hint="Your best guess is fine."
                      value={form.fault}
                      problem={problems.get(FIELD.fault)}
                      onChange={(fault) => change("fault", fault)}
                    />
                  </div>
                  <Choices
                    id={idOf(FIELD.payment)}
                    legend="How did you pay?"
                    hint="If you paid in more than one way, choose finance (HP or PCP) first, then credit card."
                    options={PAYMENTS}
                    value={form.payment}
                    problem={problems.get(FIELD.payment)}
                    onChange={(payment) => change("payment", payment)}
                  />
                </>
              )}
              {limit ? <LimitLine limit={limit} /> : null}
              {failure && !limit ? (
                <p role="alert" className="text-status-danger text-base font-medium">
                  {failure}
                </p>
              ) : null}
              {failure && reference ? <ErrorReference value={reference} /> : null}
              <button type="submit" className={SUBMIT_CLASS}>
                <ScalesIcon className="h-5 w-5 shrink-0" />
                {checking ? "Checking..." : "Check your rights"}
              </button>
            </form>
            <p className="text-text-secondary text-sm">
              Free, with no account. We do not save your answers.
            </p>
          </div>
        )}
        {checked ? (
          <div
            key="result"
            className={`min-w-0 ${!isFolded ? "lg:col-start-2" : isPrivate ? "lg:col-span-2" : isLetterBeside ? "lg:row-span-3" : "lg:row-span-2"}`}
          >
            <RightsResult checked={checked} headingRef={resultHeading} />
          </div>
        ) : null}
        {isPrivate ? null : (
          <div key="limits" className="min-w-0 lg:col-start-2">
            <TimeLimits
              report={checked?.seller === "Dealer" ? checked.report : null}
              today={checked?.seller === "Dealer" ? checked.today : ""}
            />
          </div>
        )}
        {checked?.seller === "Dealer" ? (
          <div
            key="letter"
            className={`min-w-0 ${isLetterBeside ? "lg:col-start-2" : "lg:col-span-2"}`}
          >
            <RightsLetter
              checked={checked}
              tool={root}
              words={letter}
              onWords={setLetter}
              isOpen={isLetterOpen}
              onStart={() => setIsLetterOpen(true)}
            />
          </div>
        ) : null}
        <RightsNotes
          seller={form.seller === "Dealer" ? "dealer" : isPrivate ? "private" : "not-asked"}
          payment={form.seller === "Dealer" ? form.payment || undefined : undefined}
          isBesideAnswer={isLetterBeside}
        />
      </div>
    </div>
  );
}
