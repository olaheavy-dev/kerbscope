import type { ReactNode } from "react";
import { placeNotes, placeOf } from "@/components/car3d/place";
import { UnplacedPins } from "@/components/UnplacedPins";
import type { MotDefect } from "@/lib/vehicles/auditClient";
import {
  formatDefectZoneLabel,
  layOutPins,
  nameSideFor,
  partNameOf,
  partSpotFor,
  type NameSide,
  type PictureView,
} from "@/lib/vehicles/defectZones";
import { PICTURE_POINTS } from "@/lib/vehicles/picturePoints";
import {
  HIDDEN_PIN_CLASS,
  SELECTED_PIN_CLASS,
  SEVERITY_PIN_CLASS,
  severityTone,
} from "@/lib/vehicles/severity";

/** Each keeps the name 1.875rem from the middle of the pin, which is what "nameSideFor" checks. */
const NAME_SIDE_CLASS: Record<NameSide, string> = {
  right: "translate-x-[1.875rem] -translate-y-1/2",
  left: "-translate-x-[calc(100%+1.875rem)] -translate-y-1/2",
  below: "-translate-x-1/2 translate-y-[1.875rem]",
  above: "-translate-x-1/2 -translate-y-[calc(100%+1.875rem)]",
};

export type PictureItem = Pick<MotDefect, "severity" | "zone" | "text"> & {
  id: string;
  number?: number;
};

interface DefectPictureProps {
  /** The model key or body shape whose picture is shown. */
  pictureKey: string;
  view?: PictureView;
  heightOverWidth: number;
  defects: readonly PictureItem[];
  selectedId: string | null;
  onSelect: (defectId: string) => void;
  children: ReactNode;
}

/** A picture of the car with a numbered pin on the part each MOT item names. */
export function DefectPicture({
  pictureKey,
  view = "hero",
  heightOverWidth,
  defects,
  selectedId,
  onSelect,
  children,
}: DefectPictureProps) {
  const car = PICTURE_POINTS[pictureKey] ?? PICTURE_POINTS.Hatchback!;
  const items = defects.map((defect, index) => ({
    defect,
    number: defect.number ?? index + 1,
    part: partSpotFor(view, car, defect.zone, defect.text),
  }));
  const placed = items.flatMap(({ part, ...item }) => (part ? [{ ...item, part }] : []));
  const unplaced = items.filter(({ part }) => part === null);
  const pins = layOutPins(
    placed.map(({ part }) => part),
    heightOverWidth,
  );
  const notes = placeNotes(
    placed.map(({ defect, number }) => ({
      number,
      zone: defect.zone,
      label: defect.text,
      place: placeOf(defect.zone, defect.text),
    })),
    view === "hero"
      ? "Those pins are on the side, or at the end, that you can see best."
      : "Those pins are on the nearside, or at the front.",
  );
  if (placed.some(({ part }) => part.hidden)) {
    notes.push("A dashed pin marks a part the car hides in this picture.");
  }

  const chosen = placed.findIndex(({ defect }) => defect.id === selectedId);
  const chosenPin = pins[chosen];
  const chosenName = placed[chosen]
    ? partNameOf(placed[chosen].defect.zone, placed[chosen].defect.text)
    : "";
  const others = pins.filter((_, index) => index !== chosen);
  const nameSide = chosenPin && nameSideFor(chosenName, chosenPin, others, heightOverWidth);

  const nameOf = (defect: PictureItem, number: number) =>
    `Inspect MOT defect ${number}, ${defect.severity.toLowerCase()}: ${defect.text}`;

  return (
    <>
      <div className="relative">
        {children}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="text-text-primary pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        >
          {placed.map(({ defect, part }, index) => (
            <line
              key={defect.id}
              x1={part.x}
              y1={part.y}
              x2={pins[index]!.x}
              y2={pins[index]!.y}
              stroke="currentColor"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {placed.map(({ defect, part }) => (
          <span
            key={defect.id}
            aria-hidden="true"
            style={{ left: `${part.x}%`, top: `${part.y}%` }}
            className="border-bg-primary bg-text-primary pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
          />
        ))}
        {placed.map((item, index) => {
          const isSelected = selectedId === item.defect.id;
          const pin = pins[index]!;
          return (
            <button
              key={item.defect.id}
              type="button"
              onClick={() => onSelect(item.defect.id)}
              aria-pressed={isSelected}
              aria-label={`${nameOf(item.defect, item.number)}${item.part.hidden ? ", hidden in this picture" : ""}`}
              title={`${item.defect.severity}, ${formatDefectZoneLabel(item.defect.zone)}: ${item.defect.text}`}
              data-hidden={item.part.hidden}
              style={{ left: `${pin.x.toFixed(1)}%`, top: `${pin.y.toFixed(1)}%` }}
              className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 text-sm font-bold shadow-lg transition-transform data-[hidden=true]:border-dashed motion-reduce:transform-none motion-reduce:transition-none ${
                SEVERITY_PIN_CLASS[severityTone(item.defect.severity)]
              } ${
                isSelected
                  ? `${SELECTED_PIN_CLASS} scale-110`
                  : `data-[hidden=true]:bg-bg-primary data-[hidden=true]:text-text-primary hover:scale-105 ${HIDDEN_PIN_CLASS[severityTone(item.defect.severity)]}`
              }`}
            >
              {item.number}
            </button>
          );
        })}
        {chosenPin && nameSide ? (
          // The pin's own label says the part and the fault, so a screen reader skips this copy.
          <span
            aria-hidden="true"
            data-testid="chosen-part"
            style={{
              left: `${chosenPin.x.toFixed(1)}%`,
              top: `${chosenPin.y.toFixed(1)}%`,
            }}
            className={`bg-text-primary text-bg-primary pointer-events-none absolute rounded-sm px-2 py-0.5 text-sm font-semibold whitespace-nowrap ${NAME_SIDE_CLASS[nameSide]}`}
          >
            {chosenName}
          </span>
        ) : null}
      </div>
      <UnplacedPins
        title={view === "hero" ? "Not placed on the picture" : "Not part of this drawing"}
        items={unplaced.map(({ defect, number }) => ({
          id: defect.id,
          number,
          severity: defect.severity,
          name: nameOf(defect, number),
        }))}
        selectedId={selectedId}
        onSelect={onSelect}
      />
      {notes.length > 0 ? (
        <p className="text-text-secondary relative z-10 mt-3 text-center text-xs">
          {notes.join(" ")}
        </p>
      ) : null}
    </>
  );
}
