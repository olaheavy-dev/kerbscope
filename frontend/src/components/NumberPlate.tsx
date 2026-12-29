const SIZES = {
  usual: {
    band: "px-[min(0.5rem,2.5vw)] text-[min(0.75rem,4vw)]",
    text: "px-[min(0.75rem,3.5vw)] py-1.5 text-[min(1rem,5.2vw)] tracking-wider",
  },
  compact: {
    band: "px-[min(0.375rem,2vw)] text-[min(0.75rem,4vw)] sm:px-2",
    text: "px-[min(0.5rem,2.5vw)] py-1.5 text-[min(1rem,4.5vw)] tracking-wider sm:px-3",
  },
  /** For the report card: on a very narrow card, or with very large letters, the plate still fits. */
  card: {
    band: "px-1.5 text-[min(0.75rem,7cqi)]",
    text: "px-2 py-1.5 text-[min(1rem,9.5cqi)] tracking-wider",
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
    <span className="bg-plate-bg inline-flex max-w-full shrink-0 items-stretch overflow-hidden rounded-sm">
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
