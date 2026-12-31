import { useId } from "react";

import { LINK_CLASS } from "@/components/chat/cardClasses";
import { ChevronDownIcon, EarlierIcon, LinkOutIcon, NotKnownIcon } from "@/components/Icons";
import type { EarlierFact } from "@/lib/vehicles/auditClient";

// The checked fact of an earlier question, for a new one such as "is that dangerous?" (#590). The owner chose "Earlier
// fact first". The two sentences are the same as in backend/src/Kerbscope.Agents/Harness/EarlierFact.cs.

const TITLE = "About your earlier question";
const NO_ANSWER = "Kerbscope could not find a checked answer to this question.";
const LONGEST = 60;

interface Props {
  fact: EarlierFact;
  /** The person's own words, which only this page has. */
  question?: string;
}

/** Cut between two words, so that no half word shows. */
export const shortQuote = (question: string) =>
  `“${
    question.length > LONGEST
      ? `${question
          .slice(0, LONGEST + 1)
          .replace(/\s+\S*$/, "")
          .slice(0, LONGEST)}…`
      : question
  }”`;

/** The MOT manual has numbers that a person can look up. The names of our other guides are only for us. */
function sourceName({ sectionRef, canonicalUrl }: NonNullable<EarlierFact["citation"]>): string {
  const { hostname } = new URL(canonicalUrl);
  const site = hostname === "www.gov.uk" ? "GOV.UK" : hostname.replace(/^www\./, "");
  return sectionRef.startsWith("MOT ") ? `${sectionRef}, on ${site}` : site;
}

function Fact({ fact: { title, text, source, citation } }: { fact: EarlierFact }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-text-primary text-base leading-snug font-bold break-words">{title}</p>
      <p className="text-text-primary max-w-[68ch] text-base leading-relaxed break-words">{text}</p>
      {citation ? (
        <div>
          <a
            href={citation.canonicalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${LINK_CLASS} text-sm`}
          >
            {sourceName(citation)}
            <LinkOutIcon className="h-4 w-4" />
          </a>
          <p className="text-text-secondary text-xs">
            {citation.licence === "OGL-3.0" ? "Open Government Licence v3.0" : citation.licence}
          </p>
        </div>
      ) : (
        <p className="text-text-secondary text-sm">{source}</p>
      )}
    </div>
  );
}

/** Nothing answers the new question, so the earlier fact is open and comes first. */
export function EarlierFirst({ fact, question }: Props) {
  const id = useId();
  return (
    <>
      <section
        aria-labelledby={id}
        className="border-border-primary bg-bg-primary overflow-hidden rounded-md border"
      >
        <div className="bg-accent-soft flex items-start gap-3 px-4 py-3">
          <EarlierIcon className="text-accent-primary mt-0.5 h-5.5 w-5.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <h2 id={id} className="text-text-primary text-base font-bold">
              {TITLE}
            </h2>
            {question ? (
              <p className="text-text-primary text-sm break-words">{shortQuote(question)}</p>
            ) : null}
          </div>
        </div>
        <div className="p-4">
          <Fact fact={fact} />
        </div>
      </section>
      {/* A guide can hold the answer to the new question. The meaning of a fault code does not. */}
      {fact.citation ? null : (
        <p className="text-text-primary flex items-start gap-3 px-4 text-base leading-relaxed">
          <NotKnownIcon className="text-text-secondary mt-0.5 h-5.5 w-5.5 shrink-0" />
          <span className="min-w-0 flex-1">{NO_ANSWER}</span>
        </p>
      )}
    </>
  );
}

/** The new question has an answer of its own, so the earlier fact is a closed row under it. */
export function EarlierRow({ fact, question }: Props) {
  return (
    <details className="border-border-primary bg-bg-primary group min-w-0 rounded-md border">
      <summary className="hover:bg-surface-hover flex min-h-12 cursor-pointer list-none items-start gap-3 rounded-md p-4 [&::-webkit-details-marker]:hidden">
        <EarlierIcon className="text-accent-primary mt-0.5 h-5.5 w-5.5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="text-text-primary block text-base font-semibold">{TITLE}</span>{" "}
          {question ? (
            <span className="text-text-secondary block text-sm break-words">
              {shortQuote(question)}
            </span>
          ) : null}
        </span>
        <ChevronDownIcon className="text-text-secondary mt-1 h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="pt-2 pr-4 pb-4 pl-12.5">
        <Fact fact={fact} />
      </div>
    </details>
  );
}
