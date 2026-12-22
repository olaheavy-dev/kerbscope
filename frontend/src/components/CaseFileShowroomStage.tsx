"use client";

import Image from "next/image";
import { useState } from "react";
import heroCarCutout from "@/assets/hero-car-cutout.webp";
import {
  BoltIcon,
  CalendarCheckIcon,
  EngineIcon,
  FuelIcon,
  LeafIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  WrenchIcon,
} from "@/components/Icons";
import { flattenAuditDefects, type FlattenedDefect } from "@/components/VehicleShowroomStage";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

export const VEHICLE_ARCHETYPES = ["Hatchback", "Saloon", "SUV", "Estate", "Coupe", "Van"] as const;

export type VehicleArchetype = (typeof VEHICLE_ARCHETYPES)[number];

export const CAMERA_ANGLES = [
  { id: "hero", label: "3/4 Hero", transformClass: "scale-100 translate-y-0" },
  { id: "front-axle", label: "Front Axle", transformClass: "scale-105 -translate-x-3" },
  {
    id: "underbody",
    label: "Underbody X-Ray",
    transformClass: "scale-95 translate-y-1 opacity-90",
  },
] as const;

export type CameraAngleId = (typeof CAMERA_ANGLES)[number]["id"];

const ZONE_COORDINATES: Record<string, { left: string; top: string }> = {
  front_left_brake: { left: "34%", top: "68%" },
  front_right_brake: { left: "30%", top: "64%" },
  rear_left_brake: { left: "76%", top: "64%" },
  rear_right_brake: { left: "72%", top: "60%" },
  front_brakes: { left: "33%", top: "66%" },
  rear_brakes: { left: "74%", top: "62%" },
  brakes: { left: "36%", top: "66%" },
  front_left_suspension: { left: "38%", top: "54%" },
  front_right_suspension: { left: "34%", top: "50%" },
  rear_left_suspension: { left: "72%", top: "50%" },
  rear_right_suspension: { left: "68%", top: "48%" },
  front_suspension: { left: "36%", top: "52%" },
  rear_suspension: { left: "70%", top: "50%" },
  suspension: { left: "42%", top: "54%" },
  chassis_underbody: { left: "54%", top: "68%" },
  tyres: { left: "78%", top: "68%" },
  exhaust_emissions: { left: "84%", top: "56%" },
  general: { left: "52%", top: "42%" },
};

function resolveInitialArchetype(raw: string): VehicleArchetype {
  const lower = raw.trim().toLowerCase();
  if (lower.includes("saloon") || lower.includes("sedan")) return "Saloon";
  if (lower.includes("suv") || lower.includes("4x4") || lower.includes("crossover")) return "SUV";
  if (lower.includes("estate") || lower.includes("tourer")) return "Estate";
  if (lower.includes("coupe")) return "Coupe";
  if (lower.includes("van") || lower.includes("panel")) return "Van";
  return "Hatchback";
}

function severityBadgeClass(severity: string): string {
  const upper = severity.toUpperCase();
  if (upper === "DANGEROUS" || upper === "MAJOR" || upper === "FAIL") {
    return "border-status-danger/40 bg-bg-tertiary text-status-danger";
  }
  if (upper === "MINOR" || upper === "ADVISORY") {
    return "border-status-warning/40 bg-bg-tertiary text-status-warning";
  }
  return "border-border-primary bg-bg-tertiary text-text-secondary";
}

function formatFuelTitle(fuelType: string): string {
  return fuelType
    .toLowerCase()
    .split(/\s+/)
    .map((word) => (word ? `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}` : ""))
    .join(" ");
}

interface CaseFileShowroomStageProps {
  audit: VehicleAuditResponse;
  selectedDefectId: string | null;
  onSelectDefect: (defectId: string) => void;
}

export function CaseFileShowroomStage({
  audit,
  selectedDefectId,
  onSelectDefect,
}: CaseFileShowroomStageProps) {
  const { vehicle, verification, provenance } = audit;
  const [archetype, setArchetype] = useState<VehicleArchetype>(() =>
    resolveInitialArchetype(vehicle.bodyArchetype),
  );
  const [cameraAngle, setCameraAngle] = useState<CameraAngleId>("hero");

  const defects: FlattenedDefect[] = flattenAuditDefects(audit);
  const selectedDefect = defects.find((d) => d.id === selectedDefectId) ?? defects[0] ?? null;
  const activeCamera = CAMERA_ANGLES.find((angle) => angle.id === cameraAngle) ?? CAMERA_ANGLES[0];

  const vehicleTitle = [
    vehicle.yearOfManufacture ? String(vehicle.yearOfManufacture) : null,
    vehicle.make,
    vehicle.model !== "Unknown" ? vehicle.model : null,
  ]
    .filter(Boolean)
    .join(" ");

  const isElectrified =
    vehicle.fuelType.toUpperCase().includes("ELECTRIC") ||
    vehicle.fuelType.toUpperCase().includes("HYBRID");

  return (
    <section
      aria-label="6-archetype 3D vehicle stage"
      className="border-border-primary bg-stage-bg overflow-hidden rounded-lg border"
    >
      {/* Top Controls Bar: 6-Archetype Selector + Camera Angle Toggles */}
      <div className="border-border-primary bg-bg-secondary/75 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 backdrop-blur-xs">
        <div
          role="group"
          aria-label="Vehicle body archetype"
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
                className={`min-h-11 cursor-pointer rounded-full border px-3.5 text-xs font-semibold ${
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

        <div
          role="group"
          aria-label="3D stage camera angle"
          className="flex flex-wrap items-center gap-1.5"
        >
          {CAMERA_ANGLES.map((angle) => {
            const active = cameraAngle === angle.id;
            return (
              <button
                key={angle.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCameraAngle(angle.id)}
                className={`min-h-11 cursor-pointer rounded-full border px-3.5 font-mono text-xs font-semibold ${
                  active
                    ? "border-cta-ink bg-cta-bg text-cta-ink"
                    : "border-border-primary bg-bg-tertiary text-text-secondary hover:border-border-secondary hover:text-text-primary"
                }`}
              >
                {angle.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Studio-Lit Full-Width 3D Car Canvas (zero modal overlap on the car) */}
      <div className="relative flex min-h-[260px] items-center justify-center px-6 py-8 sm:min-h-[320px]">
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-6 h-14 w-3/4 max-w-[540px] rounded-full blur-2xl ${
            verification.clockingDetected ? "bg-status-danger/15" : "bg-accent-primary/15"
          }`}
        />

        <div className="relative w-full max-w-[600px]">
          <Image
            src={heroCarCutout}
            alt={`3D ${archetype} showroom model for ${vehicleTitle} (${activeCamera.label} view)`}
            width={600}
            height={314}
            priority
            className={`h-auto w-full object-contain drop-shadow-2xl transition-transform duration-300 motion-reduce:transform-none motion-reduce:transition-none ${activeCamera.transformClass}`}
          />

          {defects.slice(0, 6).map((defect, index) => {
            const coords = ZONE_COORDINATES[defect.zone] ?? ZONE_COORDINATES.general!;
            const isSelected = selectedDefect?.id === defect.id;
            return (
              <button
                key={defect.id}
                type="button"
                onClick={() => onSelectDefect(defect.id)}
                aria-pressed={isSelected}
                aria-label={`Inspect MOT defect ${index + 1}: ${defect.text}`}
                style={{ left: coords.left, top: coords.top }}
                className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 font-mono text-xs font-bold shadow-lg transition-transform motion-reduce:transform-none motion-reduce:transition-none ${
                  isSelected
                    ? "border-cta-ink bg-cta-bg text-cta-ink scale-110"
                    : defect.severity.toUpperCase() === "MAJOR" ||
                        defect.severity.toUpperCase() === "DANGEROUS"
                      ? "border-bg-primary bg-status-danger text-text-inverse hover:scale-105"
                      : "border-bg-primary bg-accent-primary text-text-inverse hover:scale-105"
                }`}
              >
                {index + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Docked 3-Column Inspection Tray Directly Below the Car (Zero Overlap) */}
      <div
        aria-label="Docked 3-column inspection tray"
        className="border-border-primary bg-bg-secondary grid grid-cols-1 gap-4 border-t p-4 md:grid-cols-3"
      >
        {/* Column 1: Selected MOT Inspection Pin */}
        <div className="border-border-primary bg-bg-primary/70 flex flex-col gap-2 rounded-lg border p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-text-primary flex items-center gap-2 text-xs font-bold tracking-wide uppercase">
              <WrenchIcon className="text-accent-primary h-4 w-4 shrink-0" />
              <span>Inspection focus</span>
            </div>
            {selectedDefect ? (
              <span
                className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${severityBadgeClass(selectedDefect.severity)}`}
              >
                {selectedDefect.severity}
              </span>
            ) : null}
          </div>

          {selectedDefect ? (
            <>
              <p className="text-text-primary text-sm leading-snug">{selectedDefect.text}</p>
              <div className="text-text-tertiary font-mono text-xs">
                {selectedDefect.completedDate} · {selectedDefect.zone.replaceAll("_", " ")}
              </div>
            </>
          ) : provenance.motSource === "unconfigured" ? (
            <p className="text-text-secondary text-xs leading-relaxed">
              DVSA MOT History is unconfigured. DVLA MOT status:{" "}
              <strong className="text-text-primary">{vehicle.motStatus}</strong>.
            </p>
          ) : (
            <p className="text-text-secondary text-xs leading-relaxed">
              No MOT defects recorded in DVSA MOT History. DVLA MOT status:{" "}
              <strong className="text-text-primary">{vehicle.motStatus}</strong>
              {vehicle.motExpiryDate ? ` (expires ${vehicle.motExpiryDate})` : ""}.
            </p>
          )}
        </div>

        {/* Column 2: Official Powertrain and Emissions */}
        <div className="border-border-primary bg-bg-primary/70 grid grid-cols-2 gap-2.5 rounded-lg border p-3.5">
          <div className="flex items-start gap-2">
            <span className="bg-accent-soft text-accent-primary inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md">
              {isElectrified ? <BoltIcon /> : <FuelIcon />}
            </span>
            <div className="min-w-0">
              <div className="text-text-tertiary font-mono text-[10px] uppercase">Fuel</div>
              <div className="text-text-primary truncate text-xs font-bold">
                {formatFuelTitle(vehicle.fuelType)}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <span className="bg-accent-soft text-accent-primary inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md">
              <LeafIcon />
            </span>
            <div className="min-w-0">
              <div className="text-text-tertiary font-mono text-[10px] uppercase">CO2</div>
              <div className="text-text-primary font-mono text-xs font-bold tabular-nums">
                {vehicle.co2Emissions !== null ? `${vehicle.co2Emissions} g/km` : "Not recorded"}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <span className="bg-accent-soft text-accent-primary inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md">
              <EngineIcon />
            </span>
            <div className="min-w-0">
              <div className="text-text-tertiary font-mono text-[10px] uppercase">Engine</div>
              <div className="text-text-primary font-mono text-xs font-bold tabular-nums">
                {vehicle.engineCapacityCc !== null
                  ? `${vehicle.engineCapacityCc.toLocaleString("en-GB")} cc`
                  : "Not recorded"}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <span className="bg-accent-soft text-accent-primary inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md">
              <CalendarCheckIcon />
            </span>
            <div className="min-w-0">
              <div className="text-text-tertiary font-mono text-[10px] uppercase">Road tax</div>
              <div className="text-text-primary truncate text-xs font-bold">
                {vehicle.taxStatus}
              </div>
            </div>
          </div>
        </div>

        {/* Column 3: Stage Telemetry and ULEZ Status */}
        <div className="border-border-primary bg-bg-primary/70 flex flex-col justify-between gap-2 rounded-lg border p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-text-tertiary font-mono text-xs">
              {archetype} · {activeCamera.label}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                verification.ulezCompliant
                  ? "border-accent-primary/40 bg-accent-soft text-accent-primary"
                  : "border-status-danger/40 bg-bg-secondary text-status-danger"
              }`}
            >
              {verification.ulezCompliant ? (
                <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ShieldAlertIcon className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{verification.ulezCompliant ? "ULEZ OK" : "Non-ULEZ"}</span>
            </span>
          </div>

          <p className="text-text-secondary text-xs leading-relaxed">{verification.ulezReason}</p>

          <div className="text-text-tertiary font-mono text-[11px]">
            {defects.length} recorded MOT {defects.length === 1 ? "item" : "items"} · DVLA:{" "}
            {provenance.vehicleSource} · DVSA: {provenance.motSource}
          </div>
        </div>
      </div>
    </section>
  );
}
