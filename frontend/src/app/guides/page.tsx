import type { Metadata } from "next";
import Link from "next/link";

import { FAULT_LEVELS, FaultLevelShape } from "@/components/guides/FaultLevelShape";
import { ChevronDownIcon } from "@/components/Icons";
import { PAGE_TITLE_CLASS, PageFrame } from "@/components/PageParts";
import { GUIDES_PAGE, MOT_RESULTS_GUIDE } from "@/lib/guides/guides";

export const metadata: Metadata = {
  title: `${GUIDES_PAGE.title} | Kerbscope`,
  description: GUIDES_PAGE.text,
};

/**
 * One guide, so one wide card with no empty places. The second guide brings the two groups of the design, "Before you
 * buy" and "After you buy" (docs/design-review/2026-review/guides/direction-a.html).
 */
export default function GuidesPage() {
  return (
    <PageFrame>
      <div className="mx-auto w-full max-w-[1120px] px-4 pt-11 pb-14 sm:px-8">
        <header className="mb-9 max-w-160">
          <h1 className={PAGE_TITLE_CLASS}>{GUIDES_PAGE.title}</h1>
          <p className="text-text-secondary mt-3 text-lg leading-relaxed">{GUIDES_PAGE.text}</p>
        </header>
        <article className="border-border-primary bg-bg-secondary hover:border-border-secondary relative flex flex-col gap-5 rounded-lg border p-5 transition-colors motion-reduce:transition-none md:flex-row-reverse md:items-center md:justify-between md:gap-14 md:p-9">
          <div className="flex flex-wrap gap-3.5 md:grid md:shrink-0 md:grid-cols-2">
            {FAULT_LEVELS.map((level) => (
              <FaultLevelShape
                key={level}
                level={level}
                className="h-14 w-14 md:h-19.5 md:w-19.5"
              />
            ))}
          </div>
          <div className="flex min-w-0 flex-col gap-2.5">
            <h2 className="text-text-primary text-xl leading-snug font-semibold md:text-2xl">
              {/* The whole card opens the guide. */}
              <Link
                href={MOT_RESULTS_GUIDE.path}
                className="focus-visible:after:outline-focus-ring after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2"
              >
                {MOT_RESULTS_GUIDE.title}
              </Link>
            </h2>
            <p className="text-text-secondary text-base leading-relaxed">
              {MOT_RESULTS_GUIDE.text}
            </p>
            <span
              aria-hidden="true"
              className="text-text-link flex items-center gap-1.5 pt-1.5 text-base font-semibold"
            >
              Read the guide
              <ChevronDownIcon className="h-5 w-5 shrink-0 -rotate-90" />
            </span>
          </div>
        </article>
      </div>
    </PageFrame>
  );
}
