import { coatFor } from "@/components/car3d/paint";
import { NotKnownIcon, ShieldAlertIcon, ShieldCheckIcon } from "@/components/Icons";
import { NumberPlate } from "@/components/NumberPlate";
import { sourceNote } from "@/components/OtherChecks";
import { PaintedCar } from "@/components/PaintedCar";
import { ANSWER_CLASS, ItemList, StatusLabel } from "@/components/ReportCardView";
import { type CompareCell, compareChecks, shortNames } from "@/lib/compare/checks";
import { differenceLines } from "@/lib/compare/difference";
import type { CarPair } from "@/lib/compare/pair";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { ANSWER_ICON_CLASS, buyerAnswer } from "@/lib/vehicles/buyerAnswer";
import { carName } from "@/lib/vehicles/carName";
import { sellerQuestions } from "@/lib/vehicles/sellerQuestions";
import { resolveVehicleVisual } from "@/lib/vehicles/vehicleAssets";

/** Two columns on every phone, and one when the letters are very large. */
const COLUMNS_CLASS = "grid gap-x-4 gap-y-3 @min-[17rem]:grid-cols-2 sm:gap-x-8";
const CAR_NAME_CLASS =
  "text-text-primary inline-flex min-h-11 items-start underline underline-offset-4";
const HEADING_CLASS = "text-text-primary text-[1.0625rem] leading-snug font-bold text-balance";

/** The answer in a few words, before any detail. */
export function HowTheyDiffer({ pair }: { pair: CarPair }) {
  const { both, each } = differenceLines(pair);
  return (
    <div>
      <h3 className="text-accent-primary text-base font-bold">How they differ</h3>
      <div className="text-text-primary mt-1 flex max-w-[68ch] flex-col gap-1.5 text-lg leading-snug font-semibold break-words">
        {both ? <p>{both}</p> : null}
        {each.length > 0 ? (
          <ul className="flex list-disc flex-col gap-1.5 pl-5">
            {each.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

/** The two pictures, names and answers. `hasSideTitles` leaves room for the titles of `CompareRows`. */
export function CompareCars({
  pair,
  hasSideTitles = false,
  busy = false,
  onOpen,
}: {
  pair: CarPair;
  hasSideTitles?: boolean;
  busy?: boolean;
  /** Shows one car's own result. Without it, the name is only text. */
  onOpen?: (audit: VehicleAuditResponse) => void;
}) {
  return (
    <div className={`@container ${hasSideTitles ? "min-[900px]:pl-48" : ""}`}>
      <div className={COLUMNS_CLASS}>
        {pair.map((audit) => (
          <CarColumn
            key={audit.vehicle.registrationNumber}
            audit={audit}
            busy={busy}
            onOpen={onOpen}
          />
        ))}
      </div>
    </div>
  );
}

/** Every check for both cars, the most serious first. */
export function CompareRows({ pair }: { pair: CarPair }) {
  const names = shortNames(pair);
  return compareChecks(pair).map((row) => (
    <div
      key={row.title}
      data-check={row.title}
      className="border-border-primary text-text-secondary border-t py-4 text-base leading-normal min-[900px]:flex"
    >
      <h3
        className={`${HEADING_CLASS} mb-1.5 min-[900px]:w-48 min-[900px]:shrink-0 min-[900px]:pr-3`}
      >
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
    </div>
  ));
}

/** A question for both sellers stands once. */
export function CompareQuestions({ pair }: { pair: CarPair }) {
  const names = shortNames(pair);
  const [first, second] = [sellerQuestions(pair[0]), sellerQuestions(pair[1])];
  const both = first.filter((question) => second.includes(question));
  const parts = [
    ...[first, second].map((questions, index) => ({
      title: `Ask the seller of the ${names[index]}`,
      questions: questions.filter((question) => !both.includes(question)),
    })),
    { title: "Ask both sellers", questions: both },
  ].filter(({ questions }) => questions.length > 0);
  return (
    <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
      {parts.map(({ title, questions }) => (
        <section key={title} className="min-w-0">
          <h3 className={HEADING_CLASS}>{title}</h3>
          <ul className="text-text-primary mt-2 flex list-disc flex-col gap-2 pl-5 break-words">
            {questions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function CompareLimits({ pair }: { pair: CarPair }) {
  return (
    <>
      <section className="bg-bg-tertiary rounded-lg p-4 text-base">
        <h3 className={`${HEADING_CLASS} flex items-center gap-2`}>
          <NotKnownIcon className="text-text-secondary h-5 w-5 shrink-0" />
          Not checked
        </h3>
        <p className="text-text-secondary mt-1.5 max-w-[68ch]">
          Money owed, theft and write-offs, for both cars. See and drive a car, and get a full
          history check, before you pay.
        </p>
      </section>
      <p className="text-text-secondary max-w-[68ch] text-[0.8125rem] leading-normal">
        {sources(pair)} The pictures are illustrations. Contains public sector information licensed
        under the Open Government Licence v3.0.
      </p>
    </>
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

function CarColumn({
  audit,
  busy,
  onOpen,
}: {
  audit: VehicleAuditResponse;
  busy: boolean;
  onOpen?: (audit: VehicleAuditResponse) => void;
}) {
  const { vehicle } = audit;
  const { tone, headline } = buyerAnswer(audit);
  const Icon = tone === "clear" ? ShieldCheckIcon : ShieldAlertIcon;
  const { image, paintArea, archetype } = resolveVehicleVisual(
    vehicle.make,
    vehicle.model,
    vehicle.bodyArchetype,
  );
  return (
    <section
      aria-label={carName(vehicle)}
      // Subgrid keeps the two pictures, names and answers in line.
      className="row-span-4 grid min-w-0 grid-rows-subgrid gap-y-2.5"
    >
      <div className="bg-stage-bg flex items-center rounded-lg p-2 sm:p-4">
        <PaintedCar
          picture={image}
          paintArea={paintArea.src}
          coat={coatFor(vehicle.colour, archetype)}
          alt=""
          loading="eager"
          sizes="(min-width: 640px) 420px, 45vw"
          className="mx-auto w-full max-w-md"
        />
      </div>
      <div>
        <NumberPlate plate={vehicle.registrationNumber} size="compact" />
      </div>
      <h3 className="min-w-0 text-lg leading-tight font-bold text-balance break-words sm:text-2xl">
        {onOpen ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onOpen(audit)}
            className={`${CAR_NAME_CLASS} cursor-pointer text-left`}
          >
            {carName(vehicle)}
          </button>
        ) : (
          carName(vehicle)
        )}
      </h3>
      <div
        className={`flex min-w-0 flex-col gap-1.5 rounded-lg p-3 sm:flex-row sm:gap-3 sm:p-4 ${ANSWER_CLASS[tone]}`}
      >
        <Icon className={`h-6 w-6 shrink-0 ${ANSWER_ICON_CLASS[tone]}`} />
        <p className="text-text-primary text-base leading-snug font-bold break-words sm:text-lg">
          {headline}
        </p>
      </div>
    </section>
  );
}
