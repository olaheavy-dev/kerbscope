"use client";

import Image from "next/image";
import { useState } from "react";
import { DefectPicture } from "@/components/DefectPicture";
import { CAR_ID, FaultCards } from "@/components/FaultCards";
import { ShieldAlertIcon } from "@/components/Icons";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { ANSWER_ICON_CLASS, buyerAnswer } from "@/lib/vehicles/buyerAnswer";
import { latestFaults } from "@/lib/vehicles/faults";
import { resolveVehicleVisual, VEHICLE_CUTOUT_IMAGE_CLASS } from "@/lib/vehicles/vehicleAssets";

/** Made up. It has no number plate, because any plate could belong to somebody. */
const SAMPLE: VehicleAuditResponse = {
  vehicle: {
    registrationNumber: "",
    make: "FORD",
    model: "FIESTA",
    yearOfManufacture: 2017,
    colour: "GREEN",
    fuelType: "PETROL",
    engineCapacityCc: 998,
    co2Emissions: 99,
    euroStatus: "EURO 6",
    taxStatus: "Taxed",
    motStatus: "Valid",
    bodyArchetype: "hatchback",
    taxDueDate: "2027-03-01",
    motExpiryDate: "2027-03-13",
    dateOfLastV5CIssued: null,
    markedForExport: false,
    monthOfFirstRegistration: "2017-03",
  },
  motHistory: [
    {
      testNumber: "1",
      completedDate: "2025-03-12",
      result: "PASSED",
      odometerMiles: 42100,
      defects: [],
      expiryDate: "2026-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: null,
    },
    {
      testNumber: "2",
      completedDate: "2026-03-14",
      result: "PASSED",
      odometerMiles: 51250,
      defects: [
        {
          text: "Nearside front brake disc worn, pitted or scored",
          severity: "ADVISORY",
          zone: "front_left_brake",
        },
        {
          text: "Nearside rear tyre worn close to the legal limit",
          severity: "ADVISORY",
          zone: "rear_left_tyre",
        },
      ],
      expiryDate: "2027-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: null,
    },
  ],
  motHistoryRead: true,
  verification: {
    ulezStatus: "Compliant",
    ulezCompliant: true,
    ulezReason: "",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 9150,
  },
  provenance: { vehicleSource: "mock", motSource: "mock" },
};
/** The sample never goes out of date, because it is read on the day of its last test. */
const SAMPLE_DAY = "2026-03-14";

const ANSWER = buyerAnswer(SAMPLE, SAMPLE_DAY);
const FAULTS = latestFaults(SAMPLE.motHistory);
const VISUAL = resolveVehicleVisual(
  SAMPLE.vehicle.make,
  SAMPLE.vehicle.model,
  SAMPLE.vehicle.bodyArchetype,
);

/** What a check looks like, made by the same code as a real one. */
export function SampleResult() {
  const [selectedId, setSelectedId] = useState<string | null>(FAULTS[0]?.id ?? null);

  return (
    <section
      aria-labelledby="sample-title"
      className="border-border-primary bg-bg-secondary w-full min-w-0 overflow-hidden rounded-lg border"
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 p-4 sm:p-5">
        <ShieldAlertIcon className={`mt-0.5 h-7 w-7 shrink-0 ${ANSWER_ICON_CLASS[ANSWER.tone]}`} />
        <h2
          id="sample-title"
          className="text-text-primary text-xl leading-tight font-bold tracking-tight text-balance sm:text-2xl"
        >
          <span className="sr-only">Sample result:</span> {ANSWER.headline}
        </h2>
        <p className="text-text-secondary col-start-2 text-sm">
          A sample result for a 2017 Ford Fiesta. It is not a real car.
        </p>
      </div>
      <div id={CAR_ID} className="bg-stage-bg scroll-mt-4 overflow-hidden px-4 py-5">
        <div className="mx-auto max-w-[460px]">
          <DefectPicture
            pictureKey={VISUAL.modelKey ?? VISUAL.archetype}
            heightOverWidth={338 / 600}
            defects={FAULTS}
            selectedId={selectedId}
            onSelect={setSelectedId}
          >
            <Image
              src={VISUAL.image}
              width={600}
              height={338}
              alt="Illustration of a green Ford Fiesta"
              priority
              sizes="(min-width: 640px) 460px, 90vw"
              className={VEHICLE_CUTOUT_IMAGE_CLASS}
            />
          </DefectPicture>
        </div>
      </div>
      <div className="p-4 sm:p-5">
        <FaultCards
          audit={SAMPLE}
          faults={FAULTS}
          pinned={FAULTS.length}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </div>
    </section>
  );
}
