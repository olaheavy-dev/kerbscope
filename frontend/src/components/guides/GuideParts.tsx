import type { ReactNode } from "react";

/** Parts that every guide uses. */

/**
 * Each line is as high as its links, so on a phone two links on two lines do not lie over each other. Small text needs
 * 3.1 px, not 3: Safari on a Mac does not round the height of the letters (17.85 px), and the link must be 24 px high.
 */
export const SENTENCE_LINK_CLASS =
  "text-text-link py-[3.1px] font-semibold underline underline-offset-4 hover:decoration-2";

/** A link to an official page. It opens beside the guide, like the other outside links of the site. */
export function OfficialLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={SENTENCE_LINK_CLASS}>
      {children}
    </a>
  );
}

/** Where a fact comes from, and the day that we checked it. */
export function Source({ checked, children }: { checked: string; children: ReactNode }) {
  return (
    <p className="text-text-secondary max-w-[68ch] text-sm leading-6">
      Source: {children}, checked {checked}.
    </p>
  );
}

export const GUIDE_CARD_CLASS =
  "border-border-primary bg-bg-secondary flex min-w-0 flex-col gap-2 rounded-lg border px-5 py-4.5";

/** The parts of the guide, beside the article on a wide screen. */
export function OnThisPage({ parts }: { parts: readonly { id: string; name: string }[] }) {
  return (
    <nav
      aria-labelledby="on-this-page"
      className="sticky top-7 hidden max-h-[calc(100dvh-3.5rem)] overflow-y-auto pt-1.5 pl-1 min-[1080px]:block"
    >
      <h2 id="on-this-page" className="text-text-primary mb-1.5 text-base font-semibold">
        On this page
      </h2>
      <ul>
        {parts.map(({ id, name }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="text-text-secondary hover:text-text-primary flex min-h-11 items-center text-base leading-snug underline-offset-4 -outline-offset-2 hover:underline"
            >
              {name}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
