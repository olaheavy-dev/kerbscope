import type { Metadata } from "next";
import Image from "next/image";

import privacyPicture from "@/assets/privacy-hero.webp";
import { FolderIcon, PlateIcon, SettingsIcon, SpeechIcon } from "@/components/Icons";
import { IconTile } from "@/components/IconTile";
import {
  EmailLink,
  MoreRow,
  PAGE_TITLE_CLASS,
  PAGE_WIDTH_CLASS,
  PageFrame,
  SECTION_TITLE_CLASS,
  ToWrite,
} from "@/components/PageParts";

export const metadata: Metadata = {
  title: "Privacy policy | Kerbscope",
  description: "What happens to your number plate and your question.",
  // A draft until the owner fills in the marked places (#201).
  robots: { index: false },
};

const SUMMARY = [
  {
    Icon: PlateIcon,
    title: "Your number plate",
    text: "Goes to DVLA and DVSA, to get the car's records. We keep their answers in memory for up to 24 hours.",
  },
  {
    Icon: SpeechIcon,
    title: "Your question",
    text: "Can go to an AI provider, which chooses the topic and which facts to show. We remove the number plate of the car you checked.",
  },
  {
    Icon: SettingsIcon,
    title: "Your preferences",
    text: "Your browser keeps your display setting and your progress on viewing checklists, with the number plates of those cars. We do not use cookies.",
  },
  {
    Icon: FolderIcon,
    title: "Saved checks",
    text: "We do not save your checks or questions.",
  },
];

const LINK_CLASS = "text-text-link inline py-3 font-semibold underline underline-offset-4";

/** Every sentence here must be true in the code. Change it together with what it describes. */
export default function PrivacyPage() {
  return (
    <PageFrame>
      <div className={`${PAGE_WIDTH_CLASS} pt-6 pb-16 sm:pt-10`}>
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-10">
          <Image
            src={privacyPicture}
            alt=""
            sizes="(min-width: 1024px) 520px, 288px"
            className="mx-auto h-auto w-72 max-w-full lg:order-last lg:w-full"
            preload
          />
          <div>
            <h1 className={PAGE_TITLE_CLASS}>Privacy policy</h1>
            <p className="text-text-secondary mt-3 max-w-[56ch] text-base leading-relaxed sm:text-lg">
              How Kerbscope uses your information. This page is a draft: the marked places are still
              to be completed.
            </p>
          </div>
        </div>

        <section className="mt-10">
          <h2 className={SECTION_TITLE_CLASS}>At a glance</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SUMMARY.map(({ Icon, title, text }) => (
              <li
                key={title}
                className="border-border-primary bg-bg-secondary flex flex-col gap-2 rounded-lg border p-5"
              >
                <IconTile Icon={Icon} />
                <h3 className="text-text-primary text-lg font-semibold">{title}</h3>
                <p className="text-text-secondary text-base leading-relaxed">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-14">
          <h2 className={SECTION_TITLE_CLASS}>The details</h2>
          <div className="border-border-primary mt-5 border-t">
            <MoreRow title="Checking a car" note="Kept for up to 24 hours" isOpen>
              <p>
                When you check a car, we send its number plate to DVLA and DVSA. They send back the
                car&apos;s details and its MOT tests.
              </p>
              <p>
                We keep their answers in our server&apos;s memory for up to 24 hours, so that we do
                not ask twice. You do not need to give your name to check a car.
              </p>
              <p>Kerbscope does not put your number plate in the address of a page.</p>
            </MoreRow>
            <MoreRow title="Asking a question" note="Can go to an AI provider">
              <p>
                An AI provider can get your question and the facts that we checked for it. These
                are, for example, the car&apos;s make and model, its MOT dates, mileage and faults,
                and parts of our guides. Its AI chooses the topic and which facts to show. It does
                not write the answer.
              </p>
              <p>
                Before that, we remove the number plate of the car you checked, and most other text
                that looks like one. We can miss some, and we cannot find every personal detail. So
                please do not type your name, address or phone number.
              </p>
            </MoreRow>
            <MoreRow title="Your IP address" note="Used for limits">
              <p>
                We use your IP address to limit how much one visitor can check, ask and rate. We
                turn it into a code, and our server counts against the code in its memory. The
                counts start again each day. We do not save the address or the code. People who
                share an IP address share these limits.
              </p>
            </MoreRow>
            <MoreRow title="Quotes, rights and letters" note="Not saved">
              <p>
                The lines of a quote and the dates for your rights go to our server to be checked.
                We do not save them, and the AI does not get them. A number plate that you type
                there goes to DVLA and DVSA, as above.
              </p>
              <p>
                The names and addresses in a letter to a dealer stay in your browser, which writes
                the letter. They are cleared when you close the page. We never send a letter or a
                message for you.
              </p>
            </MoreRow>
            <MoreRow title="Your ratings" note="Kept for 90 days">
              <p>
                If you press Yes or No under an answer, we save the topic, your choice, any reasons
                that you pick and the day. We also save which kinds of fact the answer showed, such
                as the latest MOT, but not what they said.
              </p>
              <p>
                We do not save your question, the answer or a number plate, and we do not save the
                time with it. We save the rating with a random reference that our page makes, so
                that it never counts twice. We delete the rating and its reference after 90 days.
              </p>
              <p>
                We keep no name or account with it. Even so, when few people use the site, it could
                be matched with a question that a signed in person saved.
              </p>
            </MoreRow>
            <MoreRow title="Your preferences" note="Kept in your browser">
              <p>
                If you choose the light or dark display, your browser keeps that setting for your
                next visit. To remove it, clear this site&apos;s data in your browser.
              </p>
              <p>
                If you use a viewing checklist, your browser keeps your progress for the last 10
                cars, with each car&apos;s number plate and the date of its last MOT. We do not
                receive this information. To remove it, untick the items or clear this site&apos;s
                data.
              </p>
            </MoreRow>
            <MoreRow title="How well Kerbscope works" note="No plate, question or answer">
              <p>
                We use Langfuse to record how long each AI answer takes, what it costs and if it
                worked. We use Grafana to record errors. These records do not hold your number
                plate, your question or the answer.
              </p>
            </MoreRow>
            <MoreRow title="Still to be completed" note="To write before launch">
              <ToWrite>
                the company that hosts Kerbscope, where its servers are, and what its logs keep.
              </ToWrite>
              <ToWrite>
                that your browser tells us when a page breaks, and that we use your IP address to
                limit this too.
              </ToWrite>
              <ToWrite>how long the AI provider, Langfuse and Grafana keep what they get.</ToWrite>
              <ToWrite>if you have to give your data, and what happens if you do not.</ToWrite>
              <ToWrite>
                that an AI provider can also get up to three earlier questions of the same chat.
              </ToWrite>
              <ToWrite>
                the lawful reason for each use of your data, and the rights that depend on it, such
                as taking your data to another service.
              </ToWrite>
              <ToWrite>which data leaves the UK, and what protects it.</ToWrite>
            </MoreRow>
          </div>
        </section>

        <div className="mt-14 grid gap-10 lg:grid-cols-2">
          <section className="flex flex-col gap-4">
            <h2 className={SECTION_TITLE_CLASS}>Who runs Kerbscope</h2>
            <p className="text-text-secondary text-base leading-relaxed">
              Kerbscope is run from the UK. For anything about your data, email <EmailLink />.
            </p>
            <ToWrite>
              the name of the person or the company, and a postal address if the law asks for one.
            </ToWrite>
          </section>
          <section className="text-text-secondary flex flex-col gap-3 text-base leading-relaxed">
            <h2 className={SECTION_TITLE_CLASS}>Your data rights</h2>
            <p className="text-text-primary font-semibold">
              You can object to how we use your data.
            </p>
            <p>
              You can also ask us for a copy of it, and ask us to correct it, delete it or limit how
              we use it. Some of these rights depend on the reason for the use.
            </p>
            <p>
              If you are not happy with how we use your data, email <EmailLink /> with the subject
              &quot;Data complaint&quot;. Tell us what happened and what you would like us to do.
            </p>
            <p>
              We will tell you within 30 days that we have your complaint. We will look into it
              without undue delay, and then tell you the result.
            </p>
            <p>
              You can also{" "}
              <a
                href="https://ico.org.uk/make-a-complaint/"
                target="_blank"
                rel="noopener noreferrer"
                className={LINK_CLASS}
              >
                complain to the Information Commission
              </a>
              , the UK&apos;s data protection regulator.
            </p>
          </section>
        </div>
      </div>
    </PageFrame>
  );
}
