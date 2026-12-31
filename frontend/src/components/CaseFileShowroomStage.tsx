"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Car3dView } from "@/components/car3d/Car3dView";
import { coatFor } from "@/components/car3d/paint";
import { ChevronDownIcon } from "@/components/Icons";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { carName } from "@/lib/vehicles/carName";
import { DefectPicture } from "@/components/DefectPicture";
import { PaintedCar, usePaintWords } from "@/components/PaintedCar";
import type { Fault } from "@/lib/vehicles/faults";
import { pictureWords } from "@/lib/vehicles/pictureWords";
import {
  resolveVehicleVisual,
  VEHICLE_ARCHETYPE_PICTURES,
  VEHICLE_ARCHETYPES,
  type ResolvedVehicleVisual,
  type VehicleArchetype,
} from "@/lib/vehicles/vehicleAssets";

export { VEHICLE_ARCHETYPES, type VehicleArchetype };

function CarPicture({
  archetype,
  detectedVisual,
  vehicleTitle,
  dvlaColour,
  onUnpainted,
}: {
  archetype: VehicleArchetype;
  detectedVisual: ResolvedVehicleVisual;
  vehicleTitle: string;
  dvlaColour: string;
  onUnpainted: (src: string) => void;
}) {
  const useExactModel = detectedVisual.isExactModel && archetype === detectedVisual.archetype;
  const { image, paintArea } = useExactModel
    ? detectedVisual
    : VEHICLE_ARCHETYPE_PICTURES[archetype];
  const visualLabel = useExactModel ? detectedVisual.label : archetype;
  return (
    <PaintedCar
      picture={image}
      paintArea={paintArea.src}
      coat={coatFor(dvlaColour, archetype)}
      onUnpainted={onUnpainted}
      alt={`Picture of a ${visualLabel}, standing in for the ${vehicleTitle}`}
      priority
      data-testid="stage-visual-hero-cutout"
      data-archetype={archetype}
      data-model-key={useExactModel ? (detectedVisual.modelKey ?? "generic") : "generic"}
      className="drop-shadow-2xl"
    />
  );
}

interface CaseFileShowroomStageProps {
  id?: string;
  audit: VehicleAuditResponse;
  /** Each pin keeps its number from the full list. */
  faults: readonly Fault[];
  selectedDefectId: string | null;
  initial3d?: boolean;
  /** In the chat window, keep the car in view when switching pins. */
  onSelectIn3d?: (defectId: string) => void;
  onSelectDefect: (defectId: string) => void;
}

export function CaseFileShowroomStage({
  id,
  audit,
  faults,
  selectedDefectId,
  onSelectDefect,
  initial3d = false,
  onSelectIn3d,
}: CaseFileShowroomStageProps) {
  const { vehicle } = audit;
  const detectedVisual = resolveVehicleVisual(vehicle.make, vehicle.model, vehicle.bodyArchetype);
  const [archetype, setArchetype] = useState<VehicleArchetype>(detectedVisual.archetype);
  const [shows3d, setShows3d] = useState(initial3d);
  const stage = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [showingFallback, setShowingFallback] = useState(false);
  // The 3D view mounts this picture only while it cannot draw the car.
  const fallbackPicture = useCallback((picture: HTMLDivElement | null) => {
    if (!picture) return;
    if (toggle.current === document.activeElement) stage.current?.focus({ preventScroll: true });
    setShowingFallback(true);
    return () => setShowingFallback(false);
  }, []);
  const isShapeUnknown = ["", "unknown"].includes(vehicle.bodyArchetype.trim().toLowerCase());
  // A known model or shape needs no choice from the person.
  const isShapeGuessed = isShapeUnknown && !detectedVisual.isExactModel;

  const selected = faults.find((fault) => fault.id === selectedDefectId);
  const items3d = useMemo(
    () =>
      faults.map(({ id, number, severity, text, zone, part }) => ({
        id,
        number,
        zone: part === "other" ? "general" : zone,
        label: text,
        severity,
      })),
    [faults],
  );
  const exactModelKey =
    detectedVisual.isExactModel && archetype === detectedVisual.archetype
      ? detectedVisual.modelKey
      : null;
  const { image: shownImage } = exactModelKey
    ? detectedVisual
    : VEHICLE_ARCHETYPE_PICTURES[archetype];
  const { onUnpainted, paintWords } = usePaintWords(shownImage.src);

  const vehicleTitle = carName(vehicle);

  const pictureCaption = (
    <p
      data-testid="vehicle-illustration-caption"
      className="text-text-secondary relative z-10 text-center text-xs"
    >
      {paintWords(pictureWords(vehicle.colour))}
    </p>
  );

  const pictureWithPins = (
    <DefectPicture
      pictureKey={exactModelKey ?? archetype}
      heightOverWidth={shownImage.height / shownImage.width}
      defects={faults}
      selectedId={selectedDefectId}
      onSelect={onSelectDefect}
    >
      <CarPicture
        archetype={archetype}
        detectedVisual={detectedVisual}
        vehicleTitle={vehicleTitle}
        dvlaColour={vehicle.colour}
        onUnpainted={onUnpainted}
      />
    </DefectPicture>
  );

  return (
    <section
      ref={stage}
      id={id}
      // The window's list moves the focus here.
      tabIndex={-1}
      aria-label="The car"
      className="border-border-primary bg-stage-bg scroll-mt-4 overflow-hidden rounded-lg border"
    >
      {/* The picture or the 3D car, with nothing over it. */}
      <div className="relative flex min-h-[260px] flex-col items-center justify-center gap-4 px-4 py-6 sm:min-h-[320px]">
        <div className={`relative w-full ${shows3d ? "max-w-[860px]" : "max-w-[600px]"}`}>
          {shows3d ? (
            <>
              {onSelectIn3d && selected ? (
                <p role="status" className="text-text-primary text-center text-sm font-bold">
                  MOT item {selected.number}. {selected.name}
                </p>
              ) : null}
              <Car3dView
                archetype={archetype}
                shapeSource={
                  archetype !== detectedVisual.archetype
                    ? "chosen"
                    : isShapeUnknown
                      ? "unknown"
                      : "record"
                }
                dvlaColour={vehicle.colour}
                items={items3d}
                selectedId={selectedDefectId}
                onSelect={onSelectIn3d ?? onSelectDefect}
                picture={
                  <div
                    ref={fallbackPicture}
                    className="relative mx-auto flex max-w-[600px] flex-col gap-4"
                  >
                    {pictureWithPins}
                    {pictureCaption}
                  </div>
                }
              />
            </>
          ) : (
            pictureWithPins
          )}
        </div>
        {!shows3d ? pictureCaption : null}
        {!showingFallback && (
          <button
            ref={toggle}
            type="button"
            onClick={() => setShows3d((current) => !current)}
            className="border-border-primary bg-bg-secondary text-text-primary hover:border-border-secondary min-h-11 cursor-pointer rounded-full border px-4 text-xs font-semibold"
          >
            {shows3d ? "Show the picture" : "View in 3D"}
          </button>
        )}
      </div>

      {isShapeGuessed ? (
        <div className="border-border-primary bg-bg-secondary border-t px-4 py-3">
          <details className="group">
            <summary className="text-text-secondary hover:text-text-primary flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold">
              <span>Wrong body shape? Change it</span>
              <ChevronDownIcon className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div
              role="group"
              aria-label="Body shape"
              className="flex flex-wrap items-center gap-1.5"
            >
              {VEHICLE_ARCHETYPES.map((item) => {
                const active = archetype === item;
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setArchetype(item)}
                    className={`min-h-11 cursor-pointer rounded-full border px-3.5 text-sm font-semibold ${
                      active
                        ? "border-accent-primary bg-accent-soft text-accent-primary"
                        : "border-border-primary bg-bg-tertiary text-text-secondary hover:border-border-secondary hover:text-text-primary"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </details>
        </div>
      ) : null}
    </section>
  );
}
