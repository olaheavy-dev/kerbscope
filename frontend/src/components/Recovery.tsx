import Image from "next/image";
import type { ReactNode } from "react";

import recoveryPicture from "@/assets/recovery-car.webp";

export const MAIN_ACTION_CLASS =
  "bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex min-h-12 cursor-pointer items-center rounded-lg px-6 text-base font-bold";
export const OTHER_ACTION_CLASS =
  "border-border-secondary bg-bg-secondary text-text-primary hover:bg-surface-hover inline-flex min-h-12 items-center rounded-lg border px-6 text-base font-semibold";

/** What a person sees when a page or a car cannot be shown: what happened, then what to do next. */
export function Recovery({
  title,
  badge,
  isAlert = false,
  children,
  actions,
}: {
  title: string;
  /** Words on a number plate above the title. For the eye only. */
  badge?: string;
  /** True when it takes the place of something that the person was waiting for. */
  isAlert?: boolean;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <section
      role={isAlert ? "alert" : undefined}
      className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 py-8 text-center sm:py-12"
    >
      <Image
        src={recoveryPicture}
        alt=""
        sizes="(min-width: 640px) 360px, 220px"
        className="h-auto w-52 sm:w-90"
      />
      {badge ? (
        <span
          aria-hidden="true"
          className="bg-plate-bg inline-flex items-stretch overflow-hidden rounded-sm"
        >
          <span className="bg-plate-blue flex items-center px-2 text-xs font-bold text-white">
            UK
          </span>
          <span className="text-plate-ink px-3 py-1.5 font-mono text-base font-bold tracking-wider">
            {badge}
          </span>
        </span>
      ) : null}
      <h1 className="text-text-primary text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
        {title}
      </h1>
      <div className="text-text-secondary flex max-w-[48ch] flex-col items-center gap-3 text-base leading-relaxed">
        {children}
      </div>
      <div className="mt-2 flex flex-wrap justify-center gap-3">{actions}</div>
    </section>
  );
}
