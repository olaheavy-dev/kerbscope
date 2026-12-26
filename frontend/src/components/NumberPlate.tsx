export function NumberPlate({
  plate,
  isCompact = false,
}: {
  plate: string;
  /** Smaller on a phone, where two stand side by side. */
  isCompact?: boolean;
}) {
  return (
    <span className="bg-plate-bg inline-flex shrink-0 items-stretch overflow-hidden rounded-sm">
      <span
        aria-hidden="true"
        className={`bg-plate-blue flex items-center text-xs font-bold text-white ${isCompact ? "px-1.5 sm:px-2" : "px-2"}`}
      >
        UK
      </span>
      <span
        className={`text-plate-ink py-1.5 font-mono text-base font-bold tracking-wider whitespace-nowrap ${isCompact ? "px-2 sm:px-3" : "px-3"}`}
      >
        {plate}
      </span>
    </span>
  );
}
