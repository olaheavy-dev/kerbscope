"use client";

import { useEffect, useId, useRef, useState } from "react";

import { ChevronDownIcon, PersonIcon } from "@/components/Icons";
import { tellSignedOut } from "@/lib/saved/person";
import { SIGN_IN_CALLS } from "@/lib/signIn/paths";

/** Who is signed in, and the way out. A press opens it. A press outside, Escape or moving on closes it. */
export function AccountMenu({ email }: { email: string }) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const wholeRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPress = ({ target }: PointerEvent) => {
      if (!wholeRef.current?.contains(target as Node)) setIsOpen(false);
    };
    const onKeyDown = ({ key }: KeyboardEvent) => {
      if (key !== "Escape") return;
      setIsOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPress);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPress);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  async function signOut() {
    setState("busy");
    try {
      const { ok } = await fetch(SIGN_IN_CALLS.signOut, { method: "POST" });
      if (!ok) throw new Error();
      tellSignedOut();
      // A new load, so that nothing of this person stays on the page for the next one.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch {
      setState("failed");
    }
  }

  return (
    <div
      ref={wholeRef}
      className="relative"
      onBlur={({ relatedTarget, currentTarget }) => {
        if (relatedTarget && !currentTarget.contains(relatedTarget)) setIsOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={id}
        aria-label={`Account, ${email}`}
        onClick={() => setIsOpen(!isOpen)}
        className="border-border-secondary bg-bg-secondary text-text-primary hover:bg-surface-hover aria-expanded:bg-surface-hover inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors max-[359.98px]:gap-0.5 max-[359.98px]:px-2"
      >
        <PersonIcon className="h-5 w-5 shrink-0 lg:hidden" />
        <span className="hidden max-w-48 truncate lg:inline">{email}</span>
        <ChevronDownIcon
          className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
        />
      </button>
      <div
        id={id}
        hidden={!isOpen}
        className="border-border-secondary bg-bg-secondary absolute top-full right-0 z-40 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-lg border p-4 shadow-lg"
      >
        <p className="text-text-secondary text-sm">Signed in as</p>
        <p className="text-text-primary text-base font-semibold wrap-anywhere">{email}</p>
        <button
          type="button"
          onClick={signOut}
          disabled={state === "busy"}
          className="border-border-secondary text-text-primary hover:bg-surface-hover mt-3 inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-md border px-4 text-base font-semibold transition-colors disabled:cursor-wait disabled:opacity-60"
        >
          Sign out
        </button>
        <p role="status" className="text-status-danger text-sm font-medium not-empty:mt-3">
          {state === "failed" ? "Could not sign out just now. Try again." : ""}
        </p>
      </div>
    </div>
  );
}
