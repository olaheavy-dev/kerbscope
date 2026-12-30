import { GuideDrawing } from "@/components/guides/GuideParts";
import { PART_DRAWINGS } from "@/components/partDrawings";

/** The year of each test, and how high its mileage stands. There is no test in 2023. */
const BEFORE_GAP = [
  [30, 128],
  [68, 114],
  [106, 100],
  [144, 86],
  [182, 72],
] as const;
const AFTER_GAP = [
  [258, 44],
  [296, 30],
  [334, 66],
] as const;
const YEARS = [2018, 2020, 2022, 2024, 2026];

const line = (points: readonly (readonly [number, number])[]) =>
  `M${points.map((point) => point.join(" ")).join("L")}`;

function Mark({ number, x, y }: { number: number; x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="12" className="fill-cta-bg" />
      <text x={x} y={y + 5} textAnchor="middle" className="fill-cta-ink text-[14px] font-bold">
        {number}
      </text>
    </g>
  );
}

/** A mileage line with the four things of the guide on it. Each number is on a card under the drawing. */
export function HistoryDrawing() {
  return (
    <GuideDrawing
      label="An example of a car's mileage at each yearly MOT from 2018 to 2026. 1: the same brake fault is on the tests of 2020 and 2021. 2: a fail and a pass on the same day in 2022. 3: no test in 2023. 4: the mileage in 2026 is lower than in 2025."
      caption="An example, not a real car. Each number matches a card below."
    >
      <svg viewBox="0 0 364 196" aria-hidden="true" className="mx-auto h-auto w-full max-w-150">
        <text x="8" y="16" className="fill-text-secondary text-[13px]">
          Mileage
        </text>
        <path
          d="M12 26V168H356"
          fill="none"
          strokeWidth="1.5"
          className="stroke-border-secondary"
        />
        {YEARS.map((year, index) => (
          <text
            key={year}
            x={30 + index * 76}
            y="187"
            textAnchor="middle"
            className="fill-text-secondary text-[13px]"
          >
            {year}
          </text>
        ))}

        <g fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d={line(BEFORE_GAP)} className="stroke-accent-primary" />
          <path d={line(AFTER_GAP.slice(0, 2))} className="stroke-accent-primary" />
          <path
            d="M182 72L258 44"
            strokeWidth="2"
            strokeDasharray="1 7"
            className="stroke-text-secondary"
          />
          <path
            d={line(AFTER_GAP.slice(1))}
            strokeDasharray="6 7"
            className="stroke-status-danger"
          />
        </g>
        {[...BEFORE_GAP.slice(0, 4), ...AFTER_GAP.slice(0, 2)].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="5.5" className="fill-accent-primary" />
        ))}

        {/* 1: the same part under two tests, in the amber of an advisory. */}
        {[106, 144].map((x) => (
          <g key={x}>
            <rect x={x - 13} y="109" width="26" height="26" rx="6" className="fill-bg-tertiary" />
            <path
              d={PART_DRAWINGS.brakes}
              transform={`translate(${x - 9} 113) scale(0.75)`}
              fill="none"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-status-warning"
            />
          </g>
        ))}
        <path d="M119 122H131" strokeWidth="2" className="stroke-status-warning" />
        <Mark number={1} x={125} y={150} />

        {/* 2: a fail, then a pass, at one test. */}
        <path
          d="M178.3 63h7.4l5.3 5.3v7.4l-5.3 5.3h-7.4l-5.3-5.3v-7.4Z"
          className="fill-status-danger"
        />
        <circle cx="182" cy="48" r="9" className="fill-status-success" />
        <path
          d="M179 69l6 6M185 69l-6 6M178 48l3 3 5.5-6"
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-bg-secondary"
        />
        <Mark number={2} x={182} y={102} />

        {/* 3: the year with no test. */}
        <circle
          cx="220"
          cy="58"
          r="8"
          strokeWidth="2"
          strokeDasharray="3 3.3"
          className="fill-bg-secondary stroke-text-secondary"
        />
        <Mark number={3} x={220} y={88} />

        {/* 4: a lower number than the year before. */}
        <circle cx="334" cy="66" r="5.5" className="fill-status-danger" />
        <Mark number={4} x={334} y={92} />
      </svg>
    </GuideDrawing>
  );
}
