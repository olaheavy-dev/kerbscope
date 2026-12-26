import Link from "next/link";
import type { ReactNode } from "react";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const CASE_MAIN_ID = "case-main";

/** The parts of the car page that never wait for the records. */
export function CaseFileFrame({ plate, children }: { plate?: string; children: ReactNode }) {
  return (
    <div className="bg-bg-primary text-text-primary flex min-h-dvh flex-col overflow-x-clip">
      <SiteHeader page="other" />

      <main
        id={CASE_MAIN_ID}
        tabIndex={-1}
        className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col gap-6 px-4 pt-4 pb-16 outline-none sm:px-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="text-text-primary inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
          >
            Back to chat
          </Link>
          {plate ? (
            <span className="bg-plate-bg inline-flex shrink-0 items-stretch overflow-hidden rounded-sm">
              <span
                aria-hidden="true"
                className="bg-plate-blue flex items-center px-2 text-xs font-bold text-white"
              >
                UK
              </span>
              <span className="text-plate-ink px-3 py-1.5 font-mono text-base font-bold tracking-wider">
                {plate}
              </span>
            </span>
          ) : null}
        </div>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

const SHAPE_CLASS = "bg-border-primary animate-pulse rounded-lg motion-reduce:animate-none";

/** Grey shapes where the name, the answer, the car and its faults will be. */
export function CaseFileLoading({ plate }: { plate?: string }) {
  return (
    <section aria-label="Loading car check" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className={`h-8 w-64 max-w-full sm:h-9 ${SHAPE_CLASS}`} />
          <p className="text-text-secondary mt-1 text-sm">
            Getting the DVLA and MOT records
            {plate ? (
              <>
                {" "}
                for <span className="font-mono font-semibold">{plate}</span>
              </>
            ) : null}
            ...
          </p>
        </div>
        <div className={`h-11 w-40 ${SHAPE_CLASS}`} />
      </div>
      <div className={`h-56 w-full sm:h-44 ${SHAPE_CLASS}`} />
      <div className="grid gap-6 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className={`h-96 min-[900px]:order-2 min-[900px]:h-[34rem] ${SHAPE_CLASS}`} />
        <div className={`h-96 min-[900px]:h-[34rem] ${SHAPE_CLASS}`} />
      </div>
    </section>
  );
}
