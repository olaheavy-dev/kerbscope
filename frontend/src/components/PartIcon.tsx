import { type CarPart, PART_DRAWINGS } from "@/components/partDrawings";

/** The picture of a car part. Its name always stands beside it, so a screen reader does not hear the picture. */
export function PartIcon({
  part,
  className = "h-4 w-4 shrink-0",
}: {
  part: CarPart;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-part={part}
    >
      <path d={PART_DRAWINGS[part]} />
    </svg>
  );
}
