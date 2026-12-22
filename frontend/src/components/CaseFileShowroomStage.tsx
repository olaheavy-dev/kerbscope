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
  { id: "hero", label: "3/4 Hero" },
  { id: "front-axle", label: "Front Axle" },
  { id: "underbody", label: "Underbody X-Ray" },
] as const;

export type CameraAngleId = (typeof CAMERA_ANGLES)[number]["id"];

export type UlezDisplayStatus = "compliant" | "non_compliant" | "unverified";

export function resolveUlezDisplayStatus(
  euroStatus: string,
  ulezCompliant: boolean,
  ulezReason: string,
): UlezDisplayStatus {
  if (ulezCompliant) {
    return "compliant";
  }
  const normalizedEuro = euroStatus.trim().toLowerCase();
  const normalizedReason = ulezReason.trim().toLowerCase();
  if (
    !normalizedEuro ||
    normalizedEuro === "unknown" ||
    normalizedReason.includes("unknown") ||
    normalizedReason.includes("unverified") ||
    normalizedReason.includes("check via tfl") ||
    normalizedReason.includes("not recorded")
  ) {
    return "unverified";
  }
  return "non_compliant";
}

const ARCHETYPE_SILHOUETTES: Record<
  VehicleArchetype,
  { bodyPath: string; glassPath: string; wheelY: number; wheelbase: [number, number] }
> = {
  Hatchback: {
    bodyPath: "M 70 210 L 95 162 L 175 148 L 245 102 L 420 102 L 485 152 L 515 170 L 520 210 Z",
    glassPath: "M 192 146 L 250 112 L 412 112 L 465 148 Z",
    wheelY: 212,
    wheelbase: [165, 430],
  },
  Saloon: {
    bodyPath: "M 55 210 L 82 162 L 170 150 L 235 105 L 385 105 L 448 148 L 535 158 L 542 210 Z",
    glassPath: "M 186 148 L 242 114 L 378 114 L 434 148 Z",
    wheelY: 212,
    wheelbase: [158, 438],
  },
  SUV: {
    bodyPath: "M 62 204 L 84 146 L 176 138 L 222 86 L 456 86 L 512 142 L 534 162 L 534 204 Z",
    glassPath: "M 192 136 L 232 96 L 448 96 L 494 136 Z",
    wheelY: 210,
    wheelbase: [162, 436],
  },
  Estate: {
    bodyPath: "M 58 210 L 84 162 L 174 148 L 234 102 L 478 102 L 522 152 L 534 210 Z",
    glassPath: "M 190 146 L 242 112 L 468 112 L 504 146 Z",
    wheelY: 212,
    wheelbase: [160, 438],
  },
  Coupe: {
    bodyPath: "M 56 212 L 90 166 L 188 154 L 266 114 L 386 114 L 470 154 L 538 166 L 540 212 Z",
    glassPath: "M 206 152 L 272 122 L 378 122 L 446 152 Z",
    wheelY: 214,
    wheelbase: [162, 436],
  },
  Van: {
    bodyPath: "M 66 208 L 82 144 L 154 134 L 194 76 L 524 76 L 534 208 Z",
    glassPath: "M 164 132 L 200 88 L 296 88 L 296 132 Z",
    wheelY: 210,
    wheelbase: [162, 444],
  },
};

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

function StageVisualCanvas({
  archetype,
  cameraAngle,
  vehicleTitle,
  clockingDetected,
}: {
  archetype: VehicleArchetype;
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

  if (archetype === "Hatchback") {
    return (
      <Image
        src={heroCarCutout}
        alt={`3D Hatchback showroom model for ${vehicleTitle} (3/4 Hero view)`}
        width={600}
        height={314}
        priority
        data-testid="stage-visual-hero-cutout"
        className="h-auto w-full object-contain drop-shadow-2xl"
      />
    );
  }

  const silhouette = ARCHETYPE_SILHOUETTES[archetype];
  return (
    <svg
      viewBox="0 0 600 280"
      role="img"
      data-testid="stage-visual-schematic"
      data-archetype={archetype}
      data-view="hero"
      aria-label={`${archetype} body silhouette schematic for ${vehicleTitle} (3/4 Hero view)`}
      className="h-auto w-full"
    >
      {/* Floor line */}
      <line
        x1="44"
        y1="246"
        x2="556"
        y2="246"
        stroke="var(--color-border-secondary)"
        strokeWidth="1.5"
        strokeDasharray="6 6"
      />
      {/* Body shell */}
      <path
        d={silhouette.bodyPath}
        fill="var(--color-bg-secondary)"
        stroke={accentStroke}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Greenhouse / windows */}
      <path
        d={silhouette.glassPath}
        fill="var(--color-bg-tertiary)"
        stroke="var(--color-border-secondary)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Wheels */}
      {silhouette.wheelbase.map((cx) => (
        <g key={cx}>
          <circle
            cx={cx}
            cy={silhouette.wheelY}
            r="34"
            fill="var(--color-bg-primary)"
            stroke="var(--color-text-secondary)"
            strokeWidth="4"
          />
          <circle
            cx={cx}
            cy={silhouette.wheelY}
            r="15"
            fill="var(--color-bg-tertiary)"
            stroke={accentStroke}
            strokeWidth="2"
          />
        </g>
      ))}
      <text
        x="300"
        y="268"
        textAnchor="middle"
        fill="var(--color-text-tertiary)"
        fontSize="12"
        fontFamily="monospace"
      >
        {archetype.toUpperCase()} ARCHETYPE PROFILE · {vehicleTitle.toUpperCase()}
      </text>
    </svg>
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
  const [archetype, setArchetype] = useState<VehicleArchetype>(() =>
    resolveInitialArchetype(vehicle.bodyArchetype),
  );
  const [cameraAngle, setCameraAngle] = useState<CameraAngleId>("hero");

  const defects: FlattenedDefect[] = flattenAuditDefects(audit);
  const selectedDefect = defects.find((d) => d.id === selectedDefectId) ?? defects[0] ?? null;
  const activeCamera = CAMERA_ANGLES.find((angle) => angle.id === cameraAngle) ?? CAMERA_ANGLES[0];
  const ulezStatus = resolveUlezDisplayStatus(
    vehicle.euroStatus,
    verification.ulezCompliant,
    verification.ulezReason,
  );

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

      {/* Studio-Lit Full-Width Stage Canvas (zero modal overlap on the car) */}
      <div className="relative flex min-h-[260px] items-center justify-center px-6 py-8 sm:min-h-[320px]">
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-6 h-14 w-3/4 max-w-[540px] rounded-full blur-2xl ${
            verification.clockingDetected ? "bg-status-danger/15" : "bg-accent-primary/15"
          }`}
        />

        <div className="relative w-full max-w-[600px]">
          <StageVisualCanvas
            archetype={archetype}
            cameraAngle={cameraAngle}
            vehicleTitle={vehicleTitle}
            clockingDetected={verification.clockingDetected}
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
                ulezStatus === "compliant"
                  ? "border-accent-primary/40 bg-accent-soft text-accent-primary"
                  : ulezStatus === "unverified"
                    ? "border-status-warning/40 bg-bg-secondary text-status-warning"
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
                  : ulezStatus === "unverified"
                    ? "Check ULEZ"
                    : "Non-ULEZ"}
              </span>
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
