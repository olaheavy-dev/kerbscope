"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ActiveSplitWorkspace } from "@/components/ActiveSplitWorkspace";
import { SampleResult } from "@/components/SampleResult";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  VehicleAuditError,
  fetchSamplePlates,
  fetchVehicleAudit,
  type VehicleAuditResponse,
} from "@/lib/vehicles/auditClient";

const EXAMPLE_QUESTIONS = [
  "What did the last MOT find?",
  "Has the mileage ever gone down?",
  "Can I take a faulty car back?",
];

const PLATE_NEEDED = "Enter a number plate, so we know which car to check.";

function normaliseUkReg(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

export function HomePage() {
  const [registration, setRegistration] = useState("");
  const [prompt, setPrompt] = useState("");
  const [recentChecks, setRecentChecks] = useState<string[]>([]);
  const [checking, setChecking] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeAudit, setActiveAudit] = useState<VehicleAuditResponse | null>(null);
  const [activePrompt, setActivePrompt] = useState("");
  // Null until we know whether this copy uses real records or made-up cars.
  const [samplePlates, setSamplePlates] = useState<string[] | null>(null);
  const samplePlate = samplePlates?.[0];
  const plateRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchSamplePlates(controller.signal).then((plates) => {
      if (plates && !controller.signal.aborted) setSamplePlates(plates);
    });
    return () => controller.abort();
  }, []);

  const checkCar = useCallback(async (rawReg: string, question: string) => {
    const plate = normaliseUkReg(rawReg);
    if (!plate) {
      setErrorMessage(PLATE_NEEDED);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setChecking(plate);
    setErrorMessage(null);

    try {
      const result = await fetchVehicleAudit(plate, controller.signal);
      if (controller.signal.aborted) return;
      setRecentChecks((prev) => [plate, ...prev.filter((item) => item !== plate)].slice(0, 6));
      setActivePrompt(question);
      setActiveAudit(result);
    } catch (error) {
      if (controller.signal.aborted) return;
      setErrorMessage(
        error instanceof VehicleAuditError
          ? error.message
          : "We could not check this car just now. Try again in a few minutes.",
      );
    } finally {
      // Also after leaving the page, which cancels the check: Next.js can show this same page again.
      if (abortRef.current === controller) setChecking(null);
    }
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!normaliseUkReg(registration)) plateRef.current?.focus();
    void checkCar(registration, prompt.trim());
  }

  function chooseQuestion(question: string) {
    setPrompt(question);
    if (!normaliseUkReg(registration)) plateRef.current?.focus();
  }

  function backHome() {
    abortRef.current?.abort();
    setChecking(null);
    setActiveAudit(null);
    setErrorMessage(null);
  }

  function newCheck() {
    backHome();
    setRegistration("");
    setPrompt("");
  }

  if (activeAudit) {
    return (
      <ActiveSplitWorkspace
        key={activeAudit.vehicle.registrationNumber}
        audit={activeAudit}
        initialPrompt={activePrompt}
        isLoading={checking !== null}
        errorMessage={errorMessage}
        onBackHome={backHome}
        onNewCheck={newCheck}
        onLookupRegistration={(nextReg, nextPrompt) => void checkCar(nextReg, nextPrompt)}
      />
    );
  }

  const plateMissing = errorMessage === PLATE_NEEDED;

  return (
    <div className="bg-bg-primary text-text-primary min-h-dvh">
      <header className="mx-auto flex max-w-[1320px] items-center justify-between px-4 py-3 sm:px-8">
        <span className="text-text-primary inline-flex items-center gap-2.5 text-lg font-bold tracking-tight">
          <span
            aria-hidden="true"
            className="border-plate-blue bg-plate-bg inline-block h-3.5 w-6 rounded-[3px] border-l-[5px]"
          />
          Kerbscope
        </span>
        <ThemeToggle />
      </header>

      <main className="mx-auto grid max-w-[1320px] grid-cols-1 gap-10 px-4 pt-4 pb-16 sm:px-8 sm:pt-8 lg:grid-cols-2 lg:items-start lg:gap-16">
        <div className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-8">
          <div>
            <h1 className="text-text-primary text-3xl leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:text-5xl xl:text-6xl">
              What car are we checking today?
            </h1>
            <p className="text-text-secondary mt-3 max-w-[52ch] text-base leading-relaxed sm:mt-4 sm:text-lg">
              Buying a used car? We read its MOT history and mileage, show each fault on the car,
              and tell you what to ask the seller.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="border-border-secondary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-4 sm:p-5"
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="plate" className="text-text-primary text-sm font-semibold">
                Number plate
              </label>
              <div className="focus-within:outline-focus-ring bg-plate-bg flex min-h-16 items-stretch overflow-hidden rounded-md outline-2 outline-offset-2 outline-transparent">
                <span
                  aria-hidden="true"
                  className="bg-plate-blue flex items-center px-3 text-sm font-bold text-white"
                >
                  UK
                </span>
                <input
                  ref={plateRef}
                  id="plate"
                  type="text"
                  value={registration}
                  onChange={(e) => {
                    setRegistration(e.target.value);
                    setErrorMessage(null);
                  }}
                  aria-invalid={plateMissing}
                  aria-describedby={errorMessage ? "check-problem" : undefined}
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={10}
                  placeholder="Enter reg"
                  className="text-plate-ink placeholder:text-plate-placeholder min-w-0 flex-1 bg-transparent px-4 font-mono text-3xl font-bold tracking-wider uppercase placeholder:font-medium placeholder:tracking-normal placeholder:normal-case focus:outline-none"
                />
              </div>
            </div>

            {samplePlate ? (
              <p className="text-text-secondary flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                This demo has made-up cars only.
                <button
                  type="button"
                  disabled={checking !== null}
                  onClick={() => {
                    setRegistration(samplePlate);
                    void checkCar(samplePlate, prompt.trim());
                  }}
                  className="border-border-primary bg-bg-tertiary text-text-primary hover:bg-surface-hover min-h-11 cursor-pointer rounded-full border px-4 text-sm font-semibold disabled:cursor-default disabled:opacity-60"
                >
                  Try {samplePlate}
                </button>
              </p>
            ) : null}

            <p role="status" className={checking ? "text-text-secondary text-sm" : "sr-only"}>
              {checking ? `Checking the records for ${checking}...` : ""}
            </p>

            {errorMessage ? (
              <div
                id="check-problem"
                role="alert"
                className="border-status-danger/50 bg-bg-primary text-status-danger flex flex-wrap items-center justify-between gap-2 rounded-md border px-4 py-3 text-sm"
              >
                <span>{errorMessage}</span>
                {plateMissing ? null : (
                  <button
                    type="button"
                    onClick={() => void checkCar(registration, prompt.trim())}
                    className="border-status-danger/40 text-text-primary hover:bg-surface-hover min-h-11 cursor-pointer rounded-full border px-4 text-sm font-semibold"
                  >
                    Try again
                  </button>
                )}
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="question" className="text-text-primary text-sm font-semibold">
                Your question (optional)
              </label>
              <input
                id="question"
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="border-border-secondary bg-bg-primary text-text-primary min-h-12 w-full rounded-md border px-3 text-base"
              />
              <div className="mt-1 flex flex-wrap gap-2">
                {EXAMPLE_QUESTIONS.map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => chooseQuestion(question)}
                    className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary hover:bg-surface-hover min-h-11 cursor-pointer rounded-full border px-3.5 text-left text-sm font-medium"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={checking !== null}
              className="bg-cta-bg text-cta-ink hover:bg-cta-hover min-h-13 cursor-pointer rounded-md px-6 text-base font-bold transition-colors disabled:cursor-wait disabled:opacity-60"
            >
              Check this car
            </button>
          </form>

          {recentChecks.length > 0 ? (
            <div>
              <h2 className="text-text-primary text-sm font-semibold">Cars you checked</h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {recentChecks.map((plate) => (
                  <li key={plate}>
                    <button
                      type="button"
                      onClick={() => {
                        setRegistration(plate);
                        void checkCar(plate, "");
                      }}
                      className="bg-plate-bg text-plate-ink min-h-11 cursor-pointer rounded-md px-3 font-mono text-sm font-bold tracking-wider"
                    >
                      {plate}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <p className="text-text-secondary max-w-[60ch] text-sm leading-relaxed">
            Free, with no account.{" "}
            {samplePlates === null
              ? "Each result says where its records come from."
              : samplePlate
                ? "The cars and their records are made up."
                : "The records come from DVLA and DVSA."}{" "}
            We do not check for money owed on the car, theft or write-offs.
          </p>
        </div>

        <SampleResult />
      </main>
    </div>
  );
}
