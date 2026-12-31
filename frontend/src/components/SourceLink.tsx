import { LinkOutIcon } from "@/components/Icons";
import type { KnowledgeCitation } from "@/lib/vehicles/auditClient";

/** A link to an official source, with its licence by name. */
export function SourceLink({
  citation,
  name = `${citation.title} (${citation.sectionRef})`,
}: {
  citation: KnowledgeCitation;
  name?: string;
}) {
  return (
    <>
      {citation.canonicalUrl ? (
        <a
          href={citation.canonicalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-text-link inline-flex min-h-11 items-center underline underline-offset-2"
        >
          {name}
          <LinkOutIcon className="ml-1.5 inline h-4 w-4 shrink-0" />
        </a>
      ) : (
        <span className="text-text-secondary">{name}</span>
      )}
      {citation.licence ? (
        <span className="text-text-secondary block text-xs">
          {citation.licence === "OGL-3.0" ? "Open Government Licence v3.0" : citation.licence}
        </span>
      ) : null}
    </>
  );
}
