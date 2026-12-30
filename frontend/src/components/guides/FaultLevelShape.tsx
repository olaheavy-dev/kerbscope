/**
 * One shape for each level of fault, so that colour is never the only sign. The word always stands beside it, so a
 * screen reader does not hear the shape. Minor and advisory have one colour, as in the chat and the reports
 * (severityTone), and differ by shape.
 */
const LEVELS = {
  dangerous: {
    colour: "text-status-danger",
    fill: "M8 2h8l6 6v8l-6 6H8l-6-6V8Z",
    mark: "M9 9l6 6M15 9l-6 6",
  },
  major: {
    colour: "text-status-major",
    fill: "M12 2.5 23 21.5H1Z",
    mark: "M12 9.5v5M12 18h.01",
  },
  minor: {
    colour: "text-status-warning",
    fill: "M12 1 23 12 12 23 1 12Z",
    mark: "M12 7v6M12 16.5h.01",
  },
  advisory: {
    colour: "text-status-warning",
    fill: "M1.5 12a10.5 10.5 0 1 0 21 0a10.5 10.5 0 1 0-21 0Z",
    mark: "M12 11v6M12 7.2h.01",
  },
} as const;

export type FaultLevel = keyof typeof LEVELS;
export const FAULT_LEVELS = Object.keys(LEVELS) as FaultLevel[];

export function FaultLevelShape({
  level,
  className = "h-7 w-7",
}: {
  level: FaultLevel;
  className?: string;
}) {
  const { colour, fill, mark } = LEVELS[level];
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-level={level}
      className={`shrink-0 ${colour} ${className}`}
    >
      <path d={fill} fill="currentColor" />
      <path
        d={mark}
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        className="stroke-bg-secondary"
      />
    </svg>
  );
}
