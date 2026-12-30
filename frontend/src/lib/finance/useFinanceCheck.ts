import { useEffect, useId, useRef, useState } from "react";

import { api } from "@/lib/api/browser";
import { referenceOf } from "@/lib/api/reference";
import { useFocusNext } from "@/lib/useFocusNext";

import {
  apiProblems,
  EMPTY_FORM,
  type Field,
  type FinanceForm,
  type FinanceReport,
  isEmptyForm,
  isSameForm,
  missingFields,
  type NeededField,
  type Problems,
  toRequest,
  typedProblems,
} from "./financeForm";

/** An answer, and the typed figures that it belongs to. */
export interface CheckedFinance {
  typed: FinanceForm;
  report: FinanceReport;
}

interface Failed {
  kind: "failed";
  /** What the API said, such as a limit. */
  reason: string | null;
  /** Finds the fault in our logs. */
  reference?: string;
  /** The person was busy with something else, so the focus did not go to the message. */
  isAside?: boolean;
}

export type FinanceView =
  | { kind: "empty" }
  | { kind: "missing"; missing: readonly NeededField[] }
  | { kind: "wrong"; problems: Problems }
  | { kind: "waiting" }
  | Failed
  | { kind: "answer"; checked: CheckedFinance; isChanged: boolean };

type Outcome =
  | { kind: "none" }
  /** The person pressed the button, and something was wrong or missing. */
  | { kind: "refused" }
  | { kind: "waiting" }
  | Failed
  | { kind: "answer"; checked: CheckedFinance };

interface Run {
  stop: AbortController;
  form: FinanceForm;
  /** The person typed something else since the press. */
  isOld: boolean;
}

const NO_PROBLEMS: Problems = new Map();
/** The API compares these with each other, so a change in one can put another right. */
const COUNTS: readonly Field[] = ["term", "monthsPaid", "missedCount"];

function reasonOf(error: unknown): string | null {
  const reason = (error as { error?: unknown } | null | undefined)?.error;
  return typeof reason === "string" ? reason : null;
}

const aside = (outcome: Outcome): Outcome =>
  outcome.kind === "failed" ? { ...outcome, isAside: true } : outcome;

/**
 * The state of one finance check, for its card and its window. The API works out every figure. The typed ones stay in
 * this state: they never go into the address, storage or a log.
 */
export function useFinanceCheck() {
  const uid = useId();
  const [form, setForm] = useState<FinanceForm>(EMPTY_FORM);
  const [problems, setProblems] = useState<Problems>(NO_PROBLEMS);
  const [outcome, setOutcome] = useState<Outcome>({ kind: "none" });
  const running = useRef<Run | null>(null);
  /** What had the focus when the person pressed the button. */
  const atPress = useRef<Element | null>(null);
  const idOf = (part: Field | "answer") => `${uid}-${part}`;

  const focusNext = useFocusNext((part) => {
    const target = document.getElementById(`${uid}-${part}`);
    if (part === "answer") {
      // An answer that arrives late must not take a person away from what they do now.
      const active = document.activeElement;
      const isElsewhere =
        active !== null &&
        active !== document.body &&
        active !== atPress.current &&
        !target?.contains(active);
      if (isElsewhere) {
        setOutcome(aside);
        return;
      }
    }
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: part === "answer" ? "start" : "center" });
  });

  // Runs when the card goes, and when Next.js hides the page because the person left it.
  useEffect(
    () => () => {
      if (!running.current) return;
      running.current.stop.abort();
      running.current = null;
      setOutcome({ kind: "failed", reason: null });
    },
    [],
  );

  function change(field: Field, text: string) {
    if (running.current) running.current.isOld = true;
    setForm((current) => ({ ...current, [field]: text }));
    const isRight = (each: Field) =>
      each === field || (COUNTS.includes(field) && COUNTS.includes(each));
    setProblems((current) => new Map([...current].filter(([each]) => !isRight(each))));
  }

  function stop() {
    running.current?.stop.abort();
    running.current = null;
  }

  function clear() {
    stop();
    setForm(EMPTY_FORM);
    setProblems(NO_PROBLEMS);
    setOutcome({ kind: "none" });
  }

  async function check() {
    // A second press for the same figures changes nothing.
    if (running.current && isSameForm(running.current.form, form)) return;
    atPress.current = document.activeElement;
    stop();
    const found = typedProblems(form);
    setProblems(found);
    const [firstProblem] = found.keys();
    if (firstProblem || missingFields(form).length > 0) {
      setOutcome({ kind: "refused" });
      focusNext(firstProblem ?? "answer");
      return;
    }

    const run = { stop: new AbortController(), form, isOld: false };
    running.current = run;
    setOutcome({ kind: "waiting" });
    let next: Outcome = { kind: "failed", reason: null };
    let refused = NO_PROBLEMS;
    try {
      const { data, error } = await api.POST("/v1/finance/check", {
        body: toRequest(form),
        signal: run.stop.signal,
      });
      refused = apiProblems(error);
      if (data) next = { kind: "answer", checked: { typed: form, report: data } };
      else if (refused.size > 0) next = { kind: "refused" };
      else next = { kind: "failed", reason: reasonOf(error), reference: referenceOf(error) };
    } catch {
      // The words for a check that did not work are already in `next`.
    }
    if (running.current !== run) return;
    running.current = null;
    // What was wrong with the earlier figures may be right by now, and the person is still typing.
    if (run.isOld && refused.size > 0) {
      setOutcome({ kind: "none" });
      return;
    }
    setOutcome(run.isOld ? aside(next) : next);
    if (refused.size > 0) setProblems(refused);
    if (run.isOld) return;
    const [firstRefused] = refused.keys();
    focusNext(firstRefused ?? "answer");
  }

  const missing = missingFields(form);
  const isStarted = !isEmptyForm(form);
  function view(): FinanceView {
    if (outcome.kind === "waiting" || outcome.kind === "failed") return outcome;
    if (outcome.kind === "answer") {
      const { checked } = outcome;
      return { kind: "answer", checked, isChanged: !isSameForm(checked.typed, form) };
    }
    if (problems.size > 0) return { kind: "wrong", problems };
    if (outcome.kind === "refused" && isStarted && missing.length > 0)
      return { kind: "missing", missing };
    return { kind: "empty" };
  }

  return { form, problems, view: view(), missing, isStarted, idOf, change, clear, check };
}

export type FinanceCheck = ReturnType<typeof useFinanceCheck>;
