"use client";

import { type FormEvent, useEffect, useEffectEvent, useId, useRef, useState } from "react";

import { CHIP_CLASS, SUBMIT_CLASS } from "@/components/chat/ChatCards";
import { Waiting } from "@/components/chat/Waiting";
import { ErrorReference } from "@/components/ErrorReference";
import { PlateInput } from "@/components/PlateInput";
import { isBusyElsewhere } from "@/lib/focus";
import type { CarPair } from "@/lib/compare/pair";
import {
  fetchVehicleAudit,
  isDailyLimit,
  VehicleAuditError,
  type VehicleAuditResponse,
} from "@/lib/vehicles/auditClient";
import { carName } from "@/lib/vehicles/carName";
import { plainPlate } from "@/lib/vehicles/plate";

const EMPTY = "Enter a number plate.";
const SAME = "Both plates are the same car. Enter another plate.";
const FAILED = "We could not check this car just now. Try again in a few minutes.";

const plateOf = (audit: VehicleAuditResponse) => plainPlate(audit.vehicle.registrationNumber);

/** Asks for one car to put beside `first`, or for both cars. A car that was found stays when the other one fails. */
export function CompareForm({
  first,
  current,
  typed,
  known = [],
  samplePlates,
  busy = false,
  startsFocused = false,
  onChecking,
  onCompared,
}: {
  first?: VehicleAuditResponse;
  /** The two cars on the page now, to change one of them. */
  current?: CarPair | null;
  /** Plates that the person typed. With two, the comparison starts without a press on the button. */
  typed?: readonly string[];
  /** Cars whose records are here already. */
  known?: readonly VehicleAuditResponse[];
  samplePlates: readonly string[];
  busy?: boolean;
  startsFocused?: boolean;
  /** Tells the page while the records are on their way. Must stay the same function. */
  onChecking?: (isChecking: boolean) => void;
  /** The second value is false when the person has moved on to something else. */
  onCompared: (pair: CarPair, takesFocus: boolean) => void;
}) {
  const id = useId();
  const labels = first
    ? ["The other car's number plate"]
    : ["First car's number plate", "Second car's number plate"];
  const [plates, setPlates] = useState<string[]>(() =>
    first
      ? [""]
      : [0, 1].map((index) => typed?.[index] ?? current?.[index]?.vehicle.registrationNumber ?? ""),
  );
  const [problems, setProblems] = useState<(string | null)[]>([]);
  /** The API's reference for each problem, when it sent one. */
  const [references, setReferences] = useState<(string | undefined)[]>([]);
  const [found, setFound] = useState<readonly VehicleAuditResponse[]>(
    first ? [first] : (current ?? known),
  );
  const [checking, setChecking] = useState<string[]>([]);
  const isChecking = checking.length > 0;
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const focusedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  // Next.js hides a page when the person leaves it and keeps its state, so this also runs then.
  useEffect(
    () => () => {
      abortRef.current?.abort();
      setChecking([]);
    },
    [],
  );
  useEffect(() => {
    onChecking?.(isChecking);
    return () => onChecking?.(false);
  }, [isChecking, onChecking]);
  useEffect(() => {
    // Once only: this runs again each time the person comes back to the page.
    if (!startsFocused || focusedRef.current) return;
    focusedRef.current = true;
    // The first empty box, or the first box when both have a plate.
    (inputRefs.current.find((input) => input && !input.value) ?? inputRefs.current[0])?.focus();
  }, [startsFocused]);

  const compareTyped = useEffectEvent(() => {
    if (typed?.length === 2) void compare(typed);
  });
  const startedRef = useRef(false);
  useEffect(() => {
    // Once only, also when React runs this twice in development or the person comes back to the page.
    let isShown = true;
    void Promise.resolve().then(() => {
      if (!isShown || startedRef.current) return;
      startedRef.current = true;
      compareTyped();
    });
    return () => {
      isShown = false;
    };
  }, []);

  const foundFor = (text: string) => found.find((audit) => plateOf(audit) === plainPlate(text));

  function setPlate(index: number, value: string) {
    // A check that runs is about the old words, so its answer must not come under the new ones.
    abortRef.current?.abort();
    setChecking([]);
    setPlates((before) => before.map((plate, at) => (at === index ? value : plate)));
    setProblems([]);
  }

  function showProblems(next: (string | null)[], nextReferences: (string | undefined)[] = []) {
    setProblems(next);
    setReferences(nextReferences);
    // The person can be typing somewhere else by now, and the alert says what is wrong.
    const active = document.activeElement;
    const isTyping = active?.matches("input, textarea") && !formRef.current?.contains(active);
    if (isTyping) return;
    inputRefs.current[next.findIndex(Boolean)]?.focus();
  }

  async function compare(typed: readonly string[]) {
    if (busy || isChecking) return;
    const atPress = document.activeElement;
    const wanted = typed.map(plainPlate);
    const all = first ? [plateOf(first), ...wanted] : wanted;
    if (wanted.some((plate) => !plate)) {
      showProblems(wanted.map((plate) => (plate ? null : EMPTY)));
      return;
    }
    if (all[0] === all[1]) {
      showProblems(wanted.map((_, index) => (index === wanted.length - 1 ? SAME : null)));
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setProblems([]);
    setChecking(wanted.filter((plate) => !foundFor(plate)));
    const results = await Promise.all(
      all.map(async (plate) => {
        try {
          return { audit: foundFor(plate) ?? (await fetchVehicleAudit(plate, controller.signal)) };
        } catch (error) {
          return error instanceof VehicleAuditError
            ? { problem: error.message, reference: error.reference }
            : { problem: FAILED };
        }
      }),
    );
    if (controller.signal.aborted) return;
    setChecking([]);
    const audits = results.flatMap(({ audit }) => (audit ? [audit] : []));
    setFound(audits);
    if (audits.length < 2) {
      const typedNow = results.slice(-wanted.length);
      showProblems(
        typedNow.map(({ problem }) => problem ?? null),
        typedNow.map(({ reference }) => reference),
      );
      return;
    }
    onCompared([audits[0]!, audits[1]!], !isBusyElsewhere(formRef.current, atPress));
  }

  function trySample(sample: string) {
    const empty = plates.findIndex((plate) => !plainPlate(plate));
    const index = empty === -1 ? plates.length - 1 : empty;
    setPlate(index, sample);
    if (plates.length === 1) {
      void compare([sample]);
      return;
    }
    // The pressed button goes away, so the focus moves to the next box to fill.
    const next = plates.findIndex((plate, at) => at !== index && !plainPlate(plate));
    inputRefs.current[next === -1 ? index : next]?.focus();
  }

  // It is about the person and not about one car, so it stands once for both.
  const limit = problems.find((problem) => problem && isDailyLimit(problem));
  const used = [...plates.map(plainPlate), first ? plateOf(first) : ""];
  const samples = samplePlates.filter((sample) => !used.includes(plainPlate(sample)));

  return (
    <form
      ref={formRef}
      noValidate
      aria-label="Compare two cars"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void compare(plates);
      }}
      className="flex flex-col gap-4"
    >
      <div className={`grid gap-4 ${first ? "max-w-xl" : "sm:grid-cols-2"}`}>
        {labels.map((label, index) => {
          const problem = problems[index];
          const isLimit = problem === limit;
          const reference = problem ? references[index] : undefined;
          const audit = foundFor(plates[index]!);
          return (
            <div key={label} className="flex min-w-0 flex-col gap-2">
              <label htmlFor={`${id}-${index}`} className="text-text-primary text-base font-bold">
                {label}
              </label>
              <div className="flex flex-wrap gap-3">
                <PlateInput
                  id={`${id}-${index}`}
                  value={plates[index]!}
                  onChange={(value) => setPlate(index, value)}
                  isWrong={Boolean(problem) && !isLimit}
                  problemId={
                    problem ? (isLimit ? `${id}-limit` : `${id}-${index}-problem`) : undefined
                  }
                  inputRef={(input) => {
                    inputRefs.current[index] = input;
                  }}
                />
                {first ? <CompareButton isBusy={busy || isChecking} /> : null}
              </div>
              {problem && !isLimit ? (
                <p
                  id={`${id}-${index}-problem`}
                  role="alert"
                  className="text-status-danger text-base"
                >
                  {problem}
                </p>
              ) : audit && !first ? (
                <p className="text-text-secondary text-base">{carName(audit.vehicle)}</p>
              ) : null}
              {reference ? (
                <ErrorReference value={reference} subject={plainPlate(plates[index]!)} />
              ) : null}
            </div>
          );
        })}
      </div>
      {limit ? (
        <p
          id={`${id}-limit`}
          role="alert"
          className="border-border-primary bg-bg-tertiary text-text-primary rounded-md border px-4 py-3 text-base"
        >
          {limit}
        </p>
      ) : null}
      {first ? null : <CompareButton isBusy={busy || isChecking} />}
      {isChecking ? (
        <Waiting
          testId="compare-waiting"
          title={checking.length > 1 ? "Checking both cars" : "Checking the other car"}
          text="MOT history, mileage, tax and recalls."
        />
      ) : null}
      {/* The car above says it to people who can see. */}
      <p role="status" className="sr-only">
        {isChecking ? `Checking the records for ${checking.join(" and ")}...` : ""}
      </p>
      {samples.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-text-secondary text-sm">Made-up cars you can try:</p>
          <div className="flex flex-wrap gap-2">
            {samples.map((sample) => (
              <button
                key={sample}
                type="button"
                disabled={busy || isChecking}
                aria-label={`${first ? "Compare with" : "Use"} ${sample}`}
                onClick={() => trySample(sample)}
                className={`${CHIP_CLASS} font-mono`}
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </form>
  );
}

const CompareButton = ({ isBusy }: { isBusy: boolean }) => (
  // Not "disabled" while it works: that would take the keyboard focus away.
  <button
    type="submit"
    aria-disabled={isBusy}
    className={`${SUBMIT_CLASS} self-center max-sm:w-full sm:min-h-15 sm:self-start`}
  >
    Compare
  </button>
);
