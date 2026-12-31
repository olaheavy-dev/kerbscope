"use client";

import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { CheckIcon, ClockIcon, InfoIcon, WarningIcon } from "@/components/Icons";
import { GoogleMark } from "@/components/account/GoogleMark";
import { MAIN_ACTION_CLASS } from "@/components/Recovery";
import { attemptFor, noteAsked, offerChat } from "@/lib/saved/comeBack";
import { emailAddress } from "@/lib/signIn/emailAddress";
import { type AskState, type ReturnState, SIGN_IN_CALLS } from "@/lib/signIn/paths";

import { type Notice, type NoticeName, NOTICES, SENT } from "./signInWords";

/** A little longer than our server waits for Neon. */
const PATIENCE_MS = 15_000;

const neverChanges = () => () => {};

const LOOK: Record<Notice["tone"], string> = {
  good: "border-status-success bg-status-success-soft",
  calm: "border-border-secondary bg-bg-tertiary",
  warning: "border-status-warning bg-status-warning/10",
  danger: "border-status-danger bg-status-danger/10",
};

function NoticeBox({
  tone,
  icon,
  title,
  titleId,
  children,
}: {
  tone: Notice["tone"];
  icon: ReactNode;
  title: string;
  titleId?: string;
  children: ReactNode;
}) {
  return (
    <div className={`flex items-start gap-3 rounded-md border-[1.5px] px-4 py-3.5 ${LOOK[tone]}`}>
      <span className="mt-0.5 shrink-0" aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0">
        <p id={titleId} className="text-text-primary text-base font-bold">
          {title}
        </p>
        <div className="text-text-primary mt-1 flex flex-col gap-2 text-base leading-normal">
          {children}
        </div>
      </div>
    </div>
  );
}

function iconOf(name: NoticeName) {
  const size = "h-5 w-5";
  if (name.startsWith("limit")) return <ClockIcon className={`${size} text-accent-primary`} />;
  if (name === "google-cancelled") return <InfoIcon className={`${size} text-accent-primary`} />;
  const isDanger = NOTICES[name].tone === "danger";
  return (
    <WarningIcon className={`${size} ${isDanger ? "text-status-danger" : "text-status-warning"}`} />
  );
}

/** Sends JSON to our own server. It throws when no answer comes. */
async function post(path: string, body: object): Promise<{ state?: AskState; url?: string }> {
  const answer = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(PATIENCE_MS),
  });
  return answer.json();
}

const noAnswer = (): NoticeName => (navigator.onLine ? "unavailable" : "offline");

/** Google, or an email link. The address that a person types is never put in the page's address. */
export function SignInForm({ to, arrivedWith }: { to: string; arrivedWith?: ReturnState }) {
  const id = useId();
  const [busy, setBusy] = useState<"email" | "google">();
  const [notice, setNotice] = useState<NoticeName | undefined>(arrivedWith);
  const [sentTo, setSentTo] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const sentRef = useRef<HTMLDivElement>(null);
  /** After "Send a new link", the field has this address again, and the focus. */
  const [goesBackWith, setGoesBackWith] = useState<string>();
  // Before React runs, a press would load the page again and lose what was typed.
  const isReady = useSyncExternalStore(
    neverChanges,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (sentTo) sentRef.current?.focus();
    else if (goesBackWith) inputRef.current?.focus();
  }, [sentTo, goesBackWith]);

  // The focus goes to a message, so that it is read out, also when it is there as the page loads. A pressed button
  // is off while we wait and loses the focus, so without this the next Tab would start at the top of the page.
  useEffect(() => {
    if (notice && notice !== "wrong-email") noticeRef.current?.focus();
  }, [notice]);

  // Back from Google's page, the browser can show this page as it was left.
  useEffect(() => {
    const onShow = ({ persisted }: PageTransitionEvent) => {
      if (persisted) setBusy(undefined);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  // An email link opens a new tab, which asks this one for the chat that waits here (#586).
  useEffect(() => offerChat(), []);

  async function sendLink(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    // From the field itself: a person can type before React runs, and React does not hear of that.
    const typed = inputRef.current?.value ?? "";
    const address = emailAddress(typed);
    if (!address) {
      setNotice("wrong-email");
      inputRef.current?.focus();
      return;
    }
    setBusy("email");
    setNotice(undefined);
    try {
      const { state = "unavailable" } = await post(SIGN_IN_CALLS.email, {
        email: address,
        to,
        attempt: attemptFor(address),
      });
      if (state === "sent") {
        noteAsked(address);
        setSentTo(address);
      } else setNotice(state);
      if (state === "wrong-email") inputRef.current?.focus();
    } catch {
      setNotice(noAnswer());
    }
    setBusy(undefined);
  }

  async function goToGoogle() {
    if (busy) return;
    setBusy("google");
    setNotice(undefined);
    try {
      const answer = await post(SIGN_IN_CALLS.google, { to, attempt: attemptFor("google") });
      if (answer.url) {
        noteAsked("google");
        // It stays busy until the browser has gone there.
        window.location.assign(answer.url);
        return;
      }
      setNotice(answer.state === "limit-tries" ? answer.state : "unavailable");
    } catch {
      setNotice(noAnswer());
    }
    setBusy(undefined);
  }

  // Each view has its own key. Otherwise React makes the white Google button into "Send a new link", and it fades.
  if (sentTo)
    return (
      <div key="sent" className="flex flex-col items-start gap-4">
        <div ref={sentRef} tabIndex={-1} role="status" className="w-full rounded-md">
          <NoticeBox
            tone="good"
            icon={<CheckIcon className="text-status-success h-5 w-5" />}
            title={SENT.title}
          >
            <p>
              {SENT.before}
              <strong className="font-bold wrap-anywhere">{sentTo}</strong>
              {SENT.after}
            </p>
            <p>{SENT.spam}</p>
          </NoticeBox>
        </div>
        <button
          type="button"
          onClick={() => {
            setGoesBackWith(sentTo);
            setSentTo(undefined);
          }}
          className="border-border-secondary bg-bg-secondary text-text-primary hover:bg-surface-hover inline-flex min-h-12 cursor-pointer items-center rounded-lg border px-6 py-2 text-base font-semibold transition-colors"
        >
          Send a new link
        </button>
      </div>
    );

  const isWrong = notice === "wrong-email";
  const box = notice ? (
    <NoticeBox
      tone={NOTICES[notice].tone}
      icon={iconOf(notice)}
      title={NOTICES[notice].title}
      titleId={`${id}-title`}
    >
      <p id={`${id}-line`}>{NOTICES[notice].line}</p>
    </NoticeBox>
  ) : null;
  const wantsNewLink = arrivedWith === "expired" || arrivedWith === "unusable";

  return (
    <div key="ask" className="flex flex-col gap-4">
      {box && !isWrong ? (
        <div
          ref={noticeRef}
          tabIndex={-1}
          role="group"
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-line`}
          className="rounded-md outline-none"
        >
          {box}
        </div>
      ) : null}
      <button
        type="button"
        onClick={goToGoogle}
        disabled={!isReady || busy !== undefined}
        className="border-google-edge bg-google-bg text-google-ink hover:bg-google-hover inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2.5 rounded-lg border px-4 py-2 text-base font-semibold transition-colors disabled:cursor-wait"
      >
        <GoogleMark />
        {busy === "google" ? "Opening Google..." : "Continue with Google"}
      </button>
      <p className="text-text-secondary text-center text-sm">or sign in with an email link</p>
      <form noValidate onSubmit={sendLink} className="flex flex-col gap-2.5">
        <label htmlFor="sign-in-email" className="text-text-primary text-sm font-bold">
          Email address
        </label>
        {/* It has no name, so no browser can put it in an address. */}
        <input
          ref={inputRef}
          id="sign-in-email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="send"
          placeholder="you@example.com"
          defaultValue={goesBackWith}
          aria-invalid={isWrong || undefined}
          aria-describedby={isWrong ? "sign-in-email-problem" : undefined}
          className={`bg-bg-primary text-text-primary placeholder:text-text-tertiary min-h-12 w-full rounded-md border px-3.5 py-2.5 text-base ${isWrong ? "border-status-danger" : "border-border-secondary"}`}
        />
        <div id="sign-in-email-problem" role="alert" className="empty:hidden">
          {isWrong ? box : null}
        </div>
        <button
          type="submit"
          disabled={!isReady || busy !== undefined}
          className={`${MAIN_ACTION_CLASS} justify-center disabled:cursor-wait`}
        >
          {busy === "email" ? "Sending..." : wantsNewLink ? "Send a new link" : "Send sign-in link"}
        </button>
      </form>
    </div>
  );
}
