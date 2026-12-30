import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import pricingPicture from "@/assets/pricing-hero.webp";
import { CheckIcon } from "@/components/Icons";
import { MoreRow, PAGE_WIDTH_CLASS, SECTION_TITLE_CLASS } from "@/components/PageParts";
import { OTHER_ACTION_CLASS } from "@/components/Recovery";
import { PRICES } from "@/lib/pricing";

const FREE_CHECKS = [
  "A clear answer before you buy",
  "MOT faults shown on the car",
  "Mileage, tax and ULEZ checks",
  "Safety recalls from DVSA",
  "Questions for the seller, and points for negotiating the price",
  "Compare two cars",
  "What similar cars fail their MOT on",
  "Report card that you can save",
  "Garage quote check",
  "Finance offer check",
  "Letter to the dealer",
];

const PAID_CHECKS = ["Money owed on the car", "Recorded as stolen", "Written off by an insurer"];

function Tick({ className = "", children }: { className?: string; children: string }) {
  return (
    <li className={`flex gap-3 ${className}`}>
      <CheckIcon className="text-accent-primary mt-0.5 h-5 w-5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

function Ticks({ items }: { items: readonly string[] }) {
  return (
    <ul className="text-text-primary flex flex-col gap-3 text-base leading-snug">
      {items.map((item) => (
        <Tick key={item}>{item}</Tick>
      ))}
    </ul>
  );
}

function Top({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      {/* With very large letters on a small phone, its longest word is as wide as the line. */}
      <h2
        id="pricing-title"
        className="text-text-primary text-[min(1.875rem,15vw)] leading-[1.1] font-semibold tracking-[-0.03em] text-balance lg:text-[2.75rem]"
      >
        {title}
      </h2>
      <p className="text-text-secondary mt-3 max-w-[56ch] text-base leading-relaxed sm:text-lg">
        {children}
      </p>
    </>
  );
}

/** Far down the home page, so the browser gets it only when the person comes near. */
function Picture({ className }: { className: string }) {
  return (
    <Image
      src={pricingPicture}
      alt=""
      sizes="(min-width: 1024px) 400px, 300px"
      className={`h-auto max-w-full ${className}`}
    />
  );
}

function Free() {
  return (
    <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-14">
      <div>
        <Top title="Kerbscope is free">Every check is free, with no account.</Top>
        <Picture className="mt-5 w-75 lg:w-100" />
      </div>
      <ul
        aria-label="What you get"
        className="text-text-primary grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-x-8 text-base leading-snug max-sm:gap-y-3"
      >
        {FREE_CHECKS.map((check) => (
          <Tick key={check} className="sm:border-border-primary sm:border-t sm:py-4">
            {check}
          </Tick>
        ))}
      </ul>
    </div>
  );
}

function Price({ price, label }: { price: string; label: string }) {
  return (
    <div className="border-border-primary bg-bg-secondary flex-1 rounded-md border p-4">
      <p className="text-text-primary text-3xl font-semibold tracking-tight">{price}</p>
      <p className="text-text-secondary mt-1 text-sm">{label}</p>
    </div>
  );
}

const CELL_CLASS = "border-border-primary border-b px-2 py-3 sm:px-4";

function Paid() {
  return (
    <>
      <p className="border-border-secondary text-text-primary mb-6 inline-block rounded-md border border-dashed px-3 py-1.5 text-sm font-semibold">
        Example only. You cannot buy this yet.
      </p>
      <Top title="Free for everyday checks. Pay once for hidden history.">
        Everything from DVLA and DVSA stays free, with no account. Pay only if you also want
        finance, stolen and write-off records. The price includes VAT, and nothing is added later.
      </Top>
      <Picture className="mt-5 w-75 lg:w-100" />
      <div className="mt-8 grid grid-cols-1 gap-6 wrap-anywhere lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <section className="border-border-primary bg-bg-secondary flex flex-col gap-5 rounded-lg border p-4 sm:p-6">
          <h3 className="text-text-primary text-xl font-semibold">Free check</h3>
          <p className="text-text-primary text-5xl font-semibold tracking-tight">{PRICES.free}</p>
          <Ticks items={FREE_CHECKS} />
          <Link href="/" className={`${OTHER_ACTION_CLASS} mt-auto self-start`}>
            Start a free check
          </Link>
        </section>
        <section className="dark-panel bg-bg-primary text-text-primary border-border-primary flex flex-col gap-5 rounded-lg border p-4 sm:p-6">
          <h3 className="text-accent-primary text-xl font-semibold">Full check</h3>
          <p className="text-text-secondary text-base leading-relaxed">
            <strong className="text-text-primary">Pay once. No subscription.</strong> Three checks
            suit you if you are choosing between cars.
          </p>
          <div className="flex flex-col gap-3 min-[400px]:flex-row">
            <Price price={PRICES.one} label="One car, with VAT" />
            <Price price={PRICES.three} label="Three cars, with VAT" />
          </div>
          <Ticks items={["Everything in the free check", ...PAID_CHECKS]} />
        </section>
      </div>
      <section className="mt-14">
        <h3 className={SECTION_TITLE_CLASS}>What is included</h3>
        <table className="mt-5 w-full border-collapse text-left text-base">
          <thead>
            <tr className="text-text-secondary text-sm">
              <th scope="col" className={`${CELL_CLASS} pl-0 font-semibold sm:pl-0`}>
                Check
              </th>
              <th scope="col" className={`${CELL_CLASS} font-semibold`}>
                Free
              </th>
              <th scope="col" className={`${CELL_CLASS} font-semibold`}>
                Full
              </th>
            </tr>
          </thead>
          <tbody>
            {[...FREE_CHECKS, ...PAID_CHECKS].map((check) => (
              <tr key={check}>
                <th scope="row" className={`${CELL_CLASS} pl-0 font-normal wrap-anywhere sm:pl-0`}>
                  {check}
                </th>
                <td className={CELL_CLASS}>{FREE_CHECKS.includes(check) ? "Yes" : "No"}</td>
                <td className={CELL_CLASS}>Yes</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="mt-14">
        <h3 className={SECTION_TITLE_CLASS}>Common questions</h3>
        <div className="border-border-primary mt-5 border-t">
          <MoreRow title="What is checked, and what is not?" isOpen>
            <p>
              The full check adds three things to the free DVLA and DVSA records: money owed on the
              car, whether it is recorded as stolen, and whether an insurer has written it off.
            </p>
            <p>
              It does not show what condition the car is in today. Look at it and drive it first.
            </p>
          </MoreRow>
          <MoreRow title="What happens if we cannot find the car?">
            <p>
              You see the car&apos;s make, model and colour before you pay. If we cannot read the
              records after that, you are not charged, or you get your money back.
            </p>
          </MoreRow>
          <MoreRow title="Can I get a refund?">
            <p>
              You can usually cancel something that you buy online within 14 days. With this check
              you choose to get the result straight away, and you agree that you then lose that
              right. We ask you to confirm this before you pay.
            </p>
          </MoreRow>
        </div>
      </section>
    </>
  );
}

/** The price, on the home page. The old address of its page, /pricing, comes here. */
export function Pricing({ isPaidOn }: { isPaidOn: boolean }) {
  return (
    <section
      id="pricing"
      aria-labelledby="pricing-title"
      className="border-border-primary border-t"
    >
      <div className={`${PAGE_WIDTH_CLASS} py-12 lg:py-18`}>{isPaidOn ? <Paid /> : <Free />}</div>
    </section>
  );
}
