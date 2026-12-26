import Image from "next/image";

import { sourceNote } from "@/components/OtherChecks";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { carName } from "@/lib/vehicles/carName";
import { resolveVehicleVisual } from "@/lib/vehicles/vehicleAssets";

/** The car that the quote is compared with, so that a wrong number plate is easy to see. */
export function QuoteCar({ audit }: { audit: VehicleAuditResponse }) {
  const { vehicle } = audit;
  const visual = resolveVehicleVisual(vehicle.make, vehicle.model, vehicle.bodyArchetype);
  return (
    <div data-testid="quote-car" className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="w-28 shrink-0">
        <Image
          src={visual.image}
          width={600}
          height={338}
          alt=""
          sizes="7rem"
          className="h-auto w-full object-contain drop-shadow-md"
        />
      </div>
      <div className="min-w-0 flex-[1_1_9rem]">
        <p className="text-text-primary text-base font-bold break-words">{carName(vehicle)}</p>
        <p className="text-text-secondary text-sm leading-relaxed">
          {sourceNote(audit)} The picture is an illustration.
        </p>
      </div>
    </div>
  );
}
