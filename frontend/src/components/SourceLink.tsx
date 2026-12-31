import { LinkOutIcon } from "@/components/Icons";
import { sourceName } from "@/lib/assistant/notes";
import type { KnowledgeCitation } from "@/lib/vehicles/auditClient";

/** A link to an official page, in a new tab. */
export function OfficialLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-text-link inline-flex min-h-11 items-center underline underline-offset-2"
    >
      {children}
      <LinkOutIcon className="ml-1.5 inline h-4 w-4 shrink-0" />
    </a>
  );
}

/** A link to an official source, with its licence by name. */
export function SourceLink({
  citation,
  name = sourceName(citation.title, citation.sectionRef),
}: {
  citation: KnowledgeCitation;
  name?: string;
}) {
  // Our own notes have a licence that means nothing to a visitor. Their link is the official page.
  const isOurs = citation.licence === "kerbscope-curated";
  return (
    <>
      {citation.canonicalUrl ? (
        <OfficialLink href={citation.canonicalUrl}>{name}</OfficialLink>
      ) : (
        <span className="text-text-secondary">{name}</span>
      )}
      {citation.licence && !isOurs ? (
        <span className="text-text-secondary block text-xs">
          {citation.licence === "OGL-3.0" ? "Open Government Licence v3.0" : citation.licence}
        </span>
      ) : null}
    </>
  );
}
