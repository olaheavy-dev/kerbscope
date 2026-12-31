import Link from "next/link";
import type { ReactNode } from "react";

import { LogoSymbol } from "@/components/Logo";
import { ToolLink } from "@/components/ToolLink";
import { ThemeToggle } from "@/components/ThemeToggle";

export type SitePage = "home" | "other";

const NAME_CLASS =
  "text-text-primary inline-flex min-h-11 items-center gap-2 text-lg font-bold tracking-[-0.022em] min-[360px]:text-xl";
const LINK_CLASS =
  "text-text-primary min-h-11 items-center rounded-md px-1 text-sm min-[360px]:px-2 font-semibold underline-offset-4 hover:underline sm:px-3";

function Name() {
  return (
    <>
      <LogoSymbol className="h-[30px] w-auto shrink-0" />
      Kerbscope
    </>
  );
}

/** The top of every page, with links to the other parts of the site. */
export function SiteHeader({
  page,
  account,
}: {
  page: SitePage;
  /** From `accountPart`. The pages for an error and for a wrong address have none. */
  account?: ReactNode;
}) {
  return (
    <header className="border-border-primary bg-bg-secondary border-b">
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-1 px-4 py-2 min-[360px]:gap-2 sm:px-8">
        {page === "home" ? (
          <span className={NAME_CLASS}>
            <Name />
          </span>
        ) : (
          <Link href="/" className={NAME_CLASS}>
            <Name />
          </Link>
        )}
        <div className="flex flex-wrap items-center min-[360px]:gap-1 sm:gap-3">
          <nav aria-label="Main" className="flex items-center">
            {page !== "home" ? (
              // A phone has room for one link beside the name, and the name goes to the same place. Beside the account
              // there is room for this link from 1280 px.
              <Link
                href="/"
                className={`${LINK_CLASS} hidden ${account ? "xl:inline-flex" : "sm:inline-flex"}`}
              >
                Check a car
              </Link>
            ) : null}
            {/* On a phone the account takes this place. The link is in the footer too, and on the home page. */}
            <ToolLink
              topic="Quote"
              className={`${LINK_CLASS} ${account ? "inline-flex max-sm:hidden" : "inline-flex"}`}
            >
              Garage quote
            </ToolLink>
            <ToolLink topic="Rights" className={`${LINK_CLASS} hidden sm:inline-flex`}>
              Your rights
            </ToolLink>
            {/* Below 768 px there is no room for a fourth link in one row. */}
            <Link href="/guides" className={`${LINK_CLASS} hidden md:inline-flex`}>
              Guides
            </Link>
          </nav>
          {account}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
