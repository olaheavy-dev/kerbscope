import Link from "next/link";

import { ThemeToggle } from "@/components/ThemeToggle";

const NAME_CLASS =
  "text-text-primary inline-flex min-h-11 items-center gap-2.5 text-lg font-bold tracking-tight";
const LINK_CLASS =
  "text-text-primary inline-flex min-h-11 items-center rounded-md px-2 text-sm font-semibold underline-offset-4 hover:underline sm:px-3";

function Name() {
  return (
    <>
      <span
        aria-hidden="true"
        className="border-plate-blue bg-plate-bg inline-block h-3.5 w-6 rounded-[3px] border-l-[5px]"
      />
      Kerbscope
    </>
  );
}

/** The top of the home page and the quote page, with a link from each to the other. */
export function SiteHeader({ page }: { page: "home" | "quote" }) {
  return (
    <header className="mx-auto flex max-w-[1320px] items-center justify-between gap-2 px-4 py-3 sm:px-8">
      {page === "home" ? (
        <span className={NAME_CLASS}>
          <Name />
        </span>
      ) : (
        <Link href="/" className={NAME_CLASS}>
          <Name />
        </Link>
      )}
      <div className="flex items-center gap-1 sm:gap-3">
        <nav aria-label="Main">
          {page === "home" ? (
            <Link href="/quote" className={LINK_CLASS}>
              Garage quote
            </Link>
          ) : (
            <Link href="/" className={LINK_CLASS}>
              Car check
            </Link>
          )}
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
}
