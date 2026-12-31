import { CHIP_CLASS } from "@/components/chat/cardClasses";
import { ChevronDownIcon, LinkOutIcon, RecordIcon } from "@/components/Icons";
import { OfficialLink, SourceLink } from "@/components/SourceLink";
import { splitLead } from "@/lib/assistant/lead";
import { MARKDOWN_LINK } from "@/lib/assistant/notes";
import { CONSUMER_SERVICE, NATIONS } from "@/lib/help/contacts";
import type { GuidePassage, PassageWords } from "@/lib/vehicles/auditClient";

// A passage of our sources in an answer (#539): short words that a person approved, the full rule in a closed row, and
// the official page. The API chooses the words, and the page changes none of them.

export const WORDS_CLASS =
  "text-text-primary max-w-[68ch] text-base leading-relaxed whitespace-pre-line";

/** Words of a passage, which can name an official page as a Markdown link. */
function Words({ text, className = WORDS_CLASS }: { text: string; className?: string }) {
  // Each link gives two parts more, its words and its address: text, words, address, text.
  const parts = text.split(MARKDOWN_LINK);
  return (
    // The padding of a link makes it easy to press, and moves no line.
    <p className={className}>
      {parts.map((part, index) =>
        index % 3 === 0 ? (
          part
        ) : index % 3 === 1 ? (
          <a
            key={index}
            href={parts[index + 1]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-link py-3.5 underline underline-offset-2"
          >
            {part}
          </a>
        ) : null,
      )}
    </p>
  );
}

const PartName = ({ children }: { children: string }) => (
  <h3 className="text-text-primary -mb-2 text-base font-bold">{children}</h3>
);

/** Several parts are equal, so each has its own small heading. A saved answer has only these words. */
export function HeadedWords({ words }: { words: Pick<PassageWords, "title" | "words">[] }) {
  return words.map(({ title, words: part }) => (
    <section key={title} className="flex min-w-0 flex-col gap-2">
      {title ? <PartName>{title}</PartName> : null}
      <Words text={part} />
    </section>
  ));
}

/** Where in the UK it applies. */
export function WhereInUk({ where }: { where: string }) {
  return (
    <Words text={where} className="text-text-secondary mt-1 max-w-[68ch] text-sm leading-relaxed" />
  );
}

/** The words of one part, with the pages and the free advice that belong to it. */
function Part({
  part: { title, words, links, freeAdvice },
  isLarge = false,
}: {
  part: PassageWords;
  isLarge?: boolean;
}) {
  const { lead, rest } = isLarge ? splitLead(words, true) : { lead: "", rest: words };
  return (
    <section className="flex min-w-0 flex-col gap-2">
      {title ? <PartName>{title}</PartName> : null}
      {lead ? <LeadWords>{lead}</LeadWords> : null} {rest ? <Words text={rest} /> : null}
      {links.length > 0 ? (
        <ul>
          {links.map(({ name, url }) => (
            // A name on two lines keeps the same space around it as one on a single line.
            <li key={url} className="[&>a]:py-2.5">
              <OfficialLink href={url}>{name}</OfficialLink>
            </li>
          ))}
        </ul>
      ) : null}
      {freeAdvice ? (
        <div className="flex flex-col gap-2">
          <p className="text-text-primary text-base font-semibold">{freeAdvice}</p>
          {/* We never guess where a person lives, so the service of each nation is here. */}
          <ul className="flex flex-wrap gap-2">
            {NATIONS.map((nation) => (
              <li key={nation} className="max-w-full min-w-0">
                <a
                  href={CONSUMER_SERVICE[nation].link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${CHIP_CLASS} max-w-full py-2`}
                >
                  {/* With very large letters on a small phone, one word can be wider than the card. */}
                  <span className="min-w-0 wrap-anywhere">{CONSUMER_SERVICE[nation].name}</span>
                  <LinkOutIcon />
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

export function GuideText({
  guide: { words, fullText, where, citation },
  isFirst = false,
  sourceName,
}: {
  guide: GuidePassage;
  /** Its first sentence is large, when nothing stands before it on the panel. */
  isFirst?: boolean;
  /** The words of the link to its source, when they are not its title. */
  sourceName?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 break-words">
      {/* Several parts are equal, so each has its own small heading and none has a large sentence. */}
      {words.map((part) => (
        <Part key={part.title} part={part} isLarge={isFirst && words.length === 1} />
      ))}
      {fullText ? (
        <details className="border-border-primary bg-bg-primary group @container mt-2 min-w-0 rounded-md border">
          <summary className="text-text-primary hover:bg-surface-hover flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-md px-4 py-2 text-base leading-snug font-semibold @max-[12rem]:flex-wrap @max-[12rem]:gap-1.5 @max-[12rem]:px-1 [&::-webkit-details-marker]:hidden">
            <RecordIcon className="text-accent-primary h-5 w-5 shrink-0" />
            {/* Below the two icons when it is narrow. */}
            <span className="min-w-0 flex-1 break-words @max-[12rem]:order-last @max-[12rem]:basis-full">
              Read the full rule
            </span>
            <ChevronDownIcon className="text-text-secondary ml-auto h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="border-border-primary border-t p-4 @max-[12rem]:px-0.5 @max-[12rem]:py-2">
            <Words text={fullText} />
          </div>
        </details>
      ) : null}
      {where ? <WhereInUk where={where} /> : null}
      <div className="text-sm">
        <SourceLink citation={citation} name={sourceName} />
      </div>
    </div>
  );
}

/** The first sentence of an answer in words. */
export function LeadWords({ children }: { children: string }) {
  return (
    <p className="text-text-primary max-w-[60ch] text-lg leading-normal font-semibold text-pretty sm:text-xl sm:leading-normal">
      {children}
    </p>
  );
}
