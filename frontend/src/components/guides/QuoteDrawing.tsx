import type { ReactNode } from "react";

import { FaultLevelShape } from "@/components/guides/FaultLevelShape";
import { DrawingNumber, GuideDrawing } from "@/components/guides/GuideParts";
import { IconTile } from "@/components/IconTile";

const PAPER_CLASS =
  "border-border-secondary bg-bg-primary min-w-0 rounded-sm border p-4 @max-[12rem]:p-1.5";

function Line({
  mark,
  name,
  price,
  isTotal = false,
}: {
  mark: ReactNode;
  name: string;
  price: string;
  isTotal?: boolean;
}) {
  return (
    <li
      className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 ${isTotal ? "border-text-primary mt-1 border-t-2 pt-3 font-bold" : ""}`}
    >
      {mark}
      <span>{name}</span>
      <span className="ml-auto font-mono tabular-nums">{price}</span>
    </li>
  );
}

/** A quote with the figures of the guide's example, and the MOT item that its job repairs. */
export function QuoteDrawing() {
  return (
    <GuideDrawing
      label="An example of a garage quote with four marks: 1, a line for the job, new front brake discs. 2, parts at £120.00 and labour at £80.00. 3, VAT at 20%, £40.00. 4, the total, £240.00. An arrow leads from the job to the last MOT, with an advisory about the front brake discs."
      caption="An example, not a real car or quote."
    >
      <div className="@container grid items-start sm:grid-cols-[minmax(0,1.35fr)_3.5rem_minmax(0,1fr)]">
        <div className={PAPER_CLASS}>
          <p className="text-text-secondary mb-3 text-sm">Garage quote</p>
          <ul className="flex flex-col gap-2.5 text-base">
            <li className="flex items-center gap-2.5 font-semibold @max-[12rem]:flex-col @max-[12rem]:items-start">
              <DrawingNumber>{1}</DrawingNumber>
              <span className="min-w-0 flex-1">New front brake discs</span>
              <IconTile part="brakes" size="small" />
            </li>
            <Line mark={<DrawingNumber>{2}</DrawingNumber>} name="Parts" price="£120.00" />
            <Line mark={<DrawingNumber>{2}</DrawingNumber>} name="Labour" price="£80.00" />
            <Line mark={<DrawingNumber>{3}</DrawingNumber>} name="VAT at 20%" price="£40.00" />
            <Line mark={<DrawingNumber>{4}</DrawingNumber>} name="Total" price="£240.00" isTotal />
          </ul>
        </div>
        <svg
          viewBox="0 0 56 40"
          aria-hidden="true"
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-accent-primary h-10 w-14 rotate-90 justify-self-center sm:mt-11 sm:rotate-0"
        >
          <path d="M6 20H48M40 12l8 8-8 8" />
        </svg>
        <div className={PAPER_CLASS}>
          <p className="text-text-secondary mb-3 text-sm">Last MOT</p>
          <div className="flex items-center gap-2.5 text-base @max-[12rem]:flex-col @max-[12rem]:items-start">
            <IconTile part="brakes" size="small" />
            <span className="min-w-0 leading-snug font-semibold">Front brake discs worn</span>
          </div>
          <p className="mt-2.5 flex flex-wrap items-center gap-2 text-base">
            <FaultLevelShape level="advisory" className="h-5 w-5" />
            Advisory
          </p>
        </div>
      </div>
    </GuideDrawing>
  );
}
