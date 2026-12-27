"use client";

import { useMemo } from "react";
import { CarNotFound } from "@/components/CarNotFound";
import { CaseFileFrame, CaseFileLoading } from "@/components/CaseFileFrame";
import { PdfIcon, PictureIcon } from "@/components/Icons";
import { MAIN_ACTION_CLASS, OTHER_ACTION_CLASS } from "@/components/Recovery";
import { ReportCardView } from "@/components/ReportCardView";
import { reportCard } from "@/lib/reportCard/card";
import { useCardSaver } from "@/lib/reportCard/useCardSaver";
import { plainPlate } from "@/lib/vehicles/plate";
import { useCarAudit } from "@/lib/vehicles/useCarAudit";

/** One card about a car, to look at or to save. */
export function ReportCardPage({ registration }: { registration: string }) {
  const plate = plainPlate(registration);
  const { audit, isLoading, errorMessage, canRetry, tryAgain } = useCarAudit(plate);
  const card = useMemo(() => (audit ? reportCard(audit) : null), [audit]);
  const { showPlate, setShowPlate, isBusy, save, message, isFailed } = useCardSaver(card);

  return (
    <CaseFileFrame back={{ href: `/cases/${encodeURIComponent(plate)}`, label: "Back to the car" }}>
      {isLoading ? (
        <CaseFileLoading />
      ) : errorMessage || !card ? (
        <CarNotFound plate={plate} message={errorMessage} onRetry={canRetry ? tryAgain : null} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <h1 className="text-text-primary text-3xl font-extrabold tracking-tight sm:text-4xl">
              Car report card
            </h1>
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-text-primary flex min-h-11 basis-full cursor-pointer items-center gap-2.5 text-base sm:mr-3 sm:basis-auto">
                <input
                  type="checkbox"
                  checked={showPlate}
                  onChange={(event) => setShowPlate(event.target.checked)}
                  className="accent-accent-primary h-5.5 w-5.5 cursor-pointer"
                />
                Show the number plate
              </label>
              {/* Not "disabled" while it works: that would take the keyboard focus away. */}
              <button
                type="button"
                aria-disabled={isBusy}
                onClick={() => void save("png")}
                className={`${MAIN_ACTION_CLASS} grow justify-center gap-2 px-4! aria-disabled:cursor-wait aria-disabled:opacity-60 sm:px-6!`}
              >
                <PictureIcon />
                Save as a picture
              </button>
              <button
                type="button"
                aria-disabled={isBusy}
                onClick={() => void save("pdf")}
                className={`${OTHER_ACTION_CLASS} grow cursor-pointer justify-center gap-2 px-4! aria-disabled:cursor-wait aria-disabled:opacity-60 sm:px-6!`}
              >
                <PdfIcon />
                Save as a PDF
              </button>
            </div>
          </div>
          <p
            role="status"
            className={
              message
                ? `text-base ${isFailed ? "text-status-danger" : "text-text-primary"}`
                : "sr-only"
            }
          >
            {message}
          </p>
          <ReportCardView card={card} showPlate={showPlate} />
        </>
      )}
    </CaseFileFrame>
  );
}
