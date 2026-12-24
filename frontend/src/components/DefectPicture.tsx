import type { ReactNode } from "react";
import { placeNotes, placeOf } from "@/components/car3d/place";
import type { FlattenedDefect } from "@/components/VehicleShowroomStage";
import {
  formatDefectZoneLabel,
  layOutPins,
  partSpotFor,
  type PictureView,
} from "@/lib/vehicles/defectZones";
import { PICTURE_POINTS } from "@/lib/vehicles/picturePoints";
import {
  HIDDEN_PIN_CLASS,
  SELECTED_PIN_CLASS,
  SEVERITY_PIN_CLASS,
  severityTone,
} from "@/lib/vehicles/severity";

interface DefectPictureProps {
  /** The model key or body shape whose picture is shown. */
  pictureKey: string;
  view?: PictureView;
  heightOverWidth: number;
  defects: readonly FlattenedDefect[];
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
    number: index + 1,
    part: partSpotFor(view, car, defect.zone, defect.text),
  }));
  const placed = items.flatMap(({ part, ...item }) => (part ? [{ ...item, part }] : []));
  const unplaced = items.filter(({ part }) => part === null);
  const pins = layOutPins(
    placed.map(({ part }) => part),
    heightOverWidth,
  );
  const notes = placeNotes(
    items.map(({ defect, part }) => ({
      zone: part ? defect.zone : "general",
      label: part ? defect.text : "",
      place: placeOf(defect.zone, defect.text),
    })),
    view === "hero"
      ? "Those pins are on the side, or at the end, that you can see best."
      : "Those pins are on the nearside, or at the front.",
  );
  if (placed.some(({ part }) => part.hidden)) {
    notes.push("A dashed pin marks a part the car hides in this picture.");
  }

  const button = ({ defect, number }: { defect: FlattenedDefect; number: number }) => {
    const isSelected = selectedId === defect.id;
    return {
      type: "button" as const,
      onClick: () => onSelect(defect.id),
      "aria-pressed": isSelected,
      "aria-label": `Inspect MOT defect ${number}, ${defect.severity.toLowerCase()}: ${defect.text}`,
      title: `${defect.severity}, ${formatDefectZoneLabel(defect.zone)}: ${defect.text}`,
    };
  };
  const look = (severity: string, isSelected: boolean) =>
    `flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 font-mono text-xs font-bold shadow-lg transition-transform motion-reduce:transform-none motion-reduce:transition-none ${
      SEVERITY_PIN_CLASS[severityTone(severity)]
    } ${isSelected ? `${SELECTED_PIN_CLASS} scale-110` : "hover:scale-105"}`;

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
              {...button(item)}
              data-hidden={item.part.hidden}
              style={{ left: `${pin.x.toFixed(1)}%`, top: `${pin.y.toFixed(1)}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 data-[hidden=true]:border-dashed ${look(item.defect.severity, isSelected)} ${
                isSelected
                  ? ""
                  : `data-[hidden=true]:bg-bg-primary data-[hidden=true]:text-text-primary ${HIDDEN_PIN_CLASS[severityTone(item.defect.severity)]}`
              }`}
            >
              {item.number}
            </button>
          );
        })}
      </div>
      {unplaced.length > 0 ? (
        <div
          role="group"
          aria-label="Items not on the picture"
          className="text-text-secondary relative z-10 mt-4 flex flex-wrap items-center justify-center gap-2 text-sm"
        >
          <span>
            {view === "hero" ? "No single place on the car:" : "Not part of this drawing:"}
          </span>
          {unplaced.map((item) => (
            <button
              key={item.defect.id}
              {...button(item)}
              className={look(item.defect.severity, selectedId === item.defect.id)}
            >
              {item.number}
            </button>
          ))}
        </div>
      ) : null}
      {notes.length > 0 ? (
        <p className="text-text-secondary relative z-10 mt-3 text-center text-xs">
          {notes.join(" ")}
        </p>
      ) : null}
    </>
  );
}
