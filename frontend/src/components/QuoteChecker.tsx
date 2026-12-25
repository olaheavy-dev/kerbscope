import type { ReactNode } from "react";

import { QuoteTool } from "@/components/QuoteTool";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

function OfficialLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="text-text-link inline-flex min-h-11 items-center text-base underline underline-offset-4"
    >
      {children}
    </a>
  );
}

function VatHelp() {
  return (
    <section aria-labelledby="vat-help" className="flex flex-col gap-3">
      <h2 id="vat-help" className="text-text-primary text-xl font-bold">
        VAT on a garage quote
      </h2>
      <ul className="text-text-secondary flex list-disc flex-col gap-2 pl-5 text-base leading-relaxed">
        <li>The standard rate is 20%. We use it for every line that has VAT.</li>
        <li>An MOT fee can have no VAT.</li>
        <li>Only a garage that is registered for VAT can charge it.</li>
      </ul>
      <div className="flex flex-wrap gap-x-6">
        <OfficialLink href="https://www.gov.uk/check-uk-vat-number">
          Check a VAT number, on GOV.UK
        </OfficialLink>
        <OfficialLink href="https://www.gov.uk/charge-reclaim-record-vat">
          Who can charge VAT, on GOV.UK
        </OfficialLink>
        <OfficialLink href="https://www.gov.uk/guidance/vat-guide-notice-700">
          VAT rules, with MOT fees at 25.4, on GOV.UK
        </OfficialLink>
      </div>
    </section>
  );
}

/** The quote check on a page of its own. The chat opens the same one. */
export function QuoteChecker() {
  return (
    <div className="bg-bg-primary text-text-primary flex min-h-dvh flex-col">
      <SiteHeader page="quote" />
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pt-6 pb-16 sm:px-8 sm:pt-10">
        <QuoteTool
          intro={
            <div>
              <h1 className="text-text-primary text-3xl leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:text-5xl">
                Check a garage quote
              </h1>
              <p className="text-text-secondary mt-3 max-w-[56ch] text-base leading-relaxed sm:text-lg">
                Type in the lines from your quote. We check that the sums and the VAT add up. With
                the number plate, we also show which lines look like items on the last MOT. We
                cannot tell you if a price is fair, because we have no trusted source for repair
                prices.
              </p>
            </div>
          }
          help={<VatHelp />}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
