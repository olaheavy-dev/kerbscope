import Link from "next/link";
import { CASE_MAIN_ID } from "@/components/CaseFileFrame";
import { MAIN_ACTION_CLASS, OTHER_ACTION_CLASS, Recovery } from "@/components/Recovery";

/** Takes the place of the car when its records did not come. */
export function CarNotFound({
  plate,
  message,
  onRetry,
}: {
  plate: string;
  message: string | null;
  /** Null when the same plate would give the same answer. */
  onRetry: (() => void) | null;
}) {
  function tryAgain() {
    // The button goes away, so the focus needs a place that stays.
    document.getElementById(CASE_MAIN_ID)?.focus();
    onRetry?.();
  }

  return (
    <Recovery
      title={`We could not check ${plate || "this car"}`}
      isAlert
      actions={
        onRetry ? (
          <>
            <button type="button" onClick={tryAgain} className={MAIN_ACTION_CLASS}>
              Try again
            </button>
            <Link href="/" className={OTHER_ACTION_CLASS}>
              Check another car
            </Link>
          </>
        ) : (
          <Link href="/" className={MAIN_ACTION_CLASS}>
            Check another car
          </Link>
        )
      }
    >
      <p>{message ?? "We could not find this number plate."}</p>
    </Recovery>
  );
}
