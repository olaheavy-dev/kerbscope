"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { Car3dView } from "@/components/car3d/Car3dView";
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
import {
  MOT_NOT_CHECKED_SENTENCE,
  resolveUlezStatus,
  wasMotHistoryRead,
} from "@/lib/vehicles/checks";
import { computeDefectPinCoordinates, formatDefectZoneLabel } from "@/lib/vehicles/defectZones";
import {
  resolveVehicleVisual,
  VEHICLE_ARCHETYPE_IMAGES,
  VEHICLE_ARCHETYPES,
  VEHICLE_CUTOUT_IMAGE_CLASS,
  type ResolvedVehicleVisual,
  type VehicleArchetype,
} from "@/lib/vehicles/vehicleAssets";

export { VEHICLE_ARCHETYPES, type VehicleArchetype };

export const CAMERA_ANGLES = [
  { id: "hero", label: "3/4 Hero" },
  { id: "front-axle", label: "Front Axle" },
  { id: "underbody", label: "Underbody X-Ray" },
] as const;

export type CameraAngleId = (typeof CAMERA_ANGLES)[number]["id"];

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

function StageVisualCanvas({
  archetype,
  detectedVisual,
  cameraAngle,
  vehicleTitle,
  clockingDetected,
}: {
  archetype: VehicleArchetype;
  detectedVisual: ResolvedVehicleVisual;
  cameraAngle: CameraAngleId;
  vehicleTitle: string;
  clockingDetected: boolean;
}) {
  const accentStroke = clockingDetected
    ? "var(--color-status-danger)"
    : "var(--color-accent-primary)";

  if (cameraAngle === "front-axle") {
    return (
      <svg
        viewBox="0 0 600 290"
        role="img"
        data-testid="stage-visual-schematic"
        data-archetype={archetype}
        data-view="front-axle"
        aria-label={`Front axle suspension, brake discs, and steering rack inspection schematic for ${archetype} ${vehicleTitle}`}
        className="h-auto w-full"
      >
        {/* Front subframe crossmember and steering rack */}
        <rect
          x="150"
          y="132"
          width="300"
          height="26"
          rx="8"
          fill="var(--color-bg-tertiary)"
          stroke="var(--color-border-secondary)"
          strokeWidth="2"
        />
        <line
          x1="125"
          y1="145"
          x2="475"
          y2="145"
          stroke={accentStroke}
          strokeWidth="4"
          strokeLinecap="round"
        />
        {/* Left & Right MacPherson Struts */}
        <path
          d="M 155 58 L 138 145 M 445 58 L 462 145"
          stroke="var(--color-text-secondary)"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d="M 142 78 L 164 84 L 139 94 L 161 102 L 136 112 L 158 118"
          fill="none"
          stroke={accentStroke}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M 458 78 L 436 84 L 461 94 L 439 102 L 464 112 L 442 118"
          fill="none"
          stroke={accentStroke}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* Lower Control Arms (Wishbones) */}
        <path
          d="M 185 158 L 118 190 L 185 190 Z M 415 158 L 482 190 L 415 190 Z"
          fill="var(--color-bg-secondary)"
          stroke="var(--color-border-secondary)"
          strokeWidth="2"
        />
        {/* Left & Right Ventilated Brake Discs and Calipers */}
        <circle
          cx="110"
          cy="176"
          r="52"
          fill="var(--color-bg-secondary)"
          stroke="var(--color-text-secondary)"
          strokeWidth="4"
        />
        <circle
          cx="110"
          cy="176"
          r="24"
          fill="var(--color-bg-tertiary)"
          stroke={accentStroke}
          strokeWidth="2.5"
        />
        <rect x="134" y="148" width="20" height="44" rx="6" fill={accentStroke} />
        <circle
          cx="490"
          cy="176"
          r="52"
          fill="var(--color-bg-secondary)"
          stroke="var(--color-text-secondary)"
          strokeWidth="4"
        />
        <circle
          cx="490"
          cy="176"
          r="24"
          fill="var(--color-bg-tertiary)"
          stroke={accentStroke}
          strokeWidth="2.5"
        />
        <rect x="446" y="148" width="20" height="44" rx="6" fill={accentStroke} />
        {/* Labels */}
        <text
          x="110"
          y="254"
          textAnchor="middle"
          fill="var(--color-text-secondary)"
          fontSize="12"
          fontFamily="monospace"
        >
          NEARSIDE DISC &amp; STRUT
        </text>
        <text
          x="300"
          y="114"
          textAnchor="middle"
          fill="var(--color-text-tertiary)"
          fontSize="12"
          fontFamily="monospace"
        >
          {archetype.toUpperCase()} FRONT SUBFRAME &amp; RACK
        </text>
        <text
          x="490"
          y="254"
          textAnchor="middle"
          fill="var(--color-text-secondary)"
          fontSize="12"
          fontFamily="monospace"
        >
          OFFSIDE DISC &amp; STRUT
        </text>
      </svg>
    );
  }

  if (cameraAngle === "underbody") {
    return (
      <svg
        viewBox="0 0 600 290"
        role="img"
        data-testid="stage-visual-schematic"
        data-archetype={archetype}
        data-view="underbody"
        aria-label={`Underbody X-Ray chassis, sill rails, and exhaust schematic for ${archetype} ${vehicleTitle}`}
        className="h-auto w-full"
      >
        {/* Outer Chassis & Sill Perimeter */}
        <rect
          x="76"
          y="58"
          width="448"
          height="174"
          rx="42"
          fill="var(--color-bg-secondary)"
          stroke="var(--color-border-secondary)"
          strokeWidth="2.5"
          strokeDasharray="8 5"
        />
        {/* Prescribed Sill Rails */}
        <line
          x1="140"
          y1="74"
          x2="460"
          y2="74"
          stroke={accentStroke}
          strokeWidth="5"
          strokeLinecap="round"
        />
        <line
          x1="140"
          y1="216"
          x2="460"
          y2="216"
          stroke={accentStroke}
          strokeWidth="5"
          strokeLinecap="round"
        />
        {/* Central Exhaust / Catalyst / DPF Line */}
        <path
          d="M 130 145 L 245 145 L 265 132 L 335 132 L 355 145 L 502 145"
          fill="none"
          stroke="var(--color-text-secondary)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <rect
          x="265"
          y="120"
          width="70"
          height="24"
          rx="8"
          fill="var(--color-bg-tertiary)"
          stroke={accentStroke}
          strokeWidth="2"
        />
        {/* 4 Wheel Hubs */}
        {[
          [148, 52],
          [148, 222],
          [452, 52],
          [452, 222],
        ].map(([cx, cy]) => (
          <rect
            key={`${cx}-${cy}`}
            x={(cx ?? 0) - 24}
            y={(cy ?? 0) - 10}
            width="48"
            height="20"
            rx="6"
            fill="var(--color-bg-tertiary)"
            stroke="var(--color-text-secondary)"
            strokeWidth="2"
          />
        ))}
        <text
          x="300"
          y="102"
          textAnchor="middle"
          fill="var(--color-text-tertiary)"
          fontSize="11"
          fontFamily="monospace"
        >
          NEARSIDE PRESCRIBED SILL RAIL (MOT 6.1.1)
        </text>
        <text
          x="300"
          y="176"
          textAnchor="middle"
          fill="var(--color-text-secondary)"
          fontSize="11"
          fontFamily="monospace"
        >
          {archetype.toUpperCase()} CATALYST / DPF &amp; EXHAUST LINE
        </text>
        <text
          x="300"
          y="204"
          textAnchor="middle"
          fill="var(--color-text-tertiary)"
          fontSize="11"
          fontFamily="monospace"
        >
          OFFSIDE PRESCRIBED SILL RAIL (MOT 6.1.1)
        </text>
      </svg>
    );
  }

  const useExactModel = detectedVisual.isExactModel && archetype === detectedVisual.archetype;
  const cutoutImage = useExactModel ? detectedVisual.image : VEHICLE_ARCHETYPE_IMAGES[archetype];
  const isLegacyTransparent = !useExactModel && archetype === "Hatchback";
  const visualLabel = useExactModel ? detectedVisual.label : archetype;
  return (
    <Image
      src={cutoutImage}
      alt={`3D ${visualLabel} showroom model for ${vehicleTitle} (3/4 Hero view)`}
      width={600}
      height={isLegacyTransparent ? 314 : 338}
      priority
      data-testid="stage-visual-hero-cutout"
      data-archetype={archetype}
      data-model-key={useExactModel ? (detectedVisual.modelKey ?? "generic") : "generic"}
      data-view="hero"
      className={VEHICLE_CUTOUT_IMAGE_CLASS}
    />
  );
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
  const detectedVisual = resolveVehicleVisual(vehicle.make, vehicle.model, vehicle.bodyArchetype);
  const [archetype, setArchetype] = useState<VehicleArchetype>(detectedVisual.archetype);
  const [cameraAngle, setCameraAngle] = useState<CameraAngleId>("hero");
  const [wants3d, setWants3d] = useState(false);
  const has3d = cameraAngle === "hero";
  const shows3d = has3d && wants3d;

  const defects: FlattenedDefect[] = flattenAuditDefects(audit);
  const visibleDefects = defects.slice(0, 6);
  const items3d = useMemo(
    () =>
      flattenAuditDefects(audit)
        .slice(0, 6)
        .map(({ id, severity, text, zone }) => ({
          id,
          zone,
          label: text,
          serious: ["MAJOR", "DANGEROUS"].includes(severity.toUpperCase()),
        })),
    [audit],
  );
  const pinCoordinates = computeDefectPinCoordinates(visibleDefects.map((d) => d.zone));
  const selectedDefect = defects.find((d) => d.id === selectedDefectId) ?? defects[0] ?? null;
  const activeCamera = CAMERA_ANGLES.find((angle) => angle.id === cameraAngle) ?? CAMERA_ANGLES[0];
  const ulezStatus = resolveUlezStatus(verification);
  const motHistoryRead = wasMotHistoryRead(audit);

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

  const pictureWithPins = (
    <>
      <StageVisualCanvas
        archetype={archetype}
        detectedVisual={detectedVisual}
        cameraAngle={cameraAngle}
        vehicleTitle={vehicleTitle}
        clockingDetected={verification.clockingDetected}
      />

      {visibleDefects.map((defect, index) => {
        const coords = pinCoordinates[index]!;
        const isSelected = selectedDefect?.id === defect.id;
        return (
          <button
            key={defect.id}
            type="button"
            onClick={() => onSelectDefect(defect.id)}
            aria-pressed={isSelected}
            aria-label={`Inspect MOT defect ${index + 1}: ${defect.text}`}
            title={`${formatDefectZoneLabel(defect.zone)}: ${defect.text}`}
            style={{ left: coords.left, top: coords.top }}
            className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 font-mono text-xs font-bold shadow-lg transition-transform motion-reduce:transform-none motion-reduce:transition-none ${
              isSelected
                ? "border-cta-ink bg-cta-bg text-cta-ink z-10 scale-110"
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
    </>
  );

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

      {/* Studio-Lit Full-Width Stage Canvas (zero modal overlap on the car) */}
      <div className="relative flex min-h-[260px] flex-col items-center justify-center gap-4 px-6 py-8 sm:min-h-[320px]">
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-6 h-14 w-3/4 max-w-[540px] rounded-full blur-2xl ${
            verification.clockingDetected ? "bg-status-danger/15" : "bg-accent-primary/15"
          }`}
        />

        <div className={`relative w-full ${shows3d ? "max-w-[860px]" : "max-w-[600px]"}`}>
          {shows3d ? (
            <Car3dView
              archetype={archetype}
              shapeSource={
                archetype !== detectedVisual.archetype
                  ? "chosen"
                  : ["", "unknown"].includes(vehicle.bodyArchetype.trim().toLowerCase())
                    ? "unknown"
                    : "record"
              }
              dvlaColour={vehicle.colour}
              items={items3d}
              selectedId={selectedDefect?.id ?? null}
              onSelect={onSelectDefect}
              picture={<div className="relative mx-auto max-w-[600px]">{pictureWithPins}</div>}
            />
          ) : (
            pictureWithPins
          )}
        </div>
        {!shows3d ? (
          <p
            data-testid="vehicle-illustration-caption"
            className="text-text-secondary relative z-10 text-center text-xs"
          >
            Illustration: representative image, not this specific car.
          </p>
        ) : null}
        {has3d ? (
          <button
            type="button"
            onClick={() => setWants3d((current) => !current)}
            className="border-border-primary bg-bg-secondary text-text-primary hover:border-border-secondary min-h-11 cursor-pointer rounded-full border px-4 text-xs font-semibold"
          >
            {wants3d ? "Show the picture" : "View in 3D"}
          </button>
        ) : null}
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
          ) : !motHistoryRead ? (
            <p className="text-text-secondary text-xs leading-relaxed">
              {MOT_NOT_CHECKED_SENTENCE} DVLA MOT status:{" "}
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
                ulezStatus === "compliant"
                  ? "border-accent-primary/40 bg-accent-soft text-accent-primary"
                  : ulezStatus === "unknown"
                    ? "border-border-primary bg-bg-tertiary text-text-secondary"
                    : "border-status-danger/40 bg-bg-secondary text-status-danger"
              }`}
            >
              {ulezStatus === "compliant" ? (
                <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ShieldAlertIcon className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                {ulezStatus === "compliant"
                  ? "ULEZ OK"
                  : ulezStatus === "unknown"
                    ? "Check ULEZ"
                    : "Non-ULEZ"}
              </span>
            </span>
          </div>

          <p className="text-text-secondary text-xs leading-relaxed">{verification.ulezReason}</p>

          <div className="text-text-tertiary font-mono text-[11px]">
            {motHistoryRead
              ? `${defects.length} recorded MOT ${defects.length === 1 ? "item" : "items"}`
              : "MOT items not checked"}{" "}
            · DVLA: {provenance.vehicleSource} · DVSA: {provenance.motSource}
          </div>
        </div>
      </div>
    </section>
  );
}
