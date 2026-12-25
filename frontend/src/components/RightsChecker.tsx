"use client";

import Image from "next/image";
import { type ReactNode, useEffect, useRef, useState } from "react";

import rightsPicture from "@/assets/rights-hero.webp";
import {
  type CheckedRights,
  RightsNotes,
  RightsResult,
  TimeLimits,
} from "@/components/RightsResult";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { api } from "@/lib/api/browser";
import {
  EMPTY_FORM,
  FIELD,
  type PaymentMethod,
  type RightsForm,
  type SellerType,
  rightsProblems,
} from "@/lib/rights/rightsForm";
import { todayInUk } from "@/lib/vehicles/checks";

const FAILED = "We could not check your dates just now. They are still here. Try again.";
const REFUSED = "We could not use these dates. Check them, and check the date on your device.";

const SELLERS: { value: SellerType; label: string }[] = [
  { value: "Dealer", label: "A dealer" },
  { value: "Private", label: "A private seller" },
];

const PAYMENTS: { value: PaymentMethod; label: string }[] = [
  { value: "Cash", label: "Debit card, bank transfer, cash or a bank loan" },
  { value: "CreditCard", label: "Credit card" },
  { value: "HpFinance", label: "Hire purchase (HP)" },
  { value: "PcpFinance", label: "PCP finance" },
];

function Problem({ id, children }: { id: string; children: string | undefined }) {
  return children ? (
    <p id={`${id}-problem`} className="text-status-danger text-sm font-medium">
      {children}
    </p>
  ) : null;
}

const describedBy = (id: string, problem: string | undefined) =>
  problem ? `${id}-problem ${id}-hint` : `${id}-hint`;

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
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-text-primary text-lg font-bold">
        {label}
      </label>
      <p id={`${id}-hint`} className="text-text-secondary text-sm">
        {hint}
      </p>
      <Problem id={id}>{problem}</Problem>
      <input
        id={id}
        type="date"
        value={value}
        aria-invalid={problem ? true : undefined}
        aria-describedby={describedBy(id, problem)}
        onChange={(event) => onChange(event.target.value)}
        className={`bg-bg-primary text-text-primary mt-auto min-h-12 w-full max-w-72 rounded-md border px-3 text-base ${
          problem ? "border-status-danger" : "border-border-secondary"
        }`}
      />
    </div>
  );
}

function Choices<Value extends string>({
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
      <Problem id={id}>{problem}</Problem>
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

/** Two dates, the seller and the payment show which rights a buyer has. Nothing is saved. */
export function RightsChecker() {
  const [form, setForm] = useState<RightsForm>(EMPTY_FORM);
  const [problems, setProblems] = useState(new Map<string, string>());
  const [checked, setChecked] = useState<CheckedRights | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const running = useRef<AbortController | null>(null);
  const focusNext = useRef<string | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const shown = useRef<CheckedRights | null>(null);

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
    const today = todayInUk();
    const unfinished = [FIELD.received, FIELD.fault].filter((id) => {
      const field = document.getElementById(id);
      return field instanceof HTMLInputElement && field.validity.badInput;
    });
    const found = rightsProblems(form, today, unfinished);
    setProblems(found);
    const [firstProblem] = found.keys();
    if (firstProblem) {
      focusNext.current = firstProblem;
      return;
    }
    const { seller, received, fault, payment } = form;
    setFailure(null);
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
      const { data, response } = await api.POST("/v1/verifiers/cra-window", {
        body: {
          purchaseDate: received,
          faultReportedDate: fault,
          sellerType: seller,
          paymentMethod: payment,
        },
        signal: run.signal,
      });
      if (running.current !== run) return;
      if (data) setChecked({ seller, report: data, received, payment, today });
      else setFailure(response.status === 400 ? REFUSED : FAILED);
    } catch {
      if (running.current !== run) return;
      setFailure(FAILED);
    }
    setChecking(false);
  }

  const isPrivate = form.seller === "Private";

  return (
    <div className="bg-bg-primary text-text-primary flex min-h-dvh flex-col">
      <SiteHeader page="rights" />
      <main className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col gap-10 px-4 pt-6 pb-16 sm:px-8 sm:pt-10 lg:gap-14">
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
          <div className="flex min-w-0 flex-col gap-6">
            <div>
              <h1 className="text-text-primary text-3xl leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:text-5xl">
                Bought a car with a fault?
              </h1>
              <p className="text-text-secondary mt-3 max-w-[56ch] text-base leading-relaxed sm:text-lg">
                Answer four questions to see whether you can return the car, or ask for a free
                repair. The rules are from the Consumer Rights Act 2015.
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
              <Choices
                id={FIELD.seller}
                legend="Who sold you the car?"
                hint="A dealer is anyone who sells cars as a business, even from home or online."
                options={SELLERS}
                value={form.seller}
                problem={problems.get(FIELD.seller)}
                onChange={(seller) => change("seller", seller)}
              />
              {isPrivate ? null : (
                <>
                  <div className="grid gap-6 sm:grid-cols-2">
                    <DateField
                      id={FIELD.received}
                      label="When did you get the car?"
                      hint="The day you collected it, or it was delivered."
                      value={form.received}
                      problem={problems.get(FIELD.received)}
                      onChange={(received) => change("received", received)}
                    />
                    <DateField
                      id={FIELD.fault}
                      label="When did you first notice the fault?"
                      hint="Your best guess is fine."
                      value={form.fault}
                      problem={problems.get(FIELD.fault)}
                      onChange={(fault) => change("fault", fault)}
                    />
                  </div>
                  <Choices
                    id={FIELD.payment}
                    legend="How did you pay?"
                    hint="If you paid in more than one way, choose the credit card or the finance."
                    options={PAYMENTS}
                    value={form.payment}
                    problem={problems.get(FIELD.payment)}
                    onChange={(payment) => change("payment", payment)}
                  />
                </>
              )}
              {failure ? (
                <p role="alert" className="text-status-danger text-base font-medium">
                  {failure}
                </p>
              ) : null}
              <button
                type="submit"
                className="bg-cta-bg text-cta-ink hover:bg-cta-hover min-h-13 cursor-pointer rounded-md px-6 text-base font-bold"
              >
                {checking ? "Checking..." : "Check my rights"}
              </button>
            </form>
            <p className="text-text-secondary text-sm">
              Free, with no account. We do not save your answers.
            </p>
          </div>
          <Image
            src={rightsPicture}
            alt=""
            sizes="(min-width: 1024px) 520px, 220px"
            className="order-first h-auto w-44 lg:order-none lg:w-full lg:self-center"
            preload
          />
        </div>

        {checked ? <RightsResult checked={checked} headingRef={resultHeading} /> : null}
        {isPrivate ? null : (
          <TimeLimits
            report={checked?.seller === "Dealer" ? checked.report : null}
            today={checked?.seller === "Dealer" ? checked.today : ""}
          />
        )}
        <RightsNotes />
      </main>
      <SiteFooter />
    </div>
  );
}
