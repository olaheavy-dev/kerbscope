import Image from "next/image";

import quotePicture from "@/assets/quote-hero.webp";
import { QuoteTool } from "@/components/QuoteTool";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { VatHelp } from "@/components/VatHelp";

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
          picture={
            <Image
              src={quotePicture}
              alt=""
              sizes="(min-width: 1024px) 400px, 160px"
              className="order-first h-auto w-40 lg:order-none lg:w-full lg:max-w-100 lg:justify-self-end"
              preload
            />
          }
          help={<VatHelp />}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
