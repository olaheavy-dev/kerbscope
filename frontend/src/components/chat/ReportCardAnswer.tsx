import { type ReactNode, useMemo } from "react";

import { CARD_CLASS, CHIP_CLASS, MAIN_CHIP_CLASS } from "@/components/chat/ChatCards";
import { DetailsDialog } from "@/components/DetailsDialog";
import { PdfIcon, PictureIcon } from "@/components/Icons";
import { ReportCardView } from "@/components/ReportCardView";
import { ShortReportCard } from "@/components/ShortReportCard";
import { reportCard } from "@/lib/reportCard/card";
import { type CardSaver, useCardSaver } from "@/lib/reportCard/useCardSaver";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const BUSY_CLASS = "aria-disabled:cursor-wait aria-disabled:opacity-60";

/** The report card in the chat, as it saves, and the buttons that save it. The window shows the whole report. */
export function ReportCardAnswer({
  audit,
  number,
}: {
  audit: VehicleAuditResponse;
  number: number;
}) {
  const card = useMemo(() => reportCard(audit), [audit]);
  const saver = useCardSaver(card);

  return (
    <article
      aria-label={`Report card for ${audit.vehicle.registrationNumber}${number > 1 ? ` ${number}` : ""}`}
      className={`${CARD_CLASS} sm:gap-6`}
    >
      <div>
        <h2 className="text-text-primary text-xl leading-tight font-bold tracking-tight sm:text-2xl">
          Your car report card
        </h2>
        <p className="text-text-secondary mt-1 text-base leading-snug">
          The main results on one card, to keep or to show to somebody.
        </p>
      </div>

      {/* The controls stand beside the card only where both have room, with large letters too. */}
      <div className="@container">
        <div className="flex flex-col gap-4 @min-[44rem]:flex-row @min-[44rem]:gap-6">
          <ShortReportCard card={card} showPlate={saver.showPlate} />
          <SaveControls saver={saver} isBeside>
            <DetailsDialog title="Car report card" isQuiet>
              <SaveControls saver={saver} />
              <ReportCardView card={card} showPlate={saver.showPlate} />
            </DetailsDialog>
          </SaveControls>
        </div>
      </div>
    </article>
  );
}

/** The card and its window share one saver, so both show the same choice. */
function SaveControls({
  saver,
  isBeside = false,
  children,
}: {
  saver: CardSaver;
  /** On a laptop, the controls stand beside the card, one under the other. */
  isBeside?: boolean;
  children?: ReactNode;
}) {
  const { showPlate, setShowPlate, isBusy, save, message, isFailed } = saver;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <label className="text-text-primary flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-base">
        <input
          type="checkbox"
          checked={showPlate}
          onChange={(event) => setShowPlate(event.target.checked)}
          className="h-5.5 w-5.5 shrink-0 cursor-pointer"
        />
        Show the number plate on the card
      </label>
      <div
        className={`grid gap-2.5 *:justify-center sm:flex sm:flex-wrap ${isBeside ? "@min-[44rem]:grid" : ""}`}
      >
        {/* Not "disabled" while it works: that would take the keyboard focus away. */}
        <button
          type="button"
          aria-disabled={isBusy}
          onClick={() => void save("png")}
          className={`${MAIN_CHIP_CLASS} ${BUSY_CLASS}`}
        >
          <PictureIcon />
          Save as a picture
        </button>
        <button
          type="button"
          aria-disabled={isBusy}
          onClick={() => void save("pdf")}
          className={`${CHIP_CLASS} ${BUSY_CLASS}`}
        >
          <PdfIcon />
          Save as a PDF
        </button>
        {children}
      </div>
      <p className="text-text-secondary text-sm leading-snug">
        The picture is the short card. The PDF is the whole report, with the tester&apos;s words and
        the questions for the seller.
      </p>
      <p
        role="status"
        className={
          message ? `text-base ${isFailed ? "text-status-danger" : "text-text-primary"}` : "sr-only"
        }
      >
        {message}
      </p>
    </div>
  );
}
