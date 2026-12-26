import { useState } from "react";

import type { ReportCard } from "@/lib/reportCard/card";

const MESSAGES = {
  ready: "",
  busy: "Making your card.",
  saved:
    "Your card is ready, without the number plate. Your browser saves it with your downloads, or asks you where to put it.",
  savedWithPlate:
    "Your card is ready, with the number plate. Your browser saves it with your downloads, or asks you where to put it.",
  failed: "We could not make the card. Check your connection and try again.",
};

export type CardSaver = ReturnType<typeof useCardSaver>;

/** The number plate is off until the person turns it on. The card is made on this device and is sent nowhere. */
export function useCardSaver(card: ReportCard | null) {
  const [showPlate, setShowPlate] = useState(false);
  const [state, setState] = useState<keyof typeof MESSAGES>("ready");
  const isBusy = state === "busy";

  async function save(type: "png" | "pdf") {
    if (!card || isBusy) return;
    setState("busy");
    try {
      // The code that draws comes only when somebody saves a card.
      const { saveCard } = await import("@/lib/reportCard/save");
      await saveCard(card, type, showPlate);
      setState(showPlate ? "savedWithPlate" : "saved");
    } catch {
      setState("failed");
    }
  }

  return {
    showPlate,
    setShowPlate,
    isBusy,
    save,
    message: MESSAGES[state],
    isFailed: state === "failed",
  };
}
