import { useEffect, useState } from "react";
import { CheckIcon, CopyIcon } from "@/components/Icons";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { sellerQuestions } from "@/lib/vehicles/sellerQuestions";

const LABEL = {
  ready: "Copy the questions",
  copied: "Questions copied",
  failed: "Could not copy. Select the text instead.",
};

export function SellerQuestions({ audit }: { audit: VehicleAuditResponse }) {
  const [state, setState] = useState<"ready" | "copied" | "failed">("ready");
  const questions = sellerQuestions(audit);

  useEffect(() => {
    if (state === "ready") return;
    const timer = window.setTimeout(() => setState("ready"), 4000);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(questions.map((question) => `- ${question}`).join("\n"));
      setState("copied");
    } catch {
      // The browser can refuse, or have no clipboard on a page that is not secure.
      setState("failed");
    }
  }

  return (
    <section
      aria-labelledby="ask-seller"
      className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5"
    >
      <h2 id="ask-seller" className="text-text-primary text-xl font-bold">
        Before you pay, ask the seller
      </h2>
      <ul className="text-text-primary flex list-disc flex-col gap-2.5 pl-5 text-base leading-relaxed">
        {questions.map((question) => (
          <li key={question}>{question}</li>
        ))}
      </ul>
      <button
        type="button"
        onClick={copy}
        className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-full border px-4 text-sm font-semibold"
      >
        {state === "copied" ? (
          <CheckIcon className="text-status-success h-4 w-4 shrink-0" />
        ) : (
          <CopyIcon className="h-4 w-4 shrink-0" />
        )}
        <span aria-live="polite">{LABEL[state]}</span>
      </button>
    </section>
  );
}
