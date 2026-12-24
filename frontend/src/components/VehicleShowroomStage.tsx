"use client";

import Image from "next/image";
import { useState } from "react";
import {
  BoltIcon,
  CalendarCheckIcon,
  EngineIcon,
  FuelIcon,
  GaugeIcon,
  LeafIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SparklesIcon,
  WrenchIcon,
} from "@/components/Icons";
import type { MotDefect, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import {
  MILEAGE_NOT_CHECKED_SENTENCE,
  MOT_NOT_CHECKED_SENTENCE,
  resolveUlezStatus,
  wasMotHistoryRead,
} from "@/lib/vehicles/checks";
import { computeDefectPinCoordinates, formatDefectZoneLabel } from "@/lib/vehicles/defectZones";
import { resolveVehicleVisual, VEHICLE_CUTOUT_IMAGE_CLASS } from "@/lib/vehicles/vehicleAssets";

export interface FlattenedDefect extends MotDefect {
  id: string;
  completedDate: string;
  testResult: string;
}

interface VehicleShowroomStageProps {
  audit: VehicleAuditResponse;
  selectedDefectId: string | null;
  onSelectDefect: (defectId: string) => void;
  onAskAboutDefect: (prompt: string) => void;
}

export function flattenAuditDefects(audit: VehicleAuditResponse): FlattenedDefect[] {
  const results: FlattenedDefect[] = [];
  for (let t = audit.motHistory.length - 1; t >= 0; t -= 1) {
    const test = audit.motHistory[t];
    if (!test) continue;
    test.defects.forEach((defect, idx) => {
      results.push({
        ...defect,
        id: `${test.testNumber || test.completedDate}-${idx}`,
        completedDate: test.completedDate,
        testResult: test.result,
      });
    });
  }
  return results;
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

function formatZoneLabel(zone: string): string {
  return zone.replaceAll("_", " ");
}

function formatFuelTitle(fuelType: string): string {
  return fuelType
    .toLowerCase()
    .split(/\s+/)
    .map((word) => (word ? `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}` : ""))
    .join(" ");
}

function OdometerSparkline({ audit }: { audit: VehicleAuditResponse }) {
  const points = audit.motHistory
    .filter((test) => test.odometerAvailable)
    .map((test) => ({
      date: test.completedDate,
      miles: test.odometerMiles,
    }));

  if (!wasMotHistoryRead(audit)) {
    return (
      <p className="text-text-secondary text-xs leading-relaxed">{MILEAGE_NOT_CHECKED_SENTENCE}</p>
    );
  }

  if (points.length < 2) {
    return (
      <div className="flex flex-col gap-1.5">
        <p className="text-text-secondary text-xs leading-relaxed">
          {points.length === 1 && points[0]
            ? `1 recorded reading: ${points[0].miles.toLocaleString("en-GB")} mi (${points[0].date}).`
            : "Mileage progression appears once 2 or more MOT odometer readings are recorded."}
        </p>
      </div>
    );
  }

  const width = 220;
  const height = 58;
  const padX = 8;
  const padY = 8;
  const values = points.map((p) => p.miles);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = Math.max(1, maxVal - minVal);

  const coords = points.map((point, index) => {
    const x = padX + (index / (points.length - 1)) * (width - padX * 2);
    const y = height - padY - ((point.miles - minVal) / range) * (height - padY * 2);
    return { x, y, ...point };
  });

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const first = points[0];
  const latest = points[points.length - 1];
  const strokeColor = audit.verification.clockingDetected
    ? "var(--color-status-danger)"
    : "var(--color-accent-primary)";

  return (
    <div className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Odometer progression from ${first?.miles.toLocaleString("en-GB")} to ${latest?.miles.toLocaleString("en-GB")} miles`}
        className="h-14 w-full overflow-visible"
      >
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
        />
        {coords.map((c) => (
          <circle key={`${c.date}-${c.miles}`} cx={c.x} cy={c.y} r={3.5} fill={strokeColor} />
        ))}
      </svg>

      <div className="text-text-primary flex items-center justify-between font-mono text-xs font-semibold tabular-nums">
        <span>{first?.miles.toLocaleString("en-GB")} mi</span>
        <span className="text-text-tertiary">→</span>
        <span>{latest?.miles.toLocaleString("en-GB")} mi</span>
      </div>

      <div className="text-text-tertiary font-mono text-[11px] tabular-nums">
        {audit.verification.clockingDetected
          ? "Odometer drop flagged by JEV verifier"
          : `Average ${audit.verification.averageAnnualMiles.toLocaleString("en-GB")} mi/yr`}
      </div>
    </div>
  );
}

export function VehicleShowroomStage({
  audit,
  selectedDefectId,
  onSelectDefect,
  onAskAboutDefect,
}: VehicleShowroomStageProps) {
  const [trayOpen, setTrayOpen] = useState(true);
  const defects = flattenAuditDefects(audit);
  const visibleDefects = defects.slice(0, 6);
  const pinCoordinates = computeDefectPinCoordinates(visibleDefects.map((d) => d.zone));
  const selectedDefect = defects.find((d) => d.id === selectedDefectId) ?? defects[0] ?? null;

  const { vehicle, verification, provenance } = audit;
  const ulezStatus = resolveUlezStatus(verification);
  const visual = resolveVehicleVisual(vehicle.make, vehicle.model, vehicle.bodyArchetype);
  const hasClassifiedArchetype =
    vehicle.bodyArchetype.trim().length > 0 &&
    vehicle.bodyArchetype.trim().toLowerCase() !== "unknown";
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
      aria-label="3D vehicle showroom stage"
      className="border-border-primary bg-stage-bg flex h-full flex-col justify-between overflow-x-hidden overflow-y-auto rounded-lg border"
    >
      {/* Top Showroom Header */}
      <div className="border-border-primary bg-bg-secondary/60 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 backdrop-blur-xs">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <span className="bg-plate-bg inline-flex shrink-0 items-stretch overflow-hidden rounded-[6px] shadow-xs">
            <span
              aria-hidden="true"
              className="bg-plate-blue flex items-center px-1.5 text-[10px] font-bold text-white"
            >
              UK
            </span>
            <span className="text-plate-ink px-2.5 py-1 font-mono text-xs font-bold tracking-wider">
              {vehicle.registrationNumber}
            </span>
          </span>
          <div className="min-w-0">
            <div className="text-text-primary truncate text-sm font-bold tracking-tight">
              {vehicleTitle}
            </div>
            <div className="text-text-tertiary font-mono text-[11px]">
              DVLA: {provenance.vehicleSource} · DVSA: {provenance.motSource}
              {visual.isExactModel
                ? ` · ${visual.label}`
                : hasClassifiedArchetype
                  ? ` · ${visual.archetype}`
                  : ""}
            </div>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-semibold ${
            ulezStatus === "compliant"
              ? "border-accent-primary/40 bg-accent-soft text-accent-primary"
              : ulezStatus === "non_compliant"
                ? "border-status-danger/40 bg-bg-secondary text-status-danger"
                : "border-border-primary bg-bg-tertiary text-text-secondary"
          }`}
        >
          {ulezStatus === "compliant" ? (
            <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <ShieldAlertIcon className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>
            {ulezStatus === "compliant"
              ? "ULEZ compliant"
              : ulezStatus === "non_compliant"
                ? "Not ULEZ compliant"
                : "Check ULEZ"}
          </span>
        </span>
      </div>

      {/* Studio-Lit Unobstructed 3D Car Cutout Canvas (zero modal overlap on the car) */}
      <div className="relative flex min-h-[220px] flex-1 flex-col items-center justify-center gap-2 px-6 py-6">
        <div
          aria-hidden="true"
          className="bg-accent-primary/10 pointer-events-none absolute bottom-6 h-12 w-3/4 max-w-[460px] rounded-full blur-2xl"
        />
        <div className="relative w-full max-w-[540px]">
          <Image
            src={visual.image}
            alt={`3D ${visual.label} showroom model for ${vehicleTitle}`}
            width={540}
            height={visual.isLegacyTransparentCutout ? 283 : 304}
            priority
            data-testid="page1-vehicle-cutout"
            data-archetype={visual.archetype}
            data-model-key={visual.modelKey ?? "generic"}
            className={VEHICLE_CUTOUT_IMAGE_CLASS}
          />

          {/* Interactive MOT defect pins positioned by zone with anti-overlap fan-out */}
          {visibleDefects.map((defect, index) => {
            const coords = pinCoordinates[index]!;
            const isSelected = selectedDefect?.id === defect.id;
            return (
              <button
                key={defect.id}
                type="button"
                onClick={() => {
                  onSelectDefect(defect.id);
                  setTrayOpen(true);
                }}
                aria-pressed={isSelected}
                aria-label={`Inspect MOT defect ${index + 1}: ${defect.text}`}
                title={`${formatDefectZoneLabel(defect.zone)}: ${defect.text}`}
                style={{ left: coords.left, top: coords.top }}
                className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 font-mono text-xs font-bold shadow-lg transition-transform ${
                  isSelected
                    ? "border-cta-ink bg-cta-bg text-cta-ink z-10 scale-110"
                    : "border-bg-primary bg-accent-primary text-text-inverse hover:scale-105"
                }`}
              >
                {index + 1}
              </button>
            );
          })}
        </div>

        <p
          data-testid="vehicle-illustration-caption"
          className="text-text-secondary relative z-10 text-center text-xs"
        >
          Illustration: representative image, not this specific car.
        </p>
      </div>

      {/* Docked Spec & Inspection Deck Directly Below the 3D Car */}
      {trayOpen ? (
        <div
          aria-label="Vehicle detail tray"
          className="border-border-primary bg-bg-secondary flex flex-col gap-4 border-t p-4"
        >
          {/* Row 1: 4 Scannable Icon-Led Official Spec Tiles */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <div className="border-border-primary bg-bg-primary/70 flex items-start gap-2.5 rounded-lg border p-3">
              <span className="bg-accent-soft text-accent-primary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md">
                {isElectrified ? <BoltIcon /> : <FuelIcon />}
              </span>
              <div className="min-w-0">
                <div className="text-text-tertiary font-mono text-[10px] font-semibold tracking-wider uppercase">
                  Powertrain
                </div>
                <div className="text-text-primary truncate text-sm font-bold">
                  {formatFuelTitle(vehicle.fuelType)}
                </div>
              </div>
            </div>

            <div className="border-border-primary bg-bg-primary/70 flex items-start gap-2.5 rounded-lg border p-3">
              <span className="bg-accent-soft text-accent-primary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md">
                <LeafIcon />
              </span>
              <div className="min-w-0">
                <div className="text-text-tertiary font-mono text-[10px] font-semibold tracking-wider uppercase">
                  CO2 · {vehicle.euroStatus}
                </div>
                <div className="text-text-primary font-mono text-sm font-bold tabular-nums">
                  {vehicle.co2Emissions !== null ? `${vehicle.co2Emissions} g/km` : "Not recorded"}
                </div>
              </div>
            </div>

            <div className="border-border-primary bg-bg-primary/70 flex items-start gap-2.5 rounded-lg border p-3">
              <span className="bg-accent-soft text-accent-primary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md">
                <EngineIcon />
              </span>
              <div className="min-w-0">
                <div className="text-text-tertiary font-mono text-[10px] font-semibold tracking-wider uppercase">
                  Engine
                </div>
                <div className="text-text-primary font-mono text-sm font-bold tabular-nums">
                  {vehicle.engineCapacityCc !== null
                    ? `${vehicle.engineCapacityCc.toLocaleString("en-GB")} cc`
                    : "Not recorded"}
                </div>
              </div>
            </div>

            <div className="border-border-primary bg-bg-primary/70 flex items-start gap-2.5 rounded-lg border p-3">
              <span className="bg-accent-soft text-accent-primary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md">
                <CalendarCheckIcon />
              </span>
              <div className="min-w-0">
                <div className="text-text-tertiary font-mono text-[10px] font-semibold tracking-wider uppercase">
                  {vehicle.taxDueDate ? `Tax · ${vehicle.taxDueDate}` : "Road Tax"}
                </div>
                <div className="text-text-primary truncate text-sm font-bold">
                  {vehicle.taxStatus}
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Official MOT Inspection + Odometer JEV Sparkline */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="border-border-primary bg-bg-primary/70 flex flex-col gap-2 rounded-lg border p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-text-primary flex items-center gap-2 text-xs font-bold tracking-wide uppercase">
                  <WrenchIcon className="text-accent-primary h-4 w-4 shrink-0" />
                  <span>Official MOT text</span>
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
                    {selectedDefect.completedDate} · {formatZoneLabel(selectedDefect.zone)}
                  </div>
                </>
              ) : provenance.motSource === "unconfigured" ? (
                <p className="text-text-secondary text-xs leading-relaxed">
                  DVSA MOT History is currently unconfigured; inspection records were not checked.
                  DVLA MOT status:{" "}
                  <strong className="text-text-primary">{vehicle.motStatus}</strong>
                  {vehicle.motExpiryDate ? ` (expires ${vehicle.motExpiryDate})` : ""}.
                </p>
              ) : !wasMotHistoryRead(audit) ? (
                <p className="text-text-secondary text-xs leading-relaxed">
                  {MOT_NOT_CHECKED_SENTENCE} DVLA MOT status:{" "}
                  <strong className="text-text-primary">{vehicle.motStatus}</strong>
                  {vehicle.motExpiryDate ? ` (expires ${vehicle.motExpiryDate})` : ""}.
                </p>
              ) : (
                <p className="text-text-secondary text-xs leading-relaxed">
                  No MOT defects recorded in DVSA MOT History. DVLA MOT status:{" "}
                  <strong className="text-text-primary">{vehicle.motStatus}</strong>
                  {vehicle.motExpiryDate ? ` (expires ${vehicle.motExpiryDate})` : ""}.
                </p>
              )}
            </div>

            <div className="border-border-primary bg-bg-primary/70 flex flex-col gap-2 rounded-lg border p-3.5">
              <div className="text-text-primary flex items-center gap-2 text-xs font-bold tracking-wide uppercase">
                <GaugeIcon className="text-accent-primary h-4 w-4 shrink-0" />
                <span>Odometer JEV sparkline</span>
              </div>
              <OdometerSparkline audit={audit} />
            </div>
          </div>

          {/* Row 3: Intentional Action & OGL Attribution Bar */}
          <div className="border-border-primary flex flex-wrap items-center justify-between gap-2 border-t pt-2">
            <p className="text-text-tertiary text-xs">
              Contains public sector information from DVLA and DVSA licensed under the{" "}
              <a
                href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-text-link inline-flex min-h-11 items-center underline underline-offset-2"
              >
                Open Government Licence v3.0
              </a>
              .
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onAskAboutDefect(
                    selectedDefect
                      ? `Explain this MOT item on ${vehicle.registrationNumber}: "${selectedDefect.text}"`
                      : `Summarise the DVLA and MOT status for ${vehicle.registrationNumber}`,
                  )
                }
                className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors"
              >
                <SparklesIcon className="text-accent-primary h-3.5 w-3.5 shrink-0" />
                <span>Ask Kerbside</span>
              </button>

              <button
                type="button"
                onClick={() => setTrayOpen(false)}
                aria-label="Collapse detail tray"
                className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border text-sm font-bold transition-colors"
              >
                ×
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="border-border-primary bg-bg-secondary flex items-center justify-between border-t px-4 py-2">
          <span className="text-text-secondary text-xs">Inspection deck collapsed</span>
          <button
            type="button"
            onClick={() => setTrayOpen(true)}
            className="border-border-primary bg-bg-tertiary text-text-primary hover:bg-surface-hover min-h-11 cursor-pointer rounded-full border px-4 text-xs font-semibold"
          >
            Show inspection deck
          </button>
        </div>
      )}
    </section>
  );
}
