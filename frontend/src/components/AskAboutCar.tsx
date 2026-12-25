"use client";

import { useRef, useState, type FormEvent } from "react";
import { AnswerDetails, TopicChoices } from "@/components/AnswerDetails";
import { CheckIcon, ChevronDownIcon, CopyIcon, ShieldAlertIcon } from "@/components/Icons";
import { needsCompleteRightsDetails } from "@/lib/assistant/consumerRightsIntent";
import { answerTitle, isTopicNeeded, type HelpTopic } from "@/lib/assistant/topics";
import {
  VehicleAuditError,
  runAssistantStream,
  type AgentCraCheckInput,
  type AgentRunResult,
} from "@/lib/vehicles/auditClient";

const QUICK_PROMPTS = [
  {
    label: "Check the MOT and mileage",
    prompt: "Check MOT, mileage progression, and ULEZ compliance for this vehicle",
    options: { topic: "History" },
  },
  {
    label: "Explain fault code P2002",
    prompt: "Explain OBD code P2002 and any DVSA MOT implications",
    options: { topic: "History" },
  },
  {
    label: "Draft complaint letter",
    prompt: "Draft a Consumer Rights Act 2015 complaint or rejection letter for this vehicle",
    options: { dealerLetter: true, needsRightsDetails: true, sendRightsDetails: true },
  },
] as const satisfies readonly { label: string; prompt: string; options: AskOptions }[];

interface AskOptions {
  topic?: HelpTopic;
  dealerLetter?: boolean;
  /** Half-filled purchase details must be finished first. */
  needsRightsDetails?: boolean;
  sendRightsDetails?: boolean;
  /** Asking again after an answer that needs the purchase details, so they cannot be empty. */
  mustHaveDetails?: boolean;
  /** A typed question goes back in the box if the answer fails. */
  isTyped?: boolean;
}

const CASH_PRICE_PROBLEM = "Enter the car's full price in pounds, such as 8500, or leave it blank.";

/** Pounds typed as "8500", "£8,500" or "8500.50". Null when it is not a price above zero. */
function parsePounds(text: string): number | null {
  const plain = text.replace(/^£\s*/, "").replace(/,(?=\d{3}(\D|$))/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(plain)) return null;
  const pounds = Number(plain);
  return pounds > 0 ? pounds : null;
}

interface AskAboutCarProps {
  registrationNumber: string;
}

export function AskAboutCar({ registrationNumber }: AskAboutCarProps) {
  const [prompt, setPrompt] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [faultReportedDate, setFaultReportedDate] = useState("");
  const [sellerType, setSellerType] = useState<AgentCraCheckInput["sellerType"] | "">("");
  const [paymentMethod, setPaymentMethod] = useState<AgentCraCheckInput["paymentMethod"] | "">("");
  const [cashPrice, setCashPrice] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [streamedText, setStreamedText] = useState("");
  const [run, setRun] = useState<{
    question: string;
    options: AskOptions;
    result: AgentRunResult;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const detailsRef = useRef<HTMLDetailsElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  const rightsDetailsStarted = Boolean(
    purchaseDate || faultReportedDate || sellerType || paymentMethod,
  );
  // The rights check gives no Section 75 result for a private sale, so the price is only for a dealer.
  const asksForPrice = paymentMethod === "CreditCard" && sellerType !== "Private";
  const typedCashPrice = asksForPrice ? cashPrice.trim() : "";
  const cashPriceGbp = typedCashPrice ? parsePounds(typedCashPrice) : undefined;

  /** Rights details are sent only when complete, so a missing choice is never guessed. */
  function rightsDetailsProblem(mustHaveDetails = false): string | null {
    if (!rightsDetailsStarted && !mustHaveDetails) return null;
    const missing = [
      sellerType ? null : "the seller type",
      purchaseDate ? null : "the purchase date",
      faultReportedDate ? null : "the fault reported date",
      paymentMethod ? null : "how you paid",
    ].filter((detail) => detail !== null);
    if (missing.length > 0) {
      return `To check your rights, Kerbscope still needs ${new Intl.ListFormat("en-GB").format(missing)}.`;
    }
    return cashPriceGbp === null ? CASH_PRICE_PROBLEM : null;
  }

  async function ask(message: string, options: AskOptions) {
    const { topic, dealerLetter, sendRightsDetails, isTyped } = options;
    const trimmed = message.trim();
    if (!trimmed) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsRunning(true);
    setStreamedText("");
    setErrorMessage(null);

    const craInput: AgentCraCheckInput | undefined =
      sendRightsDetails &&
      purchaseDate &&
      faultReportedDate &&
      sellerType &&
      paymentMethod &&
      cashPriceGbp !== null
        ? {
            purchaseDate,
            faultReportedDate,
            sellerType,
            paymentMethod,
            ...(cashPriceGbp ? { cashPriceGbp } : {}),
          }
        : undefined;

    try {
      const result = await runAssistantStream(
        {
          message: trimmed,
          registrationNumber,
          ...(craInput ? { craInput } : {}),
          ...(dealerLetter ? { dealerLetter } : {}),
          ...(topic ? { topic } : {}),
        },
        {
          onTextDelta: (delta) => setStreamedText((prev) => prev + delta),
        },
        controller.signal,
      );
      setRun({ question: trimmed, options, result });
      // The answer names these fields, so they must not stay closed.
      if (result.verificationReasonCode === "missing-cra-input" && detailsRef.current) {
        detailsRef.current.open = true;
      }
      setStreamedText("");
    } catch (error: unknown) {
      if (controller.signal.aborted) {
        return;
      }
      if (error instanceof VehicleAuditError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("We could not answer just now. Try again in a few minutes.");
      }
      if (isTyped) setPrompt((typedSince) => typedSince || trimmed);
    } finally {
      if (!controller.signal.aborted) {
        setIsRunning(false);
      }
    }
  }

  /** Returns false, and says why, when the rights details are half filled in. */
  function startPrompt(message: string, options: AskOptions): boolean {
    const problem =
      options.needsRightsDetails || options.mustHaveDetails
        ? rightsDetailsProblem(options.mustHaveDetails)
        : null;
    if (problem) {
      setErrorMessage(problem);
      // The message names fields in this section, so it must not stay closed.
      if (detailsRef.current) detailsRef.current.open = true;
      return false;
    }
    void ask(message, options);
    return true;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt.trim() || isRunning) return;
    const needsRightsDetails = needsCompleteRightsDetails(prompt);
    if (startPrompt(prompt, { needsRightsDetails, sendRightsDetails: true, isTyped: true })) {
      setPrompt("");
    }
  }

  function chooseTopic(question: string, topic: HelpTopic) {
    const needsRightsDetails = topic === "Rights" || topic === "Letter";
    if (startPrompt(question, { topic, needsRightsDetails, sendRightsDetails: true })) {
      // The button is about to go, so keyboard users stay in this section.
      sectionRef.current?.focus({ preventScroll: true });
    }
  }

  function askAgain(question: string, options: AskOptions) {
    const again = { ...options, isTyped: false, sendRightsDetails: true, mustHaveDetails: true };
    if (startPrompt(question, again)) sectionRef.current?.focus({ preventScroll: true });
  }

  const announcement = isRunning
    ? "Checking the records."
    : !run || errorMessage
      ? ""
      : isTopicNeeded(run.result)
        ? "Choose what you need help with."
        : `Answer: ${run.result.summary}`;

  async function handleCopyDraft() {
    if (!run?.result.draftLetter || typeof navigator === "undefined" || !navigator.clipboard)
      return;
    await navigator.clipboard.writeText(run.result.draftLetter);
    setCopiedDraft(true);
    window.setTimeout(() => setCopiedDraft(false), 2000);
  }

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby="ask-title"
      className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5"
    >
      <div>
        <h2 id="ask-title" className="text-text-primary text-xl font-bold">
          Ask about this car
        </h2>
        <p className="text-text-secondary mt-1 text-sm">
          Ask about its MOT, mileage, tax, a fault code or your rights as a buyer.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((item) => (
          <button
            key={item.label}
            type="button"
            disabled={isRunning}
            onClick={() => startPrompt(item.prompt, item.options)}
            className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary hover:bg-surface-hover min-h-11 cursor-pointer rounded-full border px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
          >
            {item.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
        <label htmlFor="ask-question" className="sr-only">
          Your question about {registrationNumber}
        </label>
        <input
          id="ask-question"
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="For example: is the corrosion serious?"
          className="border-border-primary bg-bg-primary text-text-primary min-h-11 min-w-0 flex-1 rounded-md border px-3 text-base sm:text-sm"
        />
        <button
          type="submit"
          disabled={isRunning || !prompt.trim()}
          className="bg-cta-bg text-cta-ink hover:bg-cta-hover min-h-11 cursor-pointer rounded-md px-5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isRunning ? "Asking..." : "Ask"}
        </button>
      </form>

      <details
        ref={detailsRef}
        className="border-border-primary bg-bg-primary/60 group rounded-md border"
      >
        <summary className="text-text-secondary flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-semibold">
          <span>Purchase details (optional, for your rights and letters)</span>
          <ChevronDownIcon className="text-text-tertiary h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="border-border-primary grid grid-cols-1 gap-2.5 border-t p-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-text-secondary">Purchase date</span>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => {
                setPurchaseDate(e.target.value);
                setErrorMessage(null);
              }}
              className="border-border-primary bg-bg-secondary text-text-primary min-h-11 rounded-md border px-2.5 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-text-secondary">Fault reported date</span>
            <input
              type="date"
              value={faultReportedDate}
              onChange={(e) => {
                setFaultReportedDate(e.target.value);
                setErrorMessage(null);
              }}
              className="border-border-primary bg-bg-secondary text-text-primary min-h-11 rounded-md border px-2.5 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-text-secondary">Seller type</span>
            <select
              value={sellerType}
              onChange={(e) => {
                setSellerType(e.target.value as AgentCraCheckInput["sellerType"] | "");
                setErrorMessage(null);
              }}
              className="border-border-primary bg-bg-secondary text-text-primary min-h-11 rounded-md border px-2.5 text-sm"
            >
              <option value="">Choose seller type</option>
              <option value="Dealer">Dealer</option>
              <option value="Private">Private</option>
            </select>
          </label>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor="payment-method" className="text-text-secondary">
              Payment method
            </label>
            <select
              id="payment-method"
              aria-describedby="payment-method-hint"
              value={paymentMethod}
              onChange={(e) => {
                setPaymentMethod(e.target.value as AgentCraCheckInput["paymentMethod"] | "");
                setErrorMessage(null);
              }}
              className="border-border-primary bg-bg-secondary text-text-primary min-h-11 rounded-md border px-2.5 text-sm"
            >
              <option value="">Choose how you paid</option>
              <option value="Cash">Cash, debit card or bank transfer</option>
              <option value="CreditCard">Credit card (even a deposit)</option>
              <option value="PcpFinance">PCP finance</option>
              <option value="HpFinance">Hire purchase (HP)</option>
            </select>
            <span id="payment-method-hint" className="text-text-tertiary">
              If any of it was on PCP or HP, choose that, even if a card paid the deposit.
            </span>
          </div>
          {asksForPrice ? (
            <div className="flex flex-col gap-1 text-sm">
              <label htmlFor="cash-price" className="text-text-secondary">
                Full price of the car in £ (optional)
              </label>
              <input
                id="cash-price"
                type="text"
                inputMode="decimal"
                value={cashPrice}
                onChange={(e) => {
                  setCashPrice(e.target.value);
                  setErrorMessage(null);
                }}
                aria-invalid={errorMessage === CASH_PRICE_PROBLEM}
                aria-describedby={
                  errorMessage === CASH_PRICE_PROBLEM
                    ? "cash-price-hint rights-problem"
                    : "cash-price-hint"
                }
                className="border-border-primary bg-bg-secondary text-text-primary min-h-11 rounded-md border px-2.5 text-sm"
              />
              <span id="cash-price-hint" className="text-text-tertiary">
                The whole price, not just the amount on the card. Section 75 needs a price over £100
                and not more than £30,000.
              </span>
              <a
                href="https://www.legislation.gov.uk/ukpga/1974/39/section/75"
                target="_blank"
                rel="noopener noreferrer"
                className="text-text-link inline-flex min-h-11 items-center underline underline-offset-2"
              >
                Consumer Credit Act 1974, section 75(3)(b)
              </a>
            </div>
          ) : null}
        </div>
      </details>

      {errorMessage ? (
        <div
          id="rights-problem"
          role="alert"
          className="border-status-danger/40 bg-bg-primary text-status-danger rounded-md border p-3 text-sm"
        >
          {errorMessage}
        </div>
      ) : null}

      <p role="status" className="sr-only">
        {announcement}
      </p>
      {isRunning ? (
        <div
          data-testid="agent-stream-preview"
          className="border-border-primary bg-bg-primary text-text-primary rounded-lg border p-4 text-sm leading-relaxed"
        >
          <p className="text-text-secondary font-semibold">
            {streamedText ? "Answer ready" : "Checking the records..."}
          </p>
          {streamedText ? <p className="mt-1 whitespace-pre-line">{streamedText}</p> : null}
        </div>
      ) : null}

      {run && isTopicNeeded(run.result) ? (
        <TopicChoices
          key={run.result.runId}
          question={run.question}
          disabled={isRunning}
          onChoose={(topic) => chooseTopic(run.question, topic)}
        />
      ) : null}

      {run && !isTopicNeeded(run.result) ? (
        <article
          aria-label="Answer"
          data-testid="car-answer"
          className="border-border-primary bg-bg-primary flex flex-col gap-3 rounded-lg border p-4"
        >
          <div>
            <p className="text-text-secondary text-sm break-words">
              You asked: “
              {QUICK_PROMPTS.find(({ prompt }) => prompt === run.question)?.label ?? run.question}”
            </p>
            <h3 className="text-text-primary mt-1 text-base font-bold">
              {answerTitle(run.result)}
            </h3>
          </div>
          <p className="text-text-primary text-sm leading-relaxed whitespace-pre-line">
            {run.result.summary}
          </p>

          {run.result.verificationReasonCode === "missing-cra-input" ? (
            <button
              type="button"
              disabled={isRunning}
              onClick={() => askAgain(run.question, run.options)}
              className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary min-h-11 cursor-pointer self-start rounded-md border px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
            >
              Ask again with my purchase details
            </button>
          ) : null}

          {run.result.draftLetter ? (
            <div className="border-status-warning/50 bg-bg-secondary flex flex-col gap-2 rounded-md border p-3">
              <p className="text-status-warning flex items-center gap-1.5 text-sm font-bold">
                <ShieldAlertIcon className="h-4 w-4 shrink-0" />
                <span>Check this letter before you send it</span>
              </p>
              {run.result.approvalNote ? (
                <p className="text-text-secondary text-sm">{run.result.approvalNote}</p>
              ) : null}
              <pre
                tabIndex={0}
                aria-label="Draft letter"
                className="border-border-primary bg-bg-primary text-text-primary max-h-72 overflow-auto rounded-md border p-3 font-sans text-sm leading-relaxed whitespace-pre-wrap"
              >
                {run.result.draftLetter}
              </pre>
              <button
                type="button"
                onClick={handleCopyDraft}
                className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-semibold"
              >
                {copiedDraft ? (
                  <CheckIcon className="text-accent-primary h-4 w-4 shrink-0" />
                ) : (
                  <CopyIcon className="h-4 w-4 shrink-0" />
                )}
                <span>{copiedDraft ? "Draft letter copied" : "Copy draft letter"}</span>
              </button>
            </div>
          ) : null}

          <AnswerDetails result={run.result} />
        </article>
      ) : null}
    </section>
  );
}
