import type { Metadata } from "next";
import Link from "next/link";
import type { ComponentType } from "react";

import {
  ChecklistIcon,
  ChevronDownIcon,
  ScalesIcon,
  ShieldAlertIcon,
  SumsIcon,
  TrendIcon,
} from "@/components/Icons";
import { IconTile } from "@/components/IconTile";
import { PAGE_TITLE_CLASS, PageFrame } from "@/components/PageParts";
import {
  GARAGE_BILL_GUIDE,
  GUIDE_GROUPS,
  GUIDES_PAGE,
  MOT_HISTORY_GUIDE,
  MOT_RESULTS_GUIDE,
  RETURN_GUIDE,
  VIEWING_GUIDE,
} from "@/lib/guides/guides";

export const metadata: Metadata = {
  title: `${GUIDES_PAGE.title} | Kerbscope`,
  description: GUIDES_PAGE.text,
};

type GuidePath = (typeof GUIDE_GROUPS)[number]["guides"][number]["path"];
const ICONS: Record<GuidePath, ComponentType<{ className?: string }>> = {
  [MOT_RESULTS_GUIDE.path]: ShieldAlertIcon,
  [MOT_HISTORY_GUIDE.path]: TrendIcon,
  [VIEWING_GUIDE.path]: ChecklistIcon,
  [RETURN_GUIDE.path]: ScalesIcon,
  [GARAGE_BILL_GUIDE.path]: SumsIcon,
};

/** A row holds one group, so a group with one guide has one wide card. */
const COLUMNS: Record<number, string> = {
  2: "min-[900px]:grid-cols-2",
  3: "min-[900px]:grid-cols-3",
};

/** The groups of the design (docs/design-review/2026-review/guides/direction-a.html). */
export default function GuidesPage() {
  return (
    <PageFrame>
      <div className="mx-auto w-full max-w-[1120px] px-4 pt-11 pb-14 sm:px-8">
        <header className="mb-9 max-w-160">
          <h1 className={PAGE_TITLE_CLASS}>{GUIDES_PAGE.title}</h1>
          <p className="text-text-secondary mt-3 text-lg leading-relaxed">{GUIDES_PAGE.text}</p>
        </header>
        <div className="flex flex-col gap-11">
          {GUIDE_GROUPS.map(({ title, guides }, index) => (
            <section
              key={title}
              aria-labelledby={`guides-${index}`}
              className="flex flex-col gap-5"
            >
              <h2 id={`guides-${index}`} className="text-text-primary text-xl font-semibold">
                {title}
              </h2>
              <div className={`grid gap-4 ${COLUMNS[guides.length] ?? ""}`}>
                {guides.map((guide) => (
                  <article
                    key={guide.path}
                    className="border-border-primary bg-bg-secondary hover:border-border-secondary relative flex min-w-0 flex-col gap-4 rounded-lg border p-4 transition-colors motion-reduce:transition-none sm:p-6 sm:max-[899px]:flex-row sm:max-[899px]:gap-5"
                  >
                    <IconTile Icon={ICONS[guide.path]} />
                    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                      <h3 className="text-text-primary text-xl leading-snug font-semibold text-balance">
                        {/* The whole card opens the guide. */}
                        <Link
                          href={guide.path}
                          className="focus-visible:after:outline-focus-ring after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2"
                        >
                          {guide.title}
                        </Link>
                      </h3>
                      <p className="text-text-secondary text-base leading-relaxed">{guide.text}</p>
                      <span
                        aria-hidden="true"
                        className="text-text-link mt-auto flex items-center gap-1.5 pt-1.5 text-base font-semibold"
                      >
                        Read the guide
                        <ChevronDownIcon className="h-5 w-5 shrink-0 -rotate-90" />
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </PageFrame>
  );
}
