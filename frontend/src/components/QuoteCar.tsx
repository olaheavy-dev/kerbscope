"use client";

import { coatFor } from "@/components/car3d/paint";
import { sourceNote } from "@/components/OtherChecks";
import { PaintedCar, usePaintWords } from "@/components/PaintedCar";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { carName } from "@/lib/vehicles/carName";
import { pictureWords } from "@/lib/vehicles/pictureWords";
import { resolveVehicleVisual } from "@/lib/vehicles/vehicleAssets";

/** The car that the quote is compared with, so that a wrong number plate is easy to see. */
export function QuoteCar({ audit }: { audit: VehicleAuditResponse }) {
  const { vehicle } = audit;
  const visual = resolveVehicleVisual(vehicle.make, vehicle.model, vehicle.bodyArchetype);
  const { onUnpainted, paintWords } = usePaintWords(visual.image.src);
  return (
    <div data-testid="quote-car" className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="w-28 shrink-0">
        <PaintedCar
          picture={visual.image}
          paintArea={visual.paintArea.src}
          coat={coatFor(vehicle.colour, visual.archetype)}
          onUnpainted={onUnpainted}
          alt=""
          sizes="7rem"
          className="drop-shadow-md"
        />
      </div>
      <div className="min-w-0 flex-[1_1_9rem]">
        <p className="text-text-primary text-base font-bold break-words">{carName(vehicle)}</p>
        <p className="text-text-secondary text-sm leading-relaxed">
          {sourceNote(audit)} {paintWords(pictureWords(vehicle.colour))}
        </p>
      </div>
    </div>
  );
}
