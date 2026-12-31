import { useId } from "react";

import { GuideText } from "@/components/chat/GuideText";
import { ChevronDownIcon, EarlierIcon, NotKnownIcon } from "@/components/Icons";
import type { EarlierFact } from "@/lib/vehicles/auditClient";

// The checked fact of an earlier question, for a new one such as "is that dangerous?" (#590). The owner chose "Earlier
// fact first". The two sentences are the same as in backend/src/Kerbscope.Agents/Harness/EarlierFact.cs.

const TITLE = "About your earlier question";
const NO_ANSWER = "Kerbscope could not find a checked answer to your new question.";
const LONGEST = 60;
/** How much stays in front of the subject, when the cut would lose the subject. */
const BEFORE = 20;

interface Props {
  fact: EarlierFact;
  /** The person's own words, which only this page has. */
  question?: string;
}

/** One entry for each letter or picture that a person sees, so that no cut goes through one. */
const lettersOf = (text: string) =>
  Array.from(new Intl.Segmenter("en-GB").segment(text), ({ segment }) => segment);

/**
 * About 60 letters of the question, cut between two words. When what it is about comes later, such as "P0420" at the end of
 * a long story, the part around that shows.
 */
export function shortQuote(question: string, names: string): string {
  if (lettersOf(question).length <= LONGEST) return `“${question}”`;
  const at = question.toLowerCase().indexOf(names.toLowerCase());
  const start = question.slice(0, Math.max(0, at));
  const isLate = lettersOf(start + names).length > LONGEST;
  const before = isLate
    ? lettersOf(start)
        .slice(-BEFORE)
        .join("")
        .replace(/^\S*\s*/, "")
    : "";
  const shown = isLate ? before + question.slice(at) : question;
  const letters = lettersOf(shown);
  if (letters.length <= LONGEST) return `“…${shown}”`;
  const whole = letters
    .slice(0, LONGEST + 1)
    .join("")
    .replace(/\s+\S*$/, "");
  return `“${isLate ? "…" : ""}${lettersOf(whole).slice(0, LONGEST).join("")}…”`;
}

function Fact({ fact: { code, guide } }: { fact: EarlierFact }) {
  const title = code?.title ?? (guide?.words.length === 1 ? guide.words[0]!.title : null);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {title ? (
        <h3 className="text-text-primary text-base leading-snug font-bold break-words">{title}</h3>
      ) : null}
      {code ? (
        <>
          <p className="text-text-primary max-w-[68ch] text-base leading-relaxed break-words">
            {code.text}
          </p>
          <p className="text-text-secondary text-sm break-words">{code.source}</p>
        </>
      ) : null}
      {/* Only rules of the MOT manual get here, and all of it is on GOV.UK. The owner approved these words. */}
      {guide ? (
        <GuideText guide={guide} sourceName={`${guide.citation.sectionRef}, on GOV.UK`} />
      ) : null}
    </div>
  );
}

/** The new question names nothing, so the earlier fact is open and comes first. */
export function EarlierFirst({ fact, question }: Props) {
  const id = useId();
  return (
    <>
      <section
        aria-labelledby={id}
        className="border-border-primary bg-bg-primary @container min-w-0 overflow-hidden rounded-md border"
      >
        <div className="bg-accent-soft flex items-start gap-3 px-4 py-3 @max-[12rem]:flex-col @max-[12rem]:gap-1.5 @max-[12rem]:px-1.5">
          <EarlierIcon className="text-accent-primary mt-0.5 h-5 w-5 shrink-0" />
          <div className="max-w-full min-w-0 flex-1">
            <h2 id={id} className="text-text-primary text-base font-bold break-words">
              {TITLE}
            </h2>
            {question ? (
              <p className="text-text-primary text-sm break-words">
                {shortQuote(question, fact.names)}
              </p>
            ) : null}
          </div>
        </div>
        <div className="p-4 @max-[12rem]:p-1.5">
          <Fact fact={fact} />
        </div>
      </section>
      {fact.saysNoAnswer ? (
        <div className="@container">
          <p className="text-text-primary flex items-start gap-3 px-4 text-base leading-relaxed @max-[12rem]:flex-col @max-[12rem]:gap-1.5 @max-[12rem]:px-1.5">
            <NotKnownIcon className="text-text-secondary mt-0.5 h-5.5 w-5.5 shrink-0" />
            <span className="max-w-full min-w-0 flex-1">{NO_ANSWER}</span>
          </p>
        </div>
      ) : null}
    </>
  );
}

/** The new question has an answer of its own, so the earlier fact is a closed row under it, like "Is a record wrong?". */
export function EarlierRow({ fact, question }: Props) {
  return (
    <details className="border-border-primary bg-bg-primary group @container min-w-0 rounded-md border">
      <summary className="hover:bg-surface-hover flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-md px-4 py-2 focus-visible:-outline-offset-2 @max-[12rem]:flex-wrap @max-[12rem]:gap-1.5 @max-[12rem]:px-1 [&::-webkit-details-marker]:hidden">
        <EarlierIcon className="text-accent-primary h-5 w-5 shrink-0" />
        {/* Below the two icons when it is narrow. */}
        <span className="min-w-0 flex-1 break-words @max-[12rem]:order-last @max-[12rem]:basis-full">
          <span className="text-text-primary block text-base leading-snug font-semibold">
            {TITLE}
          </span>{" "}
          {question ? (
            <span className="text-text-secondary block text-sm">
              {shortQuote(question, fact.names)}
            </span>
          ) : null}
        </span>
        <ChevronDownIcon className="text-text-secondary ml-auto h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="border-border-primary border-t p-4 @max-[12rem]:px-0.5 @max-[12rem]:py-2">
        <Fact fact={fact} />
      </div>
    </details>
  );
}
