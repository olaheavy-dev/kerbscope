"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { type MotComparison, QuoteMotLines } from "@/components/QuoteMotLines";
import { QuoteMessage } from "@/components/QuoteMessage";
import { type CheckedQuote, QuoteResult, describeQuote } from "@/components/QuoteResult";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { api } from "@/lib/api/browser";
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

const FAILED = "We could not check the sums just now. Your figures are still here. Try again.";

const MOT_FAILED = "We could not read the last MOT just now. Try again in a few minutes.";

const VAT_MODES: { mode: VatMode; label: string }[] = [
  { mode: "Added", label: "VAT is added at the end" },
  { mode: "Included", label: "The prices include VAT" },
  { mode: "None", label: "There is no VAT" },
];

const FIELD_CLASS =
  "border-border-secondary bg-bg-primary text-text-primary min-h-12 w-full rounded-md border px-3 text-base";
const SECOND_BUTTON_CLASS =
  "border-border-secondary text-text-primary hover:bg-surface-hover min-h-11 cursor-pointer rounded-md border px-4 text-sm font-semibold";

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

function OfficialLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="text-text-link inline-flex min-h-11 items-center text-base underline underline-offset-4"
    >
      {children}
    </a>
  );
}

function VatHelp() {
  return (
    <section aria-labelledby="vat-help" className="flex flex-col gap-3">
      <h2 id="vat-help" className="text-text-primary text-xl font-bold">
        VAT on a garage quote
      </h2>
      <ul className="text-text-secondary flex list-disc flex-col gap-2 pl-5 text-base leading-relaxed">
        <li>The standard rate is 20%. We use it for every line that has VAT.</li>
        <li>An MOT fee can have no VAT.</li>
        <li>Only a garage that is registered for VAT can charge it.</li>
      </ul>
      <div className="flex flex-wrap gap-x-6">
        <OfficialLink href="https://www.gov.uk/check-uk-vat-number">
          Check a VAT number, on GOV.UK
        </OfficialLink>
        <OfficialLink href="https://www.gov.uk/charge-reclaim-record-vat">
          Who can charge VAT, on GOV.UK
        </OfficialLink>
        <OfficialLink href="https://www.gov.uk/guidance/vat-guide-notice-700">
          VAT rules, with MOT fees at 25.4, on GOV.UK
        </OfficialLink>
      </div>
    </section>
  );
}

/** A driver types in a garage's quote, and the API checks its sums. Nothing is saved. */
export function QuoteChecker() {
  const [form, setForm] = useState<QuoteForm>({
    lines: [newLine(1, "work")],
    vatMode: "Added",
    vat: "",
    total: "",
  });
  const [plate, setPlate] = useState("");
  const [mot, setMot] = useState<MotComparison | null>(null);
  // A result goes when the figures change, but words that a person wrote do not.
  const [ownWords, setOwnWords] = useState<string | null>(null);
  const [nextId, setNextId] = useState(2);
  const [problems, setProblems] = useState(new Map<string, string>());
  const [checked, setChecked] = useState<CheckedQuote | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const running = useRef<AbortController | null>(null);
  const focusNext = useRef<string | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const shown = useRef<CheckedQuote | null>(null);

  useEffect(() => {
    if (!focusNext.current) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  });

  useEffect(() => {
    // Next.js runs this again when a person comes back to the page, so each result moves the focus once.
    if (!checked || shown.current === checked) return;
    shown.current = checked;
    resultHeading.current?.focus({ preventScroll: true });
    resultHeading.current?.closest("section")?.scrollIntoView?.({ block: "nearest" });
  }, [checked]);

  // A result belongs to the figures it was worked out from, so any change takes it away.
  function change(next: Partial<QuoteForm>, field?: string) {
    running.current?.abort();
    running.current = null;
    setChecking(false);
    setChecked(null);
    setMot(null);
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
    focusNext.current = `description-${nextId}`;
    setNextId(nextId + 1);
  }

  function removeLine(id: number) {
    change({ lines: form.lines.filter((line) => line.id !== id) }, priceField(id));
    focusNext.current = "add-line";
  }

  const registration = plate.replace(/[^a-z0-9]/gi, "").toUpperCase();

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
      lines: workLines,
      history: mot?.status === "done" ? mot.audit.motHistory : [],
      sums: question ? { question, mayBeRounding } : null,
    });
  }

  async function compareLines(run: AbortController) {
    setMot({ status: "loading" });
    try {
      const audit = await fetchVehicleAudit(registration, run.signal);
      if (running.current === run) {
        setMot({ status: "done", audit, texts: workLines.map(({ text }) => text) });
      }
    } catch (error) {
      if (running.current !== run) return;
      const message = error instanceof VehicleAuditError ? error.message : MOT_FAILED;
      setMot({ status: "failed", message });
    }
  }

  async function check() {
    const found = quoteProblems(form);
    setProblems(found);
    const [firstProblem] = found.keys();
    if (firstProblem) {
      focusNext.current = firstProblem;
      return;
    }

    running.current?.abort();
    const run = new AbortController();
    running.current = run;
    setChecking(true);
    setFailure(null);
    setChecked(null);
    setMot(null);
    if (registration) void compareLines(run);
    const request = toRequest(form);
    try {
      const { data, error } = await api.POST("/v1/verifiers/quote-check", {
        body: request,
        signal: run.signal,
      });
      if (running.current !== run) return;
      if (data) setChecked({ request, report: data });
      else setFailure(reasonFrom(error));
    } catch {
      if (running.current !== run) return;
      setFailure(FAILED);
    }
    setChecking(false);
  }

  const { lines, vatMode, vat, total } = form;
  const isFull = lines.length >= MAX_LINES;

  return (
    <div className="bg-bg-primary text-text-primary flex min-h-dvh flex-col">
      <SiteHeader page="quote" />
      <main className="mx-auto grid w-full max-w-[1320px] flex-1 grid-cols-1 content-start gap-10 px-4 pt-6 pb-16 sm:px-8 sm:pt-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-16">
        <div className="flex min-w-0 flex-col gap-6">
          <div>
            <h1 className="text-text-primary text-3xl leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:text-5xl">
              Check a garage quote
            </h1>
            <p className="text-text-secondary mt-3 max-w-[56ch] text-base leading-relaxed sm:text-lg">
              Type in the lines from your quote. We check that the sums and the VAT add up. With the
              number plate, we also show which lines look like items on the last MOT. We cannot tell
              you if a price is fair, because we have no trusted source for repair prices.
            </p>
          </div>

          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (!checking) void check();
            }}
            className="border-border-secondary bg-bg-secondary flex flex-col gap-6 rounded-lg border p-4 sm:p-6"
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="quote-plate" className="text-text-primary text-lg font-bold">
                Number plate (optional)
              </label>
              <p id="quote-plate-hint" className="text-text-secondary text-sm">
                Add it to compare your quote with the last MOT.
              </p>
              <input
                id="quote-plate"
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={10}
                value={plate}
                aria-describedby="quote-plate-hint"
                onChange={(event) => {
                  change({});
                  setPlate(event.target.value);
                }}
                className="bg-plate-bg text-plate-ink border-border-secondary min-h-12 w-full max-w-56 rounded-md border px-4 font-mono text-xl font-bold tracking-wider uppercase"
              />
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
                      name="vat-mode"
                      checked={vatMode === mode}
                      onChange={() => change({ vatMode: mode }, VAT_FIELD)}
                      className="accent-accent-primary h-5 w-5"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-col">
              {lines.map(({ id, kind, description, amount, noVat }, index) => (
                <fieldset key={id} className="border-border-primary border-t py-5">
                  <legend className="sr-only">Line {index + 1}</legend>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_11rem] sm:items-end">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor={`description-${id}`}
                        className="text-text-primary text-sm font-semibold"
                      >
                        What is it for? (optional)
                      </label>
                      <input
                        id={`description-${id}`}
                        type="text"
                        autoComplete="off"
                        maxLength={MAX_DESCRIPTION}
                        value={description}
                        onChange={(event) => changeLine(id, { description: event.target.value })}
                        className={FIELD_CLASS}
                      />
                    </div>
                    <AmountField
                      id={priceField(id)}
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
                            className="accent-accent-primary h-5 w-5"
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
                </fieldset>
              ))}
              <div className="border-border-primary flex flex-wrap gap-3 border-t pt-5">
                <button
                  id="add-line"
                  type="button"
                  disabled={isFull}
                  onClick={() => addLine("work")}
                  className={`${SECOND_BUTTON_CLASS} disabled:cursor-default disabled:opacity-60`}
                >
                  Add a line
                </button>
                <button
                  type="button"
                  disabled={isFull}
                  onClick={() => addLine("discount")}
                  className={`${SECOND_BUTTON_CLASS} disabled:cursor-default disabled:opacity-60`}
                >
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
                  id={VAT_FIELD}
                  label="VAT on the quote, in pounds (optional)"
                  value={vat}
                  problem={problems.get(VAT_FIELD)}
                  onChange={(value) => change({ vat: value }, VAT_FIELD)}
                />
              )}
              <AmountField
                id={TOTAL_FIELD}
                label="Total on the quote, in pounds (optional)"
                value={total}
                problem={problems.get(TOTAL_FIELD)}
                onChange={(value) => change({ total: value }, TOTAL_FIELD)}
              />
            </div>

            {failure ? (
              <p
                role="alert"
                className="border-status-danger/50 bg-bg-primary text-status-danger rounded-md border px-4 py-3 text-sm"
              >
                {failure}
              </p>
            ) : null}
            <button
              type="submit"
              aria-disabled={checking}
              className="bg-cta-bg text-cta-ink hover:bg-cta-hover min-h-13 cursor-pointer rounded-md px-6 text-base font-bold transition-colors aria-disabled:cursor-wait aria-disabled:opacity-60"
            >
              {registration ? "Check the sums and the MOT" : "Check the sums"}
            </button>
            <p role="status" className="sr-only">
              {checking ? "Checking the sums..." : ""}
            </p>
          </form>
          <p className="text-text-secondary text-sm leading-relaxed">
            Free, with no account. We do not save your quote.
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-10 lg:sticky lg:top-8">
          {checked ? <QuoteResult quote={checked} headingRef={resultHeading} /> : null}
          {mot ? <QuoteMotLines comparison={mot} /> : null}
          {checked && mot?.status !== "loading" ? (
            <QuoteMessage
              things={toAsk(checked)}
              ownWords={ownWords}
              onOwnWords={setOwnWords}
              plate={mot?.status === "done" ? mot.audit.vehicle.registrationNumber : ""}
            />
          ) : null}
          <VatHelp />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
