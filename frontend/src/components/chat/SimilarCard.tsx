import type { ComponentType, ReactNode } from "react";

import {
  CARD_CLASS,
  LINK_CLASS,
  PANEL_CLASS,
  SEVERITY_TILE_CLASS,
} from "@/components/chat/ChatCards";
import { ViewingChecklist } from "@/components/chat/ViewingChecklist";
import { DetailsDialog } from "@/components/DetailsDialog";
import { SEVERITY_TEXT_CLASS } from "@/components/FaultCards";
import {
  CarsIcon,
  ChecklistIcon,
  ChevronDownIcon,
  GaugeIcon,
  LinkOutIcon,
  NotKnownIcon,
  RecordIcon,
  TrendIcon,
  WrenchIcon,
} from "@/components/Icons";
import { IconTile } from "@/components/IconTile";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import { carName } from "@/lib/vehicles/carName";
import { FAILED_PART_ICONS } from "@/lib/vehicles/carParts";
import {
  basedOn,
  failedHeadline,
  mileageForAge,
  modelName,
  OPEN_DATA_URL,
  OPEN_LICENCE_URL,
  PART_NAMES,
  partsOnLastMot,
  percent,
  readySimilarCars,
  type ReadySimilarCars,
  share,
  wholeName,
  whyNoComparison,
  yearsOld,
} from "@/lib/vehicles/similarCars";

type Icon = ComponentType<{ className?: string }>;

const HEADING_CLASS = "text-text-primary text-lg leading-snug font-bold text-balance";
const NOTE_CLASS = "text-text-secondary text-base leading-snug";
/** The large window has the rest. */
const MOST_PARTS = 3;

const count = (value: number) => value.toLocaleString("en-GB");

/** What cars of this make, model and age failed their MOT on, from DVSA's open results. No AI takes part. */
export function SimilarCard({ audit, number }: { audit: VehicleAuditResponse; number: number }) {
  const { vehicle } = audit;
  const similar = readySimilarCars(audit.similarCars);
  const [missing, why] = whyNoComparison(audit.similarCars);
  const checklist = (
    <DetailsDialog
      title="Viewing checklist"
      label="Viewing checklist"
      Icon={ChecklistIcon}
      isQuiet={similar !== null}
    >
      <p className="text-text-secondary text-base">
        {carName(vehicle)}, {vehicle.registrationNumber}
      </p>
      <ViewingChecklist audit={audit} isTitled={false} />
    </DetailsDialog>
  );

  return (
    <article
      aria-label={`Similar cars for ${vehicle.registrationNumber}${number > 1 ? ` ${number}` : ""}`}
      className={`${CARD_CLASS} sm:gap-6`}
    >
      {similar ? (
        <>
          <header className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
            <IconTile Icon={CarsIcon} />
            <div className="min-w-0">
              <h2 className="text-text-primary text-xl leading-tight font-bold tracking-tight text-balance break-words sm:text-2xl">
                Cars like this {modelName(similar)}
              </h2>
              <p className={`${NOTE_CLASS} mt-1`}>{basedOn(similar)}</p>
            </div>
          </header>
          <section className={`rounded-md p-4 sm:p-6 ${PANEL_CLASS.neutral}`}>
            <h3 className="text-text-primary mb-3 text-xl leading-tight font-bold sm:text-2xl">
              {failedHeadline(similar.failed, similar.tests)}
            </h3>
            <FailedBars similar={similar} track="bg-bg-secondary" />
          </section>
          <div className="grid gap-6 md:grid-cols-2 md:gap-8">
            <section>
              <h3 className={`${HEADING_CLASS} mb-3`}>What they failed on most</h3>
              <Parts audit={audit} similar={similar} most={MOST_PARTS} />
            </section>
            <Mileage audit={audit} similar={similar} />
          </div>
          <p className={`${NOTE_CLASS} border-border-primary border-t pt-4`}>
            This is about similar cars. It does not say that this car has these faults.
          </p>
          <div className="grid gap-2.5 *:justify-center sm:flex sm:flex-wrap">
            <DetailsDialog title={`Cars like this ${modelName(similar)}`}>
              <Details audit={audit} similar={similar} />
            </DetailsDialog>
            {checklist}
          </div>
        </>
      ) : (
        <>
          <div
            className={`grid grid-cols-[auto_minmax(0,1fr)] gap-4 rounded-md p-4 sm:p-6 ${PANEL_CLASS.neutral}`}
          >
            <span className="bg-bg-secondary text-text-secondary grid h-12 w-12 place-items-center rounded-full">
              <NotKnownIcon className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h2 className="text-text-primary text-xl leading-tight font-bold tracking-tight text-balance sm:text-2xl">
                {missing}
              </h2>
              <p className="text-text-primary mt-1.5 text-base leading-relaxed">{why}</p>
            </div>
          </div>
          <p className="text-text-secondary text-base">You can still use the viewing checklist.</p>
          <div>{checklist}</div>
        </>
      )}
    </article>
  );
}

/** Every bar on the card starts at zero and ends at a hundred, so a longer bar is always a larger share. */
function Bar({ value, track, isOwn = true }: { value: number; track: string; isOwn?: boolean }) {
  return (
    <div aria-hidden="true" data-bar className={`mt-1.5 h-2.5 rounded-full ${track}`}>
      <div
        className={`h-full min-w-1 rounded-full ${isOwn ? "bg-accent-primary" : "bg-border-secondary"}`}
        style={{ width: `${value}%` }}
      />
    </div>
  );
}

function FailedBars({ similar, track }: { similar: ReadySimilarCars; track: string }) {
  const age = yearsOld(similar.age);
  const bars = [
    { name: modelName(similar), failed: similar.failed, tests: similar.tests, isOwn: true },
    { name: "All cars", failed: similar.allFailed, tests: similar.allTests, isOwn: false },
  ];
  return (
    <ul aria-label="Failed their MOT first time" className="flex flex-col gap-3">
      {bars.map(({ name, failed, tests, isOwn }) => (
        <li key={name}>
          <p className="text-text-primary flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-base leading-snug">
            <span className="min-w-0 break-words">
              {name}, {age}
            </span>
            <b>{percent(failed, tests)}</b>
          </p>
          <Bar value={share(failed, tests)} track={track} isOwn={isOwn} />
        </li>
      ))}
    </ul>
  );
}

function Parts({
  audit,
  similar,
  most,
}: {
  audit: VehicleAuditResponse;
  similar: ReadySimilarCars;
  most?: number;
}) {
  const own = partsOnLastMot(audit);
  if (similar.parts.length === 0) {
    return <p className={NOTE_CLASS}>The results do not name a part.</p>;
  }
  return (
    <ul aria-label="Parts they failed on" className="flex flex-col gap-4">
      {similar.parts.slice(0, most).map(({ part, failed }) => {
        return (
          <li key={part} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
            <IconTile part={FAILED_PART_ICONS[part] ?? "other"} />
            <div className="min-w-0">
              <p className="text-text-primary flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-base leading-snug font-bold">
                <span className="min-w-0 break-words">{PART_NAMES[part] ?? "Other parts"}</span>
                <span className="shrink-0">{percent(failed, similar.tests)}</span>
              </p>
              <Bar value={share(failed, similar.tests)} track="bg-bg-tertiary" />
              {own.has(part) ? (
                <p
                  className={`mt-2 inline-block rounded-md px-2.5 py-0.5 text-sm font-semibold ${SEVERITY_TILE_CLASS.warning} ${SEVERITY_TEXT_CLASS.warning}`}
                >
                  Also on this car&apos;s last MOT
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** The middle half of these cars as a band, with this car on the same scale. */
function Mileage({
  audit,
  similar,
  isPanel = false,
}: {
  audit: VehicleAuditResponse;
  similar: ReadySimilarCars;
  isPanel?: boolean;
}) {
  const { heading, sentence, low, high, own } = mileageForAge(audit, similar);
  const least = Math.min(low, own ?? low);
  const most = Math.max(high, own ?? high);
  const room = (most - least) * 0.4;
  const shareOf = (miles: number) => (miles - least + room) / (most - least + room * 2);
  const at = (miles: number) => `${shareOf(miles) * 100}%`;
  const lowShare = shareOf(low);
  const highShare = shareOf(high);
  const strip = (
    <>
      <div aria-hidden="true" className={`relative text-sm ${own === null ? "" : "pt-12"}`}>
        {own === null ? null : (
          <p
            className="absolute top-0 -translate-x-1/2 text-center leading-tight whitespace-nowrap"
            style={{ left: at(own) }}
          >
            <b className="text-text-primary block text-base">{count(own)}</b>
            <span className="text-text-secondary">this car</span>
          </p>
        )}
        <div className="bg-bg-tertiary relative h-3.5 rounded-full">
          <span
            className="border-accent-primary bg-accent-soft absolute inset-y-0 rounded-full border-2"
            style={{ left: at(low), right: `calc(100% - ${at(high)})` }}
          />
          {own === null ? null : (
            <span
              className="bg-text-primary absolute -inset-y-1.5 w-1.5 -translate-x-1/2 rounded-full"
              style={{ left: at(own) }}
            />
          )}
        </div>
        {/* Proportional spacers keep both labels aligned with the band endpoints and inside the card at 200% text. */}
        <div className="text-text-secondary mt-1.5 flex items-baseline">
          <span style={{ flexGrow: lowShare, flexBasis: 0 }} className="min-w-0" />
          <span className="shrink-0 pr-2">{count(low)}</span>
          <span
            style={{ flexGrow: Math.max(0, highShare - lowShare), flexBasis: 0 }}
            className="min-w-0"
          />
          <span className="shrink-0">{count(high)}</span>
          <span
            style={{ flexGrow: Math.max(0, 1 - highShare), flexBasis: 0 }}
            className="min-w-0"
          />
        </div>
      </div>
      <p className={`${NOTE_CLASS} mt-2`}>
        {own === null ? null : <span className="sr-only">This car had {count(own)} miles. </span>}
        {sentence}
      </p>
    </>
  );
  if (isPanel) {
    return (
      <Panel Icon={GaugeIcon} title={heading}>
        {strip}
      </Panel>
    );
  }
  return (
    <section>
      <h3 className={`${HEADING_CLASS} mb-3`}>{heading}</h3>
      {strip}
    </section>
  );
}

function Panel({ Icon, title, children }: { Icon: Icon; title: string; children: ReactNode }) {
  return (
    <section className="border-border-primary bg-bg-secondary flex min-w-0 flex-col gap-4 rounded-lg border p-4 sm:p-6">
      <h3 className={`${HEADING_CLASS} grid grid-cols-[auto_minmax(0,1fr)] gap-2.5`}>
        <Icon className="mt-0.5 h-5 w-5" />
        {title}
      </h3>
      <div>{children}</div>
    </section>
  );
}

function Details({ audit, similar }: { audit: VehicleAuditResponse; similar: ReadySimilarCars }) {
  const { vehicle } = audit;
  return (
    <div className="grid items-start gap-4 min-[900px]:grid-cols-2 min-[900px]:gap-6">
      <div className="flex min-w-0 flex-col gap-4 min-[900px]:gap-6">
        <Panel Icon={CarsIcon} title={failedHeadline(similar.failed, similar.tests)}>
          <FailedBars similar={similar} track="bg-bg-tertiary" />
        </Panel>
        <Panel Icon={WrenchIcon} title="What they failed on">
          <Parts audit={audit} similar={similar} />
          <p className={`${NOTE_CLASS} mt-4`}>A car can fail on more than one part.</p>
        </Panel>
      </div>
      <div className="flex min-w-0 flex-col gap-4 min-[900px]:gap-6">
        {similar.byAge.length > 1 ? (
          <Panel Icon={TrendIcon} title="How it changes with age">
            <ByAge similar={similar} />
          </Panel>
        ) : null}
        <Mileage audit={audit} similar={similar} isPanel />
        <section className="border-border-primary bg-bg-secondary flex min-w-0 flex-col gap-1 rounded-lg border p-4 sm:p-6">
          <details className="group">
            <summary className="-my-1.5 flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
              <h3 className={`${HEADING_CLASS} grid grid-cols-[auto_minmax(0,1fr)] gap-2.5`}>
                <RecordIcon className="mt-0.5 h-5 w-5" />
                How we count
              </h3>
              <ChevronDownIcon className="text-text-secondary h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div className="text-text-primary flex flex-col gap-3 py-3 text-base leading-relaxed">
              <p>
                We count the full MOT tests of cars and small vans (class 4) with the same make,
                model and age as this {wholeName(vehicle.make, similar)}, with every engine and
                trim. The tests are from England, Scotland and Wales.
              </p>
              <p>
                The age is this car&apos;s age at{" "}
                {hasUnreadNewerMot(audit) ? "the last MOT we could read" : "its last MOT"}. A car
                that failed and was repaired within an hour counts as failed first time. We leave
                out retests. The parts are DVSA&apos;s own groups, but we count exhausts and drive
                shafts apart from the body.
              </p>
              {similar.model === "TRANSIT" ? (
                <p>
                  Some Transit Customs may be in these figures, because older records may call them
                  only “Transit”.
                </p>
              ) : null}
              <p>We show nothing when there were fewer than 500 tests.</p>
            </div>
          </details>
          <p className="text-text-secondary mt-1 text-base leading-relaxed">
            Source: DVSA, anonymised MOT results {similar.year}, under the Open Government Licence
            v3.0.
          </p>
          <p className="flex flex-wrap gap-x-5">
            <SourceLink href={OPEN_DATA_URL}>DVSA&apos;s results</SourceLink>
            <SourceLink href={OPEN_LICENCE_URL}>The licence</SourceLink>
          </p>
        </section>
      </div>
    </div>
  );
}

const SourceLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
    {children}
    <LinkOutIcon />
  </a>
);

/** As narrow as the panel on a phone, so its numbers can be read there. */
const WIDTH = 340;
const LEFT = 42;
const RIGHT = 326;
const TOP = 34;
const BOTTOM = 184;

function ByAge({ similar }: { similar: ReadySimilarCars }) {
  const { byAge, age } = similar;
  const first = byAge[0]!.age;
  const last = byAge.at(-1)!.age;
  const points = byAge.map((point) => ({
    ...point,
    own: share(point.failed, point.tests),
    all: share(point.allFailed, point.allTests),
  }));
  const top = Math.ceil(Math.max(...points.map(({ own, all }) => Math.max(own, all))) / 20) * 20;
  const x = (at: number) => LEFT + ((at - first) / (last - first)) * (RIGHT - LEFT);
  const y = (value: number) => BOTTOM - (value / top) * (BOTTOM - TOP);
  /** The line breaks where an age has too few tests, so it never shows what nobody counted. */
  const line = (key: "own" | "all") =>
    points
      .map(
        (point, index) =>
          `${points[index - 1]?.age === point.age - 1 ? "L" : "M"}${x(point.age).toFixed(1)} ${y(point[key]).toFixed(1)}`,
      )
      .join("");
  const step = Math.max(1, Math.ceil((last - first) / 5));
  const now = points.find((point) => point.age === age);
  const next = points.find((point) => point.age === age + 1);
  const nowX = now ? x(now.age) : 0;
  const lines = Array.from({ length: top / 20 + 1 }, (_, index) => index * 20);
  const name = modelName(similar);

  return (
    <>
      <svg
        viewBox={`0 0 ${WIDTH} 224`}
        role="img"
        aria-label={`Failed their MOT first time, by age. ${points.map((point) => `At ${point.age}: ${name} ${percent(point.failed, point.tests)}, all cars ${percent(point.allFailed, point.allTests)}`).join(". ")}.`}
        className="fill-text-secondary h-auto w-full max-w-md text-[14px]"
      >
        {lines.map((value) => (
          <g key={value}>
            <line
              x1={LEFT}
              x2={RIGHT}
              y1={y(value)}
              y2={y(value)}
              stroke="var(--color-border-primary)"
            />
            <text x={LEFT - 7} y={y(value) + 5} textAnchor="end">
              {value}%
            </text>
          </g>
        ))}
        {points
          .filter((point) => (point.age - first) % step === 0)
          .map((point) => (
            <text key={point.age} x={x(point.age)} y={BOTTOM + 19} textAnchor="middle">
              {point.age}
            </text>
          ))}
        <text x={(LEFT + RIGHT) / 2} y={BOTTOM + 37} textAnchor="middle">
          Age in years
        </text>
        {(["all", "own"] as const).map((key) => (
          <path
            key={key}
            d={line(key)}
            fill="none"
            stroke={`var(--color-${key === "all" ? "border-secondary" : "accent-primary"})`}
            strokeWidth={3}
            strokeDasharray={key === "all" ? "6 5" : undefined}
            strokeLinejoin="round"
            strokeLinecap={key === "all" ? "butt" : "round"}
          />
        ))}
        {now ? (
          <>
            <circle cx={nowX} cy={y(now.own)} r={6} fill="var(--color-accent-primary)" />
            <text
              // The line climbs to the right, so there is more room above on the left.
              x={nowX + (nowX < 140 ? -6 : 8)}
              y={y(Math.max(now.own, now.all)) - 18}
              textAnchor={nowX < 140 ? "start" : "end"}
              className="fill-text-primary text-[16px] font-bold"
              stroke="var(--color-bg-secondary)"
              strokeWidth={5}
              paintOrder="stroke"
            >
              Age {now.age}: {percent(now.failed, now.tests)}
            </text>
          </>
        ) : null}
      </svg>
      <ul className="text-text-primary mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="border-accent-primary w-5 border-t-3" />
          {name}
        </li>
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="border-border-secondary w-5 border-t-3 border-dashed"
          />
          All cars
        </li>
      </ul>
      {next ? (
        <p className={`${NOTE_CLASS} mt-3`}>
          At {next.age} years old, {percent(next.failed, next.tests)} of these cars failed their MOT
          first time.
        </p>
      ) : null}
    </>
  );
}
