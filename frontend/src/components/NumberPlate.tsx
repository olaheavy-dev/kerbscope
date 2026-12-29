const SIZES = {
  usual: { band: "px-2 text-xs", text: "px-3 py-1.5 text-base tracking-wider" },
  compact: {
    band: "px-1.5 text-xs sm:px-2",
    text: "px-2 py-1.5 text-base tracking-wider sm:px-3",
  },
  small: { band: "px-1 text-[0.625rem]", text: "px-1.5 py-0.5 text-sm tracking-wide" },
};

/** The one number plate of the site: yellow, with the blue band. */
export function NumberPlate({
  plate,
  size = "usual",
}: {
  plate: string;
  /** "compact" is narrower on a phone, where two stand side by side. "small" is for a line of text. */
  size?: keyof typeof SIZES;
}) {
  return (
    <span className="bg-plate-bg inline-flex shrink-0 items-stretch overflow-hidden rounded-sm">
      <span
        aria-hidden="true"
        className={`bg-plate-blue flex items-center font-bold text-white ${SIZES[size].band}`}
      >
        UK
      </span>
      <span className={`text-plate-ink font-mono font-bold whitespace-nowrap ${SIZES[size].text}`}>
        {plate}
      </span>
    </span>
  );
}
