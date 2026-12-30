import { useEffect, useState } from "react";

import { CheckIcon, CopyIcon } from "@/components/Icons";

const SAYS = {
  copied: "Reference copied",
  failed: "Could not copy. Select the text instead.",
};

/**
 * The API's reference for an error, which we can find in our logs (#355). It stands after the message and outside its
 * alert, because a screen reader reads all of an alert at once, and this is 32 letters and numbers.
 */
export function ErrorReference({
  value,
  subject,
  isQuiet = false,
}: {
  value: string;
  /** What it is about, when the page can show two of these. It goes into the button's name. */
  subject?: string;
  /** One small line with no box of its own, for the chat's error box. */
  isQuiet?: boolean;
}) {
  const [result, setResult] = useState<keyof typeof SAYS | null>(null);

  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(null), 4000);
    return () => window.clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("copied");
    } catch {
      // The browser can refuse, or have no clipboard on a page that is not secure.
      setResult("failed");
    }
  }

  return (
    <div className="flex min-w-0 flex-col items-start">
      <div className={`flex max-w-full items-center gap-1 ${isQuiet ? "-my-2" : ""}`}>
        {isQuiet ? (
          <p className="text-text-secondary flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm">
            <span className="whitespace-nowrap">Reference</span>{" "}
            <code className="font-mono text-xs break-all">{value}</code>
          </p>
        ) : (
          <p className="bg-bg-tertiary text-text-secondary min-w-0 rounded-md px-3 py-1 text-sm">
            Reference: <code className="inline-block max-w-full font-mono break-all">{value}</code>
          </p>
        )}
        <button
          type="button"
          // Not in the size of the text, so that very large letters keep their room on a phone.
          aria-label={`Copy the reference${subject ? ` for ${subject}` : ""}`}
          onClick={() => void copy()}
          className="text-text-primary hover:bg-surface-hover inline-flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full"
        >
          {result === "copied" ? (
            <CheckIcon className="text-status-success h-4 w-4" />
          ) : (
            <CopyIcon className="h-4 w-4" />
          )}
        </button>
      </div>
      <p role="status" className="text-text-secondary text-sm">
        {result ? SAYS[result] : ""}
      </p>
    </div>
  );
}
