"use client";

import { useEffect, useRef, useState } from "react";

import { saveAnswers, saveCar, type SealedAnswer } from "@/lib/saved/calls";
import { saveInCalls } from "@/lib/saved/conversation";
import { onDeleted } from "@/lib/saved/myCars";
import { drawOldHeader } from "@/lib/saved/person";
import { SAVE } from "@/lib/saved/words";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { plainPlate } from "@/lib/vehicles/plate";

/** Where a Save button stands: the card of a car, by its turn, or the end of the conversation. */
export type SavePlace = `car-${number}` | "conversation";

/** What a button shows besides "Save" and "Saved". */
export type SaveWork =
  | { kind: "saving" }
  /** Nobody is signed in, so the small box is open. */
  | { kind: "asks" }
  | { kind: "failed"; words: string; isFull: boolean };

export type Notice = {
  words: string;
  /** A new number shows the notice again, also with the same words. */
  number: number;
  /** Only for a screen reader: the button beside the answer shows the rest. */
  isSpoken?: boolean;
};

/** One check of one car. A later check of the same car can say something else, so it is not saved yet. */
const checkOf = ({ vehicle, provenance }: VehicleAuditResponse) =>
  `${plainPlate(vehicle.registrationNumber)} ${provenance?.fetchedAtUtc ?? ""}`;

/** What a sign-in must not lose. */
export type KeptSaves = { conversationId: string | null; runs: string[]; checks: string[] };

/**
 * What this chat has saved. Our server alone knows who is signed in, so a press always asks it, and "signed out" is
 * its answer.
 */
export function useSaving() {
  const [checks, setChecks] = useState<ReadonlySet<string>>(new Set());
  const [runs, setRuns] = useState<ReadonlyMap<string, string>>(new Map());
  const [work, setWork] = useState<Partial<Record<SavePlace, SaveWork>>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const conversationRef = useRef<string | null>(null);
  /** Goes up with each new conversation. An answer to an older save then changes nothing. */
  const chatRef = useRef(0);

  const set = (place: SavePlace, next?: SaveWork) =>
    setWork((before) => ({ ...before, [place]: next }));
  const tell = (words: string, isSpoken = false) =>
    setNotice((before) => ({ words, isSpoken, number: (before?.number ?? 0) + 1 }));

  // My cars can delete what the chat shows as saved.
  useEffect(
    () =>
      onDeleted((deleted) => {
        if ("plate" in deleted) {
          const plate = plainPlate(deleted.plate);
          setChecks((now) => new Set([...now].filter((check) => !check.startsWith(`${plate} `))));
          setRuns((now) => new Map([...now].filter(([, about]) => plainPlate(about) !== plate)));
        } else if (deleted.conversationId === conversationRef.current) setRuns(new Map());
        setNotice(null);
      }),
    [],
  );

  /** `isAgain` is the save that goes on by itself after a sign-in. Then nobody waits for a box about signing in. */
  function settle(
    place: SavePlace,
    outcome: Awaited<ReturnType<typeof saveAnswers | typeof saveCar>>,
    isAgain: boolean,
  ) {
    if (outcome.kind === "signed-out") {
      set(place, isAgain ? undefined : { kind: "asks" });
      // What was saved is in an account that nobody is signed in to, so nothing here says "Saved" about it.
      setChecks(new Set());
      setRuns(new Map());
      conversationRef.current = null;
      drawOldHeader();
    } else if (outcome.kind === "refused")
      set(place, { kind: "failed", words: outcome.words, isFull: outcome.status === 409 });
    else set(place);
    // "Saved to My cars" from a moment ago would stand beside what went wrong now.
    if (outcome.kind !== "done") setNotice(null);
    return outcome.kind === "done";
  }

  async function onSaveCar(place: SavePlace, audit: VehicleAuditResponse, isAgain = false) {
    if (work[place]?.kind === "saving") return;
    const check = checkOf(audit);
    if (checks.has(check)) {
      tell(SAVE.done);
      return;
    }
    const chat = chatRef.current;
    set(place, { kind: "saving" });
    const outcome = await saveCar(plainPlate(audit.vehicle.registrationNumber));
    if (outcome.kind === "done") {
      setChecks((now) => new Set(now).add(check));
      tell(outcome.data.keptEarlier ? SAVE.keptEarlier : SAVE.done);
    }
    if (chat === chatRef.current) settle(place, outcome, isAgain);
  }

  async function onSaveConversation(answers: readonly SealedAnswer[], isAgain = false) {
    if (work.conversation?.kind === "saving") return;
    const left = answers.filter(({ runId }) => !runs.has(runId));
    if (left.length === 0) return;
    const chat = chatRef.current;
    const id = (conversationRef.current ??= crypto.randomUUID());
    set("conversation", { kind: "saving" });
    const outcome = await saveInCalls(id, left, saveAnswers, (saved) => {
      if (chat !== chatRef.current) return;
      setRuns((now) => {
        const next = new Map(now);
        for (const { runId, registrationNumber } of left)
          if (saved.includes(runId)) next.set(runId, registrationNumber);
        return next;
      });
    });
    if (chat !== chatRef.current) return;
    if (settle("conversation", outcome, isAgain)) tell(SAVE.done, true);
  }

  return {
    notice,
    closeNotice: () => setNotice(null),
    workAt: (place: SavePlace) => work[place],
    /** Closes the box about signing in, or takes a message away. */
    settleAt: (place: SavePlace) => set(place),
    isCarSaved: (audit: VehicleAuditResponse) => checks.has(checkOf(audit)),
    isSaved: ({ runId }: SealedAnswer) => runs.has(runId),
    onSaveCar,
    onSaveConversation,
    /** After "Start again". The cars stay saved. */
    startAgain() {
      chatRef.current++;
      conversationRef.current = null;
      setRuns(new Map());
      setWork({});
      setNotice(null);
    },
    /** For the time of a sign-in. */
    kept: (): KeptSaves => ({
      conversationId: conversationRef.current,
      runs: [...runs].map((entry) => entry.join(" ")),
      checks: [...checks],
    }),
    resume(kept: KeptSaves) {
      conversationRef.current = kept.conversationId;
      setRuns(new Map(kept.runs.map((entry) => entry.split(" ") as [string, string])));
      setChecks(new Set(kept.checks));
    },
  };
}

export type Saving = ReturnType<typeof useSaving>;
