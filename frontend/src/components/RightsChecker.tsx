import Image from "next/image";

import rightsPicture from "@/assets/rights-hero.webp";
import { RightsTool } from "@/components/RightsTool";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

/** The rights check on a page of its own. The chat opens the same one. */
export function RightsChecker() {
  return (
    <div className="bg-bg-primary text-text-primary flex min-h-dvh flex-col">
      <SiteHeader page="rights" />
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pt-6 pb-16 sm:px-8 sm:pt-10">
        <RightsTool
          intro={
            <div>
              <h1 className="text-text-primary text-3xl leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:text-5xl">
                Bought a car with a fault?
              </h1>
              <p className="text-text-secondary mt-3 max-w-[56ch] text-base leading-relaxed sm:text-lg">
                Answer four questions to see whether you can return the car, or ask for a free
                repair. The rules are from the Consumer Rights Act 2015.
              </p>
            </div>
          }
          picture={
            <Image
              src={rightsPicture}
              alt=""
              sizes="(min-width: 1024px) 520px, 220px"
              className="order-first h-auto w-44 lg:order-none lg:w-full lg:self-center"
              preload
            />
          }
        />
      </main>
      <SiteFooter />
    </div>
  );
}
