"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import heroCarCutout from "@/assets/hero-car-cutout.webp";
import { ActiveSplitWorkspace } from "@/components/ActiveSplitWorkspace";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  VehicleAuditError,
  fetchVehicleAudit,
  type VehicleAuditResponse,
} from "@/lib/vehicles/auditClient";

type WorkspaceMode = "ask" | "garage" | "quotes" | "pcp" | "rights";

interface ModeConfig {
  id: WorkspaceMode;
  label: string;
  placeholder: string;
}

const DEFAULT_MODE: ModeConfig = {
  id: "ask",
  label: "Ask",
  placeholder: "Ask about MOT history, a mechanic quote, or PCP deal...",
};

const MODES: readonly ModeConfig[] = [
  DEFAULT_MODE,
  {
    id: "garage",
    label: "Garage",
    placeholder: "Check MOT advisories, mileage progression, and ULEZ status...",
  },
  {
    id: "quotes",
    label: "Quotes",
    placeholder: "Paste a mechanic quote to cross-check against MOT defects and 20% VAT...",
  },
  {
    id: "pcp",
    label: "PCP",
    placeholder: "Enter deposit, monthly payment, term, and balloon to check total cost...",
  },
  {
    id: "rights",
    label: "Rights",
    placeholder: "Check CRA 2015 s.22 short-term rejection or s.23 repair remedies...",
  },
];

function normaliseUkReg(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

export function IdleHomeWorkspace() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [activeMode, setActiveMode] = useState<WorkspaceMode>("ask");
  const [registration, setRegistration] = useState("");
  const [prompt, setPrompt] = useState("");
  const [recentChecks, setRecentChecks] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeAudit, setActiveAudit] = useState<VehicleAuditResponse | null>(null);
  const [activePrompt, setActivePrompt] = useState("");
  const mobileMenuBtnRef = useRef<HTMLButtonElement>(null);
  const mobileDrawerRef = useRef<HTMLElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const currentMode = MODES.find((m) => m.id === activeMode) ?? DEFAULT_MODE;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const runVehicleAudit = useCallback(async (rawReg: string, userPrompt: string) => {
    const cleanedReg = normaliseUkReg(rawReg);
    if (!cleanedReg) {
      setErrorMessage("Enter a valid UK registration plate (for example, YP17 KRB).");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setErrorMessage(null);
    setStatusMessage(`Checking DVLA VES and DVSA MOT History for ${cleanedReg}...`);

    try {
      const result = await fetchVehicleAudit(cleanedReg, controller.signal);
      if (controller.signal.aborted) {
        return;
      }

      setRecentChecks((prev) =>
        [cleanedReg, ...prev.filter((item) => item !== cleanedReg)].slice(0, 6),
      );
      setActivePrompt(userPrompt);
      setActiveAudit(result);
      setStatusMessage(null);
      setSidebarOpen(false);
      setMobileDrawerOpen(false);
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }

      const message =
        err instanceof VehicleAuditError
          ? err.message
          : "Unable to reach the Kerbside vehicle audit service. Check that the backend API is running and try again.";
      setErrorMessage(message);
      setStatusMessage(null);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  const closeMobileDrawer = useCallback(() => {
    setMobileDrawerOpen(false);
    window.requestAnimationFrame(() => {
      mobileMenuBtnRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!mobileDrawerOpen) {
      return;
    }

    const firstFocusable = mobileDrawerRef.current?.querySelector<HTMLElement>(
      "button, a, input, [tabindex]:not([tabindex='-1'])",
    );
    firstFocusable?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMobileDrawer();
      }
    }

    const desktopQuery = window.matchMedia?.("(min-width: 1024px)");
    function handleBreakpointChange(event: MediaQueryListEvent) {
      if (event.matches) {
        setMobileDrawerOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    desktopQuery?.addEventListener("change", handleBreakpointChange);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      desktopQuery?.removeEventListener("change", handleBreakpointChange);
    };
  }, [mobileDrawerOpen, closeMobileDrawer]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedReg = normaliseUkReg(registration);
    const cleanedPrompt = prompt.trim();

    if (!cleanedReg && !cleanedPrompt) {
      setErrorMessage(null);
      setStatusMessage("Enter a UK registration plate or a question to start a check.");
      return;
    }

    if (cleanedReg) {
      void runVehicleAudit(cleanedReg, cleanedPrompt);
    } else {
      setErrorMessage(null);
      setStatusMessage(
        `Enter a UK registration plate alongside "${cleanedPrompt}" to run a live DVLA and MOT check.`,
      );
    }
  }

  function handleNewCheck() {
    abortRef.current?.abort();
    setIsLoading(false);
    setActiveAudit(null);
    setActivePrompt("");
    setRegistration("");
    setPrompt("");
    setActiveMode("ask");
    setStatusMessage(null);
    setErrorMessage(null);
    setSidebarOpen(true);
    setMobileDrawerOpen(false);
  }

  function handleBackHome() {
    abortRef.current?.abort();
    setIsLoading(false);
    setActiveAudit(null);
    setErrorMessage(null);
    setSidebarOpen(true);
  }

  function selectMode(mode: WorkspaceMode) {
    setActiveMode(mode);
    setMobileDrawerOpen(false);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col gap-1.5 p-3">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <button
          type="button"
          onClick={handleNewCheck}
          className="text-text-primary inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-lg font-bold tracking-tight"
        >
          <span
            aria-hidden="true"
            className="border-plate-blue bg-plate-bg inline-block h-3.5 w-6 rounded-[3px] border-l-[5px]"
          />
          <span>Kerbside</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (mobileDrawerOpen) {
              closeMobileDrawer();
            } else {
              setSidebarOpen(false);
            }
          }}
          aria-label="Collapse navigation sidebar"
          className="border-border-primary bg-bg-secondary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-[18px] w-[18px]"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect width="18" height="18" x="3" y="3" rx="2" />
            <path d="M9 3v18" />
          </svg>
        </button>
      </div>

      <nav aria-label="Primary sections" className="flex flex-col gap-1">
        <button
          type="button"
          onClick={handleNewCheck}
          className="border-border-primary bg-bg-secondary text-text-primary hover:bg-surface-hover flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-md border px-3 text-left text-sm font-semibold transition-colors"
        >
          <span aria-hidden="true" className="font-mono text-base leading-none">
            +
          </span>
          <span>New check</span>
        </button>

        <button
          type="button"
          onClick={() => selectMode("quotes")}
          aria-pressed={activeMode === "quotes"}
          className={`flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-md px-3 text-left text-sm font-medium transition-colors ${
            activeMode === "quotes"
              ? "bg-surface-hover text-text-primary"
              : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
          }`}
        >
          <span>Quote audits</span>
        </button>

        <button
          type="button"
          onClick={() => selectMode("pcp")}
          aria-pressed={activeMode === "pcp"}
          className={`flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-md px-3 text-left text-sm font-medium transition-colors ${
            activeMode === "pcp"
              ? "bg-surface-hover text-text-primary"
              : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
          }`}
        >
          <span>New-car PCP</span>
        </button>

        <button
          type="button"
          onClick={() => selectMode("rights")}
          aria-pressed={activeMode === "rights"}
          className={`flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-md px-3 text-left text-sm font-medium transition-colors ${
            activeMode === "rights"
              ? "bg-surface-hover text-text-primary"
              : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
          }`}
        >
          <span>CRA 2015 rights</span>
        </button>
      </nav>

      <div className="text-text-tertiary px-3 pt-3 pb-1 text-xs font-semibold">Recent checks</div>

      <div className="flex flex-1 flex-col gap-1 overflow-y-auto">
        {recentChecks.length === 0 ? (
          <p className="text-text-tertiary px-3 py-2 text-xs">
            Your checked UK registrations appear here.
          </p>
        ) : (
          recentChecks.map((reg) => (
            <button
              key={reg}
              type="button"
              onClick={() => {
                setRegistration(reg);
                setMobileDrawerOpen(false);
                void runVehicleAudit(reg, "");
              }}
              className="text-text-secondary hover:bg-surface-hover hover:text-text-primary flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-3 text-left font-mono text-sm font-semibold transition-colors"
            >
              <span
                aria-hidden="true"
                className="border-plate-blue bg-plate-bg inline-block h-2.5 w-4 rounded-[2px] border-l-[3px]"
              />
              <span className="truncate">{reg}</span>
            </button>
          ))
        )}
      </div>

      <div className="border-border-primary flex flex-col gap-2 border-t pt-2.5">
        <div className="text-text-secondary flex items-center gap-2 px-2.5 text-xs">
          <span aria-hidden="true" className="bg-accent-primary h-2 w-2 shrink-0 rounded-full" />
          <span>United Kingdom · DVLA &amp; DVSA</span>
        </div>

        <div className="flex items-center justify-between px-1.5 py-1">
          <div className="min-w-0">
            <div className="text-text-primary text-sm font-semibold">UK Buyer Copilot</div>
            <div className="text-text-tertiary text-xs">Deterministic JEV</div>
          </div>
          <ThemeToggle />
        </div>
      </div>
    </div>
  );

  if (activeAudit) {
    return (
      <ActiveSplitWorkspace
        key={activeAudit.vehicle.registrationNumber}
        audit={activeAudit}
        initialPrompt={activePrompt}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onBackHome={handleBackHome}
        onNewCheck={handleNewCheck}
        onLookupRegistration={(nextReg, nextPrompt) => void runVehicleAudit(nextReg, nextPrompt)}
      />
    );
  }

  return (
    <div className="bg-bg-primary text-text-primary flex min-h-dvh w-full overflow-x-hidden">
      {/* Desktop collapsible sidebar */}
      {sidebarOpen ? (
        <aside
          aria-label="Workspace navigation"
          className="border-border-primary bg-sidebar-bg hidden w-64 shrink-0 border-r lg:block"
        >
          {sidebarContent}
        </aside>
      ) : null}

      {/* Mobile slide-over navigation drawer */}
      {mobileDrawerOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            aria-hidden="true"
            onClick={closeMobileDrawer}
            className="bg-bg-inverse/40 fixed inset-0 backdrop-blur-xs"
          />
          <aside
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Mobile workspace navigation"
            className="border-border-primary bg-sidebar-bg relative z-50 h-full w-72 max-w-[85vw] border-r shadow-2xl"
          >
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main spatial canvas */}
      <div inert={mobileDrawerOpen} className="relative flex min-w-0 flex-1 flex-col">
        {/* Top utility bar (visible on mobile or when desktop rail is collapsed) */}
        <header className="relative z-20 flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              ref={mobileMenuBtnRef}
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileDrawerOpen}
              className="border-border-primary bg-bg-secondary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border transition-colors lg:hidden"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-[18px] w-[18px]"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            {!sidebarOpen ? (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Expand navigation sidebar"
                className="border-border-primary bg-bg-secondary text-text-primary hover:border-border-secondary hover:bg-surface-hover hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full border transition-colors lg:inline-flex"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-[18px] w-[18px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect width="18" height="18" x="3" y="3" rx="2" />
                  <path d="M9 3v18" />
                </svg>
              </button>
            ) : null}

            <span className="text-text-primary inline-flex items-center gap-2 text-base font-bold tracking-tight lg:hidden">
              <span
                aria-hidden="true"
                className="border-plate-blue bg-plate-bg inline-block h-3 w-5 rounded-[3px] border-l-[4px]"
              />
              <span>Kerbside</span>
            </span>
          </div>

          <div className={sidebarOpen ? "lg:hidden" : "block"}>
            <ThemeToggle />
          </div>
        </header>

        <main className="relative flex flex-1 flex-col items-center justify-center px-4 pt-6 pb-28 sm:px-8">
          {/* Decorative floating automotive collage on wide viewports */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden overflow-hidden xl:block"
          >
            <div className="border-border-primary bg-stage-bg absolute top-[8%] left-[4%] w-60 -rotate-6 overflow-hidden rounded-lg border p-2.5 shadow-xl">
              <Image
                src={heroCarCutout}
                alt=""
                width={240}
                height={126}
                priority
                className="h-auto w-full object-contain"
              />
            </div>

            <div className="border-border-primary bg-bg-secondary absolute bottom-[18%] left-[5%] w-56 rotate-3 rounded-lg border p-3.5 shadow-xl">
              <div className="text-accent-primary font-mono text-xs font-semibold">
                DVLA &amp; DVSA
              </div>
              <div className="text-text-primary mt-0.5 text-lg font-bold tabular-nums">
                Live APIs
              </div>
              <div className="text-text-secondary mt-1 text-xs">
                Official MOT history, tax status, and Euro emissions
              </div>
            </div>

            <div className="border-border-primary bg-bg-secondary absolute top-[9%] right-[4%] w-56 rotate-6 rounded-lg border p-3.5 shadow-xl">
              <div className="text-accent-primary font-mono text-xs font-semibold">
                CRA 2015 s.22 &amp; s.23
              </div>
              <div className="text-text-primary mt-0.5 text-lg font-bold tabular-nums">
                30d &amp; 6m
              </div>
              <div className="text-text-secondary mt-1 text-xs">
                Short-term rejection (s.22) and repair or replace (s.23)
              </div>
            </div>

            <div className="border-border-primary bg-bg-secondary absolute right-[5%] bottom-[18%] w-56 -rotate-3 rounded-lg border p-3.5 shadow-xl">
              <div className="text-accent-primary font-mono text-xs font-semibold">
                JEV VERIFIERS
              </div>
              <div className="text-text-primary mt-0.5 text-lg font-bold tabular-nums">20% VAT</div>
              <div className="text-text-secondary mt-1 text-xs">
                Deterministic odometer, quote, and PCP maths
              </div>
            </div>
          </div>

          {/* Centre Hero & Full-Pill UK Reg-Plate Composer */}
          <div className="relative z-10 flex w-full max-w-[680px] flex-col items-center gap-6">
            <h1 className="text-text-primary text-center text-3xl leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:text-5xl">
              What car are we checking today?
            </h1>

            <form
              onSubmit={handleSubmit}
              className="border-border-secondary bg-bg-secondary focus-within:border-accent-primary flex w-full flex-col gap-2 rounded-3xl border p-2 shadow-lg transition-colors sm:flex-row sm:items-center sm:rounded-full sm:py-1.5 sm:pr-2 sm:pl-2.5"
            >
              <div className="bg-plate-bg flex min-h-11 shrink-0 items-stretch overflow-hidden rounded-full">
                <span
                  aria-hidden="true"
                  className="bg-plate-blue flex items-center px-2.5 text-[11px] font-bold text-white"
                >
                  UK
                </span>
                <input
                  type="text"
                  value={registration}
                  onChange={(e) => setRegistration(e.target.value)}
                  placeholder="e.g. YP17 KRB"
                  aria-label="UK vehicle registration"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={10}
                  className="text-plate-ink placeholder:text-plate-placeholder min-h-11 w-36 bg-transparent px-2.5 font-mono text-sm font-bold tracking-wider uppercase placeholder:font-normal placeholder:tracking-normal placeholder:normal-case focus:outline-none"
                />
              </div>

              <div className="flex min-w-0 flex-1 items-center gap-2">
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={currentMode.placeholder}
                  aria-label="Ask Kerbside a question"
                  className="text-text-primary placeholder:text-text-tertiary min-h-11 min-w-0 flex-1 bg-transparent px-2 text-base focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={isLoading}
                  aria-label="Start vehicle check"
                  className="bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors disabled:opacity-60"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-[18px] w-[18px]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 19V5" />
                    <path d="m5 12 7-7 7 7" />
                  </svg>
                </button>
              </div>
            </form>

            {statusMessage ? (
              <p
                role="status"
                aria-live="polite"
                className="border-border-primary bg-bg-secondary text-text-secondary w-full rounded-lg border px-4 py-3 text-center text-sm"
              >
                {statusMessage}
              </p>
            ) : null}

            {errorMessage ? (
              <div
                role="alert"
                className="border-status-danger/50 bg-bg-secondary text-status-danger flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 text-sm"
              >
                <span>{errorMessage}</span>
                {normaliseUkReg(registration) ? (
                  <button
                    type="button"
                    onClick={() => void runVehicleAudit(registration, prompt.trim())}
                    className="border-status-danger/40 text-text-primary hover:bg-surface-hover min-h-11 cursor-pointer rounded-full border px-3.5 text-xs font-semibold"
                  >
                    Try again
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </main>

        {/* Floating Bottom Pill Dock */}
        <nav
          aria-label="Workspace modes"
          className="border-border-primary bg-bg-secondary/95 absolute bottom-4 left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-full border p-1 shadow-xl backdrop-blur-md"
        >
          {MODES.map((mode) => {
            const isSelected = activeMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => selectMode(mode.id)}
                aria-pressed={isSelected}
                className={`min-h-11 shrink-0 cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors ${
                  isSelected
                    ? "bg-cta-bg text-cta-ink"
                    : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
