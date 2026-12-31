import type { ReactNode } from "react";

import { HeaderAccount } from "@/components/account/HeaderAccount";
import { ChevronDownIcon } from "@/components/Icons";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

/** Parts that the reading pages share: About, Privacy and the guides. The home page uses some too. */

export const PAGE_WIDTH_CLASS = "mx-auto w-full max-w-[1320px] px-4 sm:px-8";
export const PAGE_TITLE_CLASS =
  "text-text-primary text-3xl leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:text-5xl";
export const SECTION_TITLE_CLASS =
  "text-text-primary text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-3xl";

export function PageFrame({ children }: { children: ReactNode }) {
  return (
    <div className="bg-bg-primary text-text-primary flex min-h-dvh flex-col">
      <SiteHeader page="other" account={<HeaderAccount />} />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}

/** A row that opens to show more. */
export function MoreRow({
  title,
  note,
  isOpen = false,
  children,
}: {
  title: string;
  /** The answer in a few words, beside the title. */
  note?: string;
  isOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={isOpen} className="border-border-primary group border-b">
      <summary className="text-text-primary flex min-h-14 cursor-pointer list-none items-center gap-4 py-3 text-base font-semibold [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-1 sm:flex-row sm:items-center sm:justify-between">
          <span>{title}</span>
          {note ? <span className="text-text-secondary text-sm font-normal">{note}</span> : null}
        </span>
        <ChevronDownIcon className="text-text-secondary h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="text-text-secondary flex max-w-[68ch] flex-col gap-3 pb-6 text-base leading-relaxed">
        {children}
      </div>
    </details>
  );
}

/** The one address that we publish (kerbscope#255). */
export function EmailLink() {
  return (
    <a
      href="mailto:hello@kerbscope.com"
      className="text-text-link -my-3 inline-block max-w-full py-3 font-semibold underline underline-offset-4"
    >
      {/* It goes to a new line whole. Only when it is wider than the line, on a small phone with large text, does it break after the @. */}
      hello@
      <wbr />
      kerbscope.com
    </a>
  );
}

/** Marks words that are still to come, so that nobody takes the page for finished. */
export function ToWrite({ children }: { children: ReactNode }) {
  return (
    <p className="border-border-secondary text-text-primary rounded-md border border-dashed p-4 text-base leading-relaxed">
      <strong>To write before launch:</strong> {children}
    </p>
  );
}
