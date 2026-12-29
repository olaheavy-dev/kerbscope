import { type ComponentType, type ReactNode, useEffect, useId, useRef } from "react";

import { CARD_CLASS, LINK_CLASS, MAIN_CHIP_CLASS } from "@/components/chat/cardClasses";
import { LargeWindow } from "@/components/DetailsDialog";
import {
  CarIcon,
  ExpandIcon,
  FontIcon,
  LinkOutIcon,
  PencilIcon,
  PictureIcon,
  RecordIcon,
} from "@/components/Icons";
import { IconTile } from "@/components/IconTile";
import {
  CREDIT_GROUPS,
  type Credit,
  type CreditGroup,
  LICENCES,
  type Source,
} from "@/lib/credits/credits";

const ICONS: Record<CreditGroup["id"], ComponentType<{ className?: string }>> = {
  pictures: PictureIcon,
  cars: CarIcon,
  records: RecordIcon,
  fonts: FontIcon,
  icons: PencilIcon,
};

/** Who made what: a short card, and the full credits in the large window, which opens by itself the first time. */
export function CreditsCard() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasOpenedRef = useRef(false);

  // Next.js can hide this page and show it again, and React runs this twice in development.
  useEffect(() => {
    let isShown = true;
    void Promise.resolve().then(() => {
      if (!isShown || wasOpenedRef.current) return;
      wasOpenedRef.current = true;
      buttonRef.current?.click();
    });
    return () => {
      isShown = false;
    };
  }, []);

  return (
    <article aria-label="Credits" className={CARD_CLASS}>
      <h2 className="text-text-primary text-xl leading-tight font-bold sm:text-2xl">
        Credits and sources
      </h2>
      <ul className="flex flex-col gap-3">
        {CREDIT_GROUPS.map(({ id, title, short }) => {
          const Icon = ICONS[id];
          return (
            <li key={id} className="flex items-start gap-3 text-base">
              <Icon className="text-accent-primary mt-0.5 h-5 w-5 shrink-0" />
              <p className="text-text-secondary min-w-0">
                <span className="text-text-primary font-semibold">{title}:</span> {short}
              </p>
            </li>
          );
        })}
      </ul>
      <LargeWindow
        title="Credits"
        trigger={(open) => (
          <button
            ref={buttonRef}
            type="button"
            aria-haspopup="dialog"
            onClick={(event) => open(event)}
            className={`${MAIN_CHIP_CLASS} justify-center sm:self-start`}
          >
            <ExpandIcon />
            View credits
          </button>
        )}
      >
        <Credits />
      </LargeWindow>
    </article>
  );
}

/**
 * Like the credits at the end of a film: what it is on the left, who made it on the right, and one gap between the two
 * from the first line to the last. A phone has no room for two sides, so each name stands above its maker.
 */
const ROW_CLASS = "sm:grid sm:grid-cols-[minmax(0,2fr)_minmax(0,5fr)] sm:gap-x-6";
const TEXT_CLASS = "text-text-secondary text-base leading-relaxed";

function Credits() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-12 py-2 sm:gap-14 sm:py-4">
      {CREDIT_GROUPS.map((group) => (
        <Group key={group.id} group={group} />
      ))}
      <div className={ROW_CLASS}>
        <p className={`${TEXT_CLASS} sm:col-start-2`}>
          Each name belongs to its owner. A credit does not mean that the owner endorses Kerbscope.
        </p>
      </div>
    </div>
  );
}

function Group({ group: { id, title, note, licence, credits } }: { group: CreditGroup }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-5">
      <div className={`flex items-center gap-3 ${ROW_CLASS}`}>
        <span className="flex justify-end">
          <IconTile Icon={ICONS[id]} />
        </span>
        <h3
          id={headingId}
          className="text-text-primary text-2xl leading-tight font-semibold tracking-tight"
        >
          {title}
        </h3>
      </div>
      {note ? (
        <div className={ROW_CLASS}>
          <div className="sm:col-start-2">
            {licence ? (
              <LicenceLink licence={licence}>{note}</LicenceLink>
            ) : (
              <p className={TEXT_CLASS}>{note}</p>
            )}
          </div>
        </div>
      ) : null}
      <dl className="flex flex-col gap-5">
        {credits.map((credit) => (
          <Row key={credit.id} credit={credit} hasOwnLicence={!licence} />
        ))}
      </dl>
    </section>
  );
}

function Row({
  credit: { name, sources, changes },
  hasOwnLicence,
}: {
  credit: Credit;
  hasOwnLicence: boolean;
}) {
  return (
    <div className={ROW_CLASS}>
      <dt
        className={`text-text-primary text-base font-semibold sm:text-right ${sources.length > 0 ? "sm:leading-11" : "sm:leading-relaxed"}`}
      >
        {name}
      </dt>
      <dd className="min-w-0">
        {sources.map((source) => (
          <SourceLine key={source.work} source={source} hasOwnLicence={hasOwnLicence} />
        ))}
        {changes ? <p className={TEXT_CLASS}>{changes}</p> : null}
      </dd>
    </div>
  );
}

function SourceLine({
  source: { work, maker, link, licence, copyright },
  hasOwnLicence,
}: {
  source: Source;
  hasOwnLicence: boolean;
}) {
  return (
    <div className={copyright ? "pb-2" : undefined}>
      <p className="flex flex-wrap items-center gap-x-5">
        <a href={link} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
          {copyright ? work : `“${work}” by ${maker}`}
          <LinkOutIcon />
        </a>
        {hasOwnLicence ? (
          <LicenceLink licence={licence}>{LICENCES[licence].name}</LicenceLink>
        ) : null}
      </p>
      {copyright ? <p className="text-text-secondary text-sm">{copyright}</p> : null}
    </div>
  );
}

function LicenceLink({
  licence,
  children,
}: {
  licence: keyof typeof LICENCES;
  children: ReactNode;
}) {
  return (
    <a
      href={LICENCES[licence].link}
      target="_blank"
      rel="noopener noreferrer"
      className={`${LINK_CLASS} text-sm`}
    >
      {children}
    </a>
  );
}
