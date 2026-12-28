import { useEffect, useState } from "react";

import { CHIP_CLASS } from "@/components/chat/ChatCards";
import { CheckIcon, CopyIcon } from "@/components/Icons";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { carSummary } from "@/lib/vehicles/summary";

const LABEL = {
  ready: "Copy summary",
  copied: "Summary copied",
  failed: "Could not copy the summary. Try again.",
};

export function CopySummary({ audit }: { audit: VehicleAuditResponse }) {
  const [state, setState] = useState<keyof typeof LABEL>("ready");

  useEffect(() => {
    if (state === "ready") return;
    const timer = window.setTimeout(() => setState("ready"), 4000);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(carSummary(audit));
      setState("copied");
    } catch {
      // The browser can refuse, or have no clipboard on a page that is not secure.
      setState("failed");
    }
  }

  return (
    <button type="button" onClick={copy} className={CHIP_CLASS}>
      {state === "copied" ? (
        <CheckIcon className="text-accent-primary h-4 w-4 shrink-0" />
      ) : (
        <CopyIcon className="h-4 w-4 shrink-0" />
      )}
      <span aria-live="polite">{LABEL[state]}</span>
    </button>
  );
}
