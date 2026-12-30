import type { Metadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import {
  CalendarCheckIcon,
  CheckIcon,
  PencilIcon,
  RecordIcon,
  ShieldCheckIcon,
} from "@/components/Icons";
import { IconTile } from "@/components/IconTile";
import {
  EmailLink,
  PAGE_TITLE_CLASS,
  PAGE_WIDTH_CLASS,
  PageFrame,
  SECTION_TITLE_CLASS,
} from "@/components/PageParts";
import { ToolLink } from "@/components/ToolLink";
import { MAIN_ACTION_CLASS, OTHER_ACTION_CLASS } from "@/components/Recovery";
import fiesta from "@/assets/vehicles/models/ford-fiesta.webp";
import qashqai from "@/assets/vehicles/models/nissan-qashqai.webp";
import golf from "@/assets/vehicles/models/volkswagen-golf.webp";
import van from "@/assets/vehicles/van.webp";
import { VEHICLE_MODEL_LIBRARY, type VehicleArchetype } from "@/lib/vehicles/vehicleAssets";

export const metadata: Metadata = {
  title: "About | Kerbscope",
  description: "Why Kerbscope exists, how it makes its answers, and what it does not check.",
  // Not to be found before launch (#199).
  robots: { index: false },
};

const FACTS = [
  { Icon: CheckIcon, text: "Free, with no account" },
  { Icon: RecordIcon, text: "Official DVLA and DVSA records" },
  { Icon: PencilIcon, text: "Answers not written by AI" },
];

const STEPS = [
  {
    Icon: CalendarCheckIcon,
    title: "1. Official records first",
    text: "The car's details come from DVLA, and its MOT tests come from DVSA. Each result says where its records come from.",
  },
  {
    Icon: ShieldCheckIcon,
    title: "2. Then fixed checks",
    text: "Mileage that goes down, the ULEZ rules, the VAT on a quote and the time limits for a faulty car are worked out by fixed rules, the same way each time.",
  },
  {
    Icon: CheckIcon,
    title: "3. AI selects, it does not write",
    text: "If you type a question, AI can choose the topic and which checked facts to show. It does not write the answer.",
  },
];

/** Models with a picture of their own, by shape, so the list cannot fall behind the library. */
const labels = (...shapes: VehicleArchetype[]) =>
  VEHICLE_MODEL_LIBRARY.filter(({ archetype }) => shapes.includes(archetype))
    .map(({ label }) => label)
    .join(", ");

const CARS: { image: StaticImageData; title: string; text: string }[] = [
  { image: fiesta, title: "Hatchbacks", text: labels("Hatchback") },
  { image: qashqai, title: "SUVs and saloons", text: labels("SUV", "Saloon") },
  {
    image: van,
    title: "Vans, estates and coupes",
    text: "Shown with a picture of the shape, not of the exact model",
  },
];

const SOURCES = [
  {
    name: "DVLA Vehicle Enquiry Service",
    href: "https://developer-portal.driver-vehicle-licensing.api.gov.uk/",
    text: "Tax, MOT expiry date, fuel, colour and Euro emissions status",
  },
  {
    name: "DVSA MOT History API",
    href: "https://documentation.history.mot.api.gov.uk/",
    text: "Each test's date, result, mileage and faults, and whether DVSA knows of a recall to fix",
  },
  {
    name: "DVSA vehicle recalls",
    href: "https://www.gov.uk/check-vehicle-recall",
    text: "The safety recalls that may apply to a model and its age",
  },
  {
    name: "Consumer Rights Act 2015",
    href: "https://www.legislation.gov.uk/ukpga/2015/15/contents",
    text: "The rules behind the answers about a faulty car from a dealer",
  },
];

const NOT_CHECKED = [
  {
    title: "Money owed, theft and write-offs",
    text: "The free government records that we use do not have them. Get a check that covers all three before you pay.",
  },
  {
    title: "Whether a repair price is fair",
    text: "We check the total and the VAT on a quote, and compare its lines with the last MOT. We do not guess what a job should cost.",
  },
  {
    title: "How the car is today",
    text: "An MOT shows the car on the day of the test. Look at the car and drive it before you buy.",
  },
];

function Entry({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <li className="border-border-primary flex flex-col gap-1 border-t py-4">
      <h3 className="text-text-primary flex min-h-11 items-center text-base font-semibold text-balance">
        {title}
      </h3>
      <p className="text-text-secondary text-base leading-relaxed">{children}</p>
    </li>
  );
}

export default function AboutPage() {
  return (
    <PageFrame>
      <div className="dark-panel brand-band bg-bg-primary text-text-primary">
        <div
          className={`${PAGE_WIDTH_CLASS} flex flex-col gap-5 py-8 sm:py-12 lg:grid lg:grid-cols-2 lg:items-center lg:gap-10`}
        >
          <Image
            src={golf}
            alt=""
            sizes="(min-width: 1024px) 620px, 288px"
            className="mx-auto h-auto w-72 max-w-full lg:order-last lg:w-full"
            preload
          />
          <div>
            <h1 className={PAGE_TITLE_CLASS}>Shine a light on any car&apos;s history.</h1>
            <p className="text-text-secondary mt-4 max-w-[52ch] text-base leading-relaxed sm:text-lg">
              A car&apos;s MOT history is public, but it may be hard to read and visualise.
              Kerbscope puts it in plain English, and shows the faults on a picture of the car.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/" className={MAIN_ACTION_CLASS}>
                Check a car
              </Link>
              <ToolLink topic="Quote" className={OTHER_ACTION_CLASS}>
                Check a garage quote
              </ToolLink>
            </div>
          </div>
        </div>
      </div>

      <div className="border-border-primary bg-bg-secondary border-b">
        <ul
          aria-label="About our checks"
          className={`${PAGE_WIDTH_CLASS} grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-4 py-6 sm:gap-6 sm:py-8`}
        >
          {FACTS.map(({ Icon, text }) => (
            <li
              key={text}
              className="text-text-primary flex items-center gap-3 text-base leading-snug font-semibold sm:text-lg"
            >
              <IconTile Icon={Icon} />
              {text}
            </li>
          ))}
        </ul>
      </div>

      <section className={`${PAGE_WIDTH_CLASS} grid gap-6 py-12 lg:grid-cols-2 lg:gap-10 lg:py-16`}>
        <div>
          <h2 className={SECTION_TITLE_CLASS}>How answers are made</h2>
          <p className="text-text-secondary mt-3 max-w-[48ch] text-base leading-relaxed">
            We do not give the car a score, and we do not estimate repair prices. A check of a car
            starts with its official records. A quote or a rights check starts with what you type.
          </p>
        </div>
        <ol className="border-border-primary border-b">
          {STEPS.map(({ Icon, title, text }) => (
            <li key={title} className="border-border-primary flex gap-4 border-t py-5">
              <IconTile Icon={Icon} />
              <div className="flex flex-col gap-1">
                <h3 className="text-text-primary text-lg font-semibold">{title}</h3>
                <p className="text-text-secondary text-base leading-relaxed">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="dark-panel brand-band bg-bg-primary text-text-primary">
        <div className={`${PAGE_WIDTH_CLASS} py-12 lg:py-16`}>
          <h2 className={SECTION_TITLE_CLASS}>See where the faults are</h2>
          <p className="text-text-secondary mt-3 max-w-[56ch] text-base leading-relaxed">
            Kerbscope marks up to six items from the last MOT on a picture of the car, and lists
            them all. If a tester&apos;s words do not say where a fault is, we say so.
          </p>
          <ul className="mt-8 grid gap-8 md:grid-cols-3">
            {CARS.map(({ image, title, text }) => (
              <li key={title} className="flex flex-col gap-2">
                <Image
                  src={image}
                  alt=""
                  sizes="(min-width: 768px) 380px, 240px"
                  className="aspect-[16/9] w-56 object-contain object-left-bottom md:w-full"
                />
                <h3 className="text-accent-primary text-lg font-semibold text-balance">{title}</h3>
                <p className="text-text-secondary text-sm leading-relaxed">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className={`${PAGE_WIDTH_CLASS} grid gap-10 py-12 lg:grid-cols-2 lg:py-16`}>
        <section>
          <h2 className={`${SECTION_TITLE_CLASS} mb-5`}>Our main sources</h2>
          <ul>
            {SOURCES.map(({ name, href, text }) => (
              <Entry
                key={name}
                title={
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-text-link inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    {name}
                  </a>
                }
              >
                {text}
              </Entry>
            ))}
          </ul>
        </section>
        <section>
          <h2 className={`${SECTION_TITLE_CLASS} mb-5`}>What we do not check</h2>
          <ul>
            {NOT_CHECKED.map(({ title, text }) => (
              <Entry key={title} title={title}>
                {text}
              </Entry>
            ))}
          </ul>
        </section>
        <section className="flex max-w-2xl flex-col gap-4">
          <h2 className={SECTION_TITLE_CLASS}>Who made Kerbscope</h2>
          <div className="text-text-secondary flex flex-col gap-3 text-base leading-relaxed">
            <p>Kerbscope is made in the UK by one independent maker.</p>
            <p>
              A car&apos;s MOT history is free to look up, but it may be hard to read and visualise.
              Kerbscope puts it in plain English, whether you own the car or are thinking of buying
              it. It can also check the sums on a garage quote, and explain your rights if a car
              from a dealer has a fault.
            </p>
            <p>Kerbscope is not part of DVLA, DVSA or any car dealer.</p>
            <p>
              Found a mistake, or have an idea? Write to <EmailLink />.
            </p>
          </div>
        </section>
      </div>
    </PageFrame>
  );
}
