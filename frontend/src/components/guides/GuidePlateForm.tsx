"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useLayoutEffect, useRef, useState, useTransition } from "react";

import { WarningIcon } from "@/components/Icons";
import { PlateInput } from "@/components/PlateInput";
import { sendToChat } from "@/lib/chat/handoff";
import { plainPlate, PLATE_NEEDED } from "@/lib/vehicles/plate";

/**
 * Opens the car check in the chat. The number plate goes there in this tab's memory: never in an address
 * (docs/decisions/0007), and the box keeps no copy, because Next.js can keep this page while the chat shows.
 */
export function GuidePlateForm() {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [isMissing, setIsMissing] = useState(false);
  const [isReady, setIsReady] = useState(false);
  /** True until the chat is on the screen. The box is empty by then, so a second press must not ask for a plate. */
  const [isOpening, startOpening] = useTransition();
  const boxRef = useRef<HTMLInputElement>(null);

  // On a slow phone, somebody can type before React starts, as in ChatPage.
  useLayoutEffect(() => {
    const early = boxRef.current?.value;
    if (early) setTyped((now) => now || early);
    setIsReady(true);
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (isOpening) return;
    const plate = plainPlate(typed);
    if (!plate) {
      setIsMissing(true);
      boxRef.current?.focus();
      return;
    }
    sendToChat({ topic: "Check", plate });
    setTyped("");
    startOpening(() => router.push("/"));
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <div className="flex max-w-96 min-w-0 flex-[1_1_13rem]">
          <PlateInput
            id="guide-plate"
            label="Number plate"
            value={typed}
            onChange={(value) => {
              setTyped(value);
              setIsMissing(false);
            }}
            problemId={isMissing ? "guide-plate-problem" : undefined}
            inputRef={boxRef}
          />
        </div>
        <button
          type="submit"
          // Until React runs the page, a disabled button stops Enter from loading the page again (AskBox.tsx).
          disabled={!isReady}
          {...{ autoComplete: "off" }}
          className="bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex min-h-15 cursor-pointer items-center justify-center rounded-full px-7 text-base font-bold transition-colors active:scale-[0.98] disabled:cursor-wait motion-reduce:transition-none"
        >
          Check this car
        </button>
      </div>
      {isMissing ? (
        <p
          id="guide-plate-problem"
          role="alert"
          className="text-text-primary flex items-center gap-2 text-base font-semibold"
        >
          <WarningIcon className="h-5 w-5 shrink-0" />
          {PLATE_NEEDED}
        </p>
      ) : null}
    </form>
  );
}
