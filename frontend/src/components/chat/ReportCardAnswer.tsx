import Image from "next/image";
import { type ReactNode, useMemo } from "react";

import { CARD_CLASS, CHIP_CLASS, MAIN_CHIP_CLASS } from "@/components/chat/ChatCards";
import { DetailsDialog } from "@/components/DetailsDialog";
import {
  NotKnownIcon,
  PdfIcon,
  PictureIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
} from "@/components/Icons";
import { NumberPlate } from "@/components/NumberPlate";
import { sourceNote } from "@/components/OtherChecks";
import { ANSWER_CLASS, ReportCardView, StatusLabel } from "@/components/ReportCardView";
import { reportCard } from "@/lib/reportCard/card";
import { type CardSaver, useCardSaver } from "@/lib/reportCard/useCardSaver";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { ANSWER_ICON_CLASS, NOT_CHECKED_SENTENCE } from "@/lib/vehicles/buyerAnswer";

const BUSY_CLASS = "aria-disabled:cursor-wait aria-disabled:opacity-60";

/** The report card in the chat: what is on it, and the buttons that save it. The window shows the whole card. */
export function ReportCardAnswer({
  audit,
  number,
}: {
  audit: VehicleAuditResponse;
  number: number;
}) {
  const card = useMemo(() => reportCard(audit), [audit]);
  const saver = useCardSaver(card);
  const Icon = card.tone === "clear" ? ShieldCheckIcon : ShieldAlertIcon;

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

      <div className="border-border-primary overflow-hidden rounded-md border">
        <div
          className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5 ${ANSWER_CLASS[card.tone]}`}
        >
          <figure className="mx-auto w-44 max-w-full shrink-0 sm:mx-0 sm:w-[min(14rem,34%)]">
            <Image
              src={card.picture.src}
              width={card.picture.width}
              height={card.picture.height}
              alt=""
              loading="eager"
              sizes="14rem"
              className="h-auto w-full"
            />
            <figcaption className="text-text-secondary mt-1 text-center text-xs">
              An illustration, not this car.
            </figcaption>
          </figure>
          <div className="flex min-w-0 flex-col gap-2.5">
            <p className="text-text-primary flex flex-wrap items-center gap-x-3 gap-y-2 text-base font-semibold">
              {saver.showPlate ? <NumberPlate plate={card.plate} /> : null}
              {card.name}
            </p>
            <p className="text-text-primary grid grid-cols-[auto_minmax(0,1fr)] gap-2.5 text-lg leading-tight font-bold text-balance sm:text-xl">
              <Icon className={`h-6 w-6 ${ANSWER_ICON_CLASS[card.tone]}`} />
              {card.headline}
            </p>
          </div>
        </div>
        <ul aria-label="On the card" className="grid px-4 sm:grid-cols-2 sm:gap-x-10 sm:px-5">
          {card.rows.map(({ title, status, aside }) => (
            <li
              key={title}
              className="border-border-primary flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-t py-2.5"
            >
              <span className="text-text-primary text-base font-semibold">{title}</span>
              <StatusLabel status={status} />
              {aside ? (
                <p className="text-text-secondary basis-full text-sm leading-snug">{aside}</p>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
      <p className="text-text-secondary grid grid-cols-[auto_minmax(0,1fr)] gap-2 text-base leading-snug">
        <NotKnownIcon className="h-5 w-5" />
        {NOT_CHECKED_SENTENCE}
      </p>
      <p className="text-text-secondary text-sm">
        Checked on {card.checkedOn}. {sourceNote(audit)}
      </p>

      <SaveControls saver={saver}>
        <DetailsDialog title="Car report card" isQuiet>
          <SaveControls saver={saver} />
          <ReportCardView card={card} showPlate={saver.showPlate} />
        </DetailsDialog>
      </SaveControls>
    </article>
  );
}

/** The card and its window share one saver, so both show the same choice. */
function SaveControls({ saver, children }: { saver: CardSaver; children?: ReactNode }) {
  const { showPlate, setShowPlate, isBusy, save, message, isFailed } = saver;
  return (
    <div className="flex flex-col gap-3">
      <label className="text-text-primary flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-base">
        <input
          type="checkbox"
          checked={showPlate}
          onChange={(event) => setShowPlate(event.target.checked)}
          className="accent-accent-primary h-5.5 w-5.5 shrink-0 cursor-pointer"
        />
        Show the number plate on the card
      </label>
      <div className="grid gap-2.5 *:justify-center sm:flex sm:flex-wrap">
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
