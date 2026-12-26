"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { CaseFileFrame } from "@/components/CaseFileFrame";
import { CompareForm } from "@/components/CompareForm";
import { NotKnownIcon, ShieldAlertIcon, ShieldCheckIcon } from "@/components/Icons";
import { NumberPlate } from "@/components/NumberPlate";
import { sourceNote } from "@/components/OtherChecks";
import { OTHER_ACTION_CLASS } from "@/components/Recovery";
import { ANSWER_CLASS, ItemList, StatusLabel } from "@/components/ReportCardView";
import { type CompareCell, compareChecks, shortNames } from "@/lib/compare/checks";
import { howTheyDiffer } from "@/lib/compare/difference";
import { type CarPair, useCarPair } from "@/lib/compare/pair";
import { fetchSamplePlates, type VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { ANSWER_ICON_CLASS, buyerAnswer } from "@/lib/vehicles/buyerAnswer";
import { carName } from "@/lib/vehicles/carName";
import { plainPlate } from "@/lib/vehicles/plate";
import { sellerQuestions } from "@/lib/vehicles/sellerQuestions";
import { resolveVehicleVisual } from "@/lib/vehicles/vehicleAssets";

/** Two cars side by side. Both come from this tab's memory, never from the address. */
export function ComparePage() {
  const pair = useCarPair();
  // Keeps the pair that is being changed, so a new pair closes the form.
  const [changing, setChanging] = useState<CarPair | null>(null);
  const isChanging = pair !== null && changing === pair;
  const [samplePlates, setSamplePlates] = useState<string[]>([]);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const needsForm = !pair || isChanging;
  useEffect(() => {
    if (!needsForm) return;
    const controller = new AbortController();
    void fetchSamplePlates(controller.signal).then((plates) => {
      if (plates && !controller.signal.aborted) setSamplePlates(plates);
    });
    return () => controller.abort();
  }, [needsForm]);

  return (
    <CaseFileFrame back={{ href: "/", label: "Back to chat" }}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1
          ref={titleRef}
          tabIndex={-1}
          className="text-text-primary text-3xl font-extrabold tracking-tight outline-none sm:text-4xl"
        >
          Compare two cars
        </h1>
        {pair ? (
          <button
            type="button"
            aria-expanded={isChanging}
            onClick={() => setChanging(isChanging ? null : pair)}
            className={`${OTHER_ACTION_CLASS} cursor-pointer`}
          >
            Change a car
          </button>
        ) : null}
      </div>
      {needsForm ? (
        <section
          aria-label="Choose the cars"
          className="border-border-primary bg-bg-secondary rounded-lg border p-4.5 sm:p-7"
        >
          <CompareForm
            current={pair}
            samplePlates={samplePlates}
            startsFocused={isChanging}
            // The form goes away, so the focus needs a place that stays.
            onCompared={() => titleRef.current?.focus()}
          />
        </section>
      ) : null}
      {pair ? (
        <>
          <section aria-labelledby="how-they-differ" className="max-w-4xl">
            <h2 id="how-they-differ" className="text-accent-primary text-base font-bold">
              How they differ
            </h2>
            <p className="text-text-primary mt-1 text-lg leading-snug font-semibold break-words sm:text-[1.375rem]">
              {howTheyDiffer(pair)}
            </p>
          </section>
          <Comparison pair={pair} />
        </>
      ) : null}
    </CaseFileFrame>
  );
}

/** Two columns on every phone, and one when the letters are very large. */
const COLUMNS_CLASS = "grid gap-x-3.5 gap-y-3 @min-[17rem]:grid-cols-2 sm:gap-x-8";
const HEADING_CLASS = "text-text-primary text-[1.0625rem] leading-snug font-bold";

function Comparison({ pair }: { pair: CarPair }) {
  const names = shortNames(pair);
  return (
    <article
      aria-label="Two cars side by side"
      className="border-border-primary bg-bg-secondary flex flex-col gap-6 rounded-lg border p-3.5 sm:p-7"
    >
      <div>
        <div className="@container pb-5 min-[900px]:pl-48">
          <div className={COLUMNS_CLASS}>
            {pair.map((audit) => (
              <CarColumn key={audit.vehicle.registrationNumber} audit={audit} />
            ))}
          </div>
        </div>
        {compareChecks(pair).map((row) => (
          <section
            key={row.title}
            aria-label={row.title}
            className="border-border-primary text-text-secondary border-t py-4 text-base leading-normal min-[900px]:flex"
          >
            <h3 className={`${HEADING_CLASS} mb-1.5 min-[900px]:w-48 min-[900px]:shrink-0`}>
              {row.title}
            </h3>
            <div className="@container min-w-0 flex-1">
              {row.both ? (
                <Cell cell={row.both} />
              ) : (
                <div className={COLUMNS_CLASS}>
                  {row.cells.map((cell, index) => (
                    <div key={index} className="min-w-0">
                      {/* The eye has the column. A screen reader, or one long column, needs the name. */}
                      <p className="text-text-primary font-semibold @min-[17rem]:sr-only">
                        {names[index]}
                      </p>
                      <Cell cell={cell} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        ))}
      </div>
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {pair.map((audit, index) => (
          <section key={audit.vehicle.registrationNumber} className="min-w-0">
            <h3 className={HEADING_CLASS}>Ask the seller of the {names[index]}</h3>
            <ul className="text-text-primary mt-2 flex list-disc flex-col gap-2 pl-5 break-words">
              {sellerQuestions(audit).map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <section className="bg-bg-tertiary rounded-lg px-4.5 py-4 text-base">
        <h3 className={`${HEADING_CLASS} flex items-center gap-2`}>
          <NotKnownIcon className="text-text-secondary h-5 w-5 shrink-0" />
          Not checked
        </h3>
        <p className="text-text-secondary mt-1.5">
          Money owed, theft and write-offs, for both cars. See and drive a car, and get a full
          history check, before you pay.
        </p>
      </section>
      <p className="text-text-secondary text-[0.8125rem] leading-normal">
        {sources(pair)} The pictures are illustrations. Contains public sector information licensed
        under the Open Government Licence v3.0.
      </p>
    </article>
  );
}

function Cell({ cell: { status, text, items } }: { cell: CompareCell }) {
  return (
    <>
      {status ? <StatusLabel status={status} /> : null}
      <p className={`break-words ${status ? "mt-1" : ""}`}>{text}</p>
      <ItemList items={items} showNumbers={false} />
    </>
  );
}

/** Two real cars are often read at different times, so each note then says which car it is about. */
function sources(pair: CarPair): string {
  const [first, second] = pair.map((audit) => sourceNote(audit));
  return first === second
    ? first!
    : pair.map((audit) => `${audit.vehicle.registrationNumber}: ${sourceNote(audit)}`).join(" ");
}

function CarColumn({ audit }: { audit: VehicleAuditResponse }) {
  const { vehicle } = audit;
  const { tone, headline } = buyerAnswer(audit);
  const Icon = tone === "clear" ? ShieldCheckIcon : ShieldAlertIcon;
  const { src, width, height } = resolveVehicleVisual(
    vehicle.make,
    vehicle.model,
    vehicle.bodyArchetype,
  ).image;
  return (
    <section
      aria-label={carName(vehicle)}
      // Subgrid keeps the two pictures, names and answers in line.
      className="row-span-4 grid min-w-0 grid-rows-subgrid gap-y-2.5"
    >
      <div className="bg-stage-bg flex items-center rounded-lg p-2 sm:p-4">
        <Image
          src={src}
          width={width}
          height={height}
          alt=""
          loading="eager"
          sizes="(min-width: 640px) 420px, 45vw"
          className="mx-auto h-auto w-full max-w-md"
        />
      </div>
      <div>
        <NumberPlate plate={vehicle.registrationNumber} isCompact />
      </div>
      <h2 className="min-w-0 text-lg leading-tight font-bold break-words sm:text-2xl">
        <Link
          href={`/cases/${plainPlate(vehicle.registrationNumber)}`}
          className="text-text-primary inline-flex min-h-11 items-start underline underline-offset-4"
        >
          {carName(vehicle)}
        </Link>
      </h2>
      <div
        className={`flex min-w-0 flex-col gap-1.5 rounded-lg p-3 sm:flex-row sm:gap-3 sm:p-4.5 ${ANSWER_CLASS[tone]}`}
      >
        <Icon className={`h-6 w-6 shrink-0 ${ANSWER_ICON_CLASS[tone]}`} />
        <p className="text-text-primary text-base leading-snug font-bold break-words sm:text-lg">
          {headline}
        </p>
      </div>
    </section>
  );
}
