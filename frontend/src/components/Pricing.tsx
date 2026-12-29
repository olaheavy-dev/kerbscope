import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import pricingPicture from "@/assets/pricing-hero.webp";
import { CheckIcon } from "@/components/Icons";
import {
  MoreRow,
  PAGE_TITLE_CLASS,
  PAGE_WIDTH_CLASS,
  PageFrame,
  SECTION_TITLE_CLASS,
} from "@/components/PageParts";
import { MAIN_ACTION_CLASS, OTHER_ACTION_CLASS } from "@/components/Recovery";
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
  "Letter to the dealer",
];

const PAID_CHECKS = ["Money owed on the car", "Recorded as stolen", "Written off by an insurer"];

function Ticks({ items }: { items: readonly string[] }) {
  return (
    <ul className="text-text-primary flex flex-col gap-3 text-base leading-snug">
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <CheckIcon className="text-accent-primary mt-0.5 h-5 w-5 shrink-0" />
          {item}
        </li>
      ))}
    </ul>
  );
}

function Top({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1.4fr_1fr] lg:items-center lg:gap-10">
      <Image
        src={pricingPicture}
        alt=""
        sizes="(min-width: 1024px) 480px, 288px"
        className="mx-auto h-auto w-72 max-w-full lg:order-last lg:w-full"
        preload
      />
      <div>
        <h1 className={PAGE_TITLE_CLASS}>{title}</h1>
        <p className="text-text-secondary mt-3 max-w-[56ch] text-base leading-relaxed sm:text-lg">
          {children}
        </p>
      </div>
    </div>
  );
}

function FreePage() {
  return (
    <>
      <Top title="Kerbscope is free">Every check is free, with no account.</Top>
      <div className="mt-8 grid gap-6 lg:grid-cols-2 lg:items-start">
        <section className="border-border-primary bg-bg-secondary flex flex-col gap-5 rounded-lg border p-[min(1.25rem,5vw)] sm:p-8">
          <h2 className="text-text-primary text-xl font-semibold">What you get</h2>
          <Ticks items={FREE_CHECKS} />
          <Link href="/" className={`${MAIN_ACTION_CLASS} mt-auto self-start`}>
            Check a car
          </Link>
        </section>
        <section className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-[min(1.25rem,5vw)] sm:p-8">
          <h2 className="text-text-primary text-xl font-semibold">What we do not check</h2>
          <p className="text-text-secondary max-w-[56ch] text-base leading-relaxed">
            The free DVLA and DVSA records do not say if money is owed on a car, if it is recorded
            as stolen, or if an insurer has written it off.
          </p>
          <p className="text-text-secondary max-w-[56ch] text-base leading-relaxed">
            Before you pay for a used car, get a check that covers all three from another company.
          </p>
        </section>
      </div>
    </>
  );
}

function Price({ price, label }: { price: string; label: string }) {
  return (
    <div className="border-border-primary bg-bg-secondary flex-1 rounded-md border p-[min(1rem,4vw)]">
      <p className="text-text-primary text-3xl font-semibold tracking-tight">{price}</p>
      <p className="text-text-secondary mt-1 text-sm">{label}</p>
    </div>
  );
}

const CELL_CLASS = "border-border-primary border-b px-[min(0.5rem,2vw)] py-3.5 sm:px-4";

function PaidPage() {
  return (
    <>
      <p className="border-border-secondary text-text-primary mb-6 inline-block rounded-md border border-dashed px-3 py-1.5 text-sm font-semibold">
        Example only. You cannot buy this yet.
      </p>
      <Top title="Free for everyday checks. Pay once for hidden history.">
        Everything from DVLA and DVSA stays free, with no account. Pay only if you also want
        finance, stolen and write-off records. The price includes VAT, and nothing is added later.
      </Top>
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.25fr]">
        <section className="border-border-primary bg-bg-secondary flex flex-col gap-5 rounded-lg border p-[min(1.25rem,5vw)] sm:p-8">
          <h2 className="text-text-primary text-xl font-semibold">Free check</h2>
          <p className="text-text-primary text-5xl font-semibold tracking-tight">{PRICES.free}</p>
          <Ticks items={FREE_CHECKS} />
          <Link href="/" className={`${OTHER_ACTION_CLASS} mt-auto self-start`}>
            Start a free check
          </Link>
        </section>
        <section className="dark-panel bg-bg-primary text-text-primary border-border-primary flex flex-col gap-5 rounded-lg border p-[min(1.25rem,5vw)] sm:p-8">
          <h2 className="text-accent-primary text-xl font-semibold">Full check</h2>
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
        <h2 className={SECTION_TITLE_CLASS}>What is included</h2>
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
                <th scope="row" className={`${CELL_CLASS} pl-0 font-normal sm:pl-0`}>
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
        <h2 className={SECTION_TITLE_CLASS}>Common questions</h2>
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

export function Pricing({ isPaidOn }: { isPaidOn: boolean }) {
  return (
    <PageFrame>
      <div className={`${PAGE_WIDTH_CLASS} pt-6 pb-16 sm:pt-10`}>
        {isPaidOn ? <PaidPage /> : <FreePage />}
      </div>
    </PageFrame>
  );
}
