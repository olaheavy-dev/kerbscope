import Link from "next/link";

import { HomeLink } from "@/components/HomeLink";
import { ToolLink } from "@/components/ToolLink";

const LINK_CLASS =
  "text-text-primary inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline";

/** The end of every page: where the records come from, and who we are not. */
export function SiteFooter() {
  return (
    <footer className="border-border-primary bg-bg-secondary border-t">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-3 px-4 py-6 text-sm sm:px-8 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-8">
        {/* It may narrow to 52ch, so that the six links stay beside it on a wide screen. */}
        <p className="text-text-secondary max-w-[60ch] leading-relaxed lg:grow lg:basis-[52ch]">
          Kerbscope is independent. It is not part of DVLA, DVSA, GOV.UK or any car maker. DVLA and
          DVSA records are used under the Open Government Licence.
        </p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 lg:gap-x-5">
          <HomeLink className={LINK_CLASS}>Check a car</HomeLink>
          <ToolLink topic="Quote" className={LINK_CLASS}>
            Garage quote
          </ToolLink>
          <ToolLink topic="Rights" className={LINK_CLASS}>
            Your rights
          </ToolLink>
          <Link href="/guides" className={LINK_CLASS}>
            Guides
          </Link>
          <ToolLink topic="Credits" className={LINK_CLASS}>
            Credits
          </ToolLink>
          <a
            href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
            target="_blank"
            rel="noopener noreferrer"
            className={LINK_CLASS}
          >
            Open Government Licence v3.0
          </a>
        </nav>
      </div>
    </footer>
  );
}
