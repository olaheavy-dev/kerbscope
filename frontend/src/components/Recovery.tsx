import type { ReactNode } from "react";

export const MAIN_ACTION_CLASS =
  "bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex min-h-12 cursor-pointer items-center rounded-lg px-6 py-2 text-base font-bold forced-colors:border";
export const OTHER_ACTION_CLASS =
  "border-border-secondary bg-bg-secondary text-text-primary hover:bg-surface-hover inline-flex min-h-12 items-center rounded-lg border px-6 py-2 text-base font-semibold";

/** What a person sees when a page cannot be shown: what happened, then what to do next. */
export function Recovery({
  title,
  picture,
  isAlert = false,
  children,
  actions,
}: {
  title: string;
  /** One of `BeamPictures`. */
  picture: ReactNode;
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
      {picture}
      <h1 className="text-text-primary text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
        {title}
      </h1>
      <div className="text-text-secondary flex max-w-[48ch] flex-col items-center gap-3 text-base leading-relaxed text-balance">
        {children}
      </div>
      <div className="mt-2 flex flex-wrap justify-center gap-3">{actions}</div>
    </section>
  );
}
