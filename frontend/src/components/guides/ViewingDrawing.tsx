import { DrawingNumber, GuideDrawing } from "@/components/guides/GuideParts";

const PLACES = ["Logbook", "VIN", "Bonnet", "Warning lights and mileage", "Brakes"];

function Mark({ number, x, y, to }: { number: number; x: number; y: number; to?: string }) {
  return (
    <g>
      {to ? (
        <path
          d={`M${x} ${y}L${to}`}
          strokeWidth="1.75"
          strokeLinecap="round"
          className="stroke-accent-primary"
        />
      ) : null}
      <circle cx={x} cy={y} r="13" className="fill-cta-bg" />
      <text x={x} y={y + 5} textAnchor="middle" className="fill-cta-ink text-[15px] font-bold">
        {number}
      </text>
    </g>
  );
}

/** Where to look on the car, and the four stops of the visit, which lead to their parts of the guide. */
export function ViewingDrawing({ stops }: { stops: readonly { id: string; name: string }[] }) {
  return (
    <GuideDrawing label="A car from the side with five numbered places to look: 1, the logbook in the seller's hand. 2, the VIN, stamped on the car's body. 3, the bonnet. 4, the dashboard, with its warning lights and mileage. 5, the brakes, behind the wheel.">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-7">
        <svg
          viewBox="0 0 364 190"
          aria-hidden="true"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-auto w-full max-w-120 min-w-0 sm:flex-1"
        >
          <path d="M4 172H360" strokeWidth="2" className="stroke-border-secondary" />

          {/* The logbook in a hand. */}
          <g strokeWidth="2.25" className="stroke-text-primary">
            <path d="M14 70h36l9 9v53H14Z" className="fill-bg-secondary" />
            <path d="M50 70v9h9" />
            <path
              d="M22 104h29M22 113h29M22 122h12"
              strokeWidth="2"
              className="stroke-border-secondary"
            />
            {/* The thumb is over the paper. */}
            <path
              d="M25 171v-19c0-7 3-11 8-16l8-17c3-5 10-2 9 4l-3 12h5c6 0 9 4 9 9v6c0 7-3 11-8 14v7"
              className="fill-bg-secondary"
            />
          </g>
          <text x="21" y="93" className="fill-text-primary text-[13px] font-bold">
            V5C
          </text>
          <Mark number={1} x={36} y={48} to="36 70" />

          {/* The car, facing right. */}
          <g strokeWidth="3" className="stroke-text-primary">
            <path
              d="M94 152H88a8 8 0 0 1-8-8V126c0-9 6-13 15-14.5l33-6 24-24c5-5 11-7.5 19-7.5h47c8 0 14 3 19 7.5l28 25 54 8c14 2 24 11 24 23v6.5a8 8 0 0 1-8 8h-20M170 152h100"
              className="fill-accent-soft"
            />
            <path
              d="M144 106l20-19c2-2 4-3 7-3h20v22ZM203 84h13c4 0 7 1 9 3l21 19h-43Z"
              className="fill-bg-secondary"
            />
            <path d="M197 112v34M206 121h12" strokeWidth="2.25" />
            {/* The line of the bonnet, and the headlight. */}
            <path d="M262 113c18 3 34 6 47 12" strokeWidth="2.25" />
            <path
              d="M333 126c-6 0-11 2-11 5s4 5 11 5"
              strokeWidth="2.25"
              className="fill-bg-secondary"
            />
            {/* The steering wheel and the dashboard. */}
            <path d="M224 104l-7-11" strokeWidth="2.5" />
          </g>
          {[132, 298].map((x) => (
            <g key={x} className="stroke-text-primary">
              <circle cx={x} cy="152" r="21" strokeWidth="3" className="fill-bg-secondary" />
              <circle cx={x} cy="152" r="11" strokeWidth="2.25" />
              <circle cx={x} cy="152" r="2.5" strokeWidth="2.25" />
            </g>
          ))}
          {/* The brake calliper of the front wheel. */}
          <path d="M306 144.5a11 11 0 0 1 0 15" strokeWidth="5" className="stroke-accent-primary" />

          <Mark number={4} x={206} y={38} to="228 100" />
          <Mark number={2} x={254} y={52} to="249 104" />
          <Mark number={3} x={300} y={74} to="290 114" />
          <Mark number={5} x={244} y={134} to="306 152" />
        </svg>
        <ol className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-x-4 gap-y-2.5 sm:w-52 sm:shrink-0 sm:grid-cols-1">
          {PLACES.map((place, index) => (
            <li
              key={place}
              className="flex items-center gap-2.5 text-base leading-snug font-medium"
            >
              <DrawingNumber>{index + 1}</DrawingNumber>
              <span className="min-w-0">{place}</span>
            </li>
          ))}
        </ol>
      </div>
      {/* The road of the visit. */}
      <ol className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(4.25rem,1fr))]">
        {stops.map(({ id, name }) => (
          <li key={id} className="border-border-secondary relative border-t-2 pt-2">
            <span
              aria-hidden="true"
              className="bg-bg-secondary border-accent-primary absolute -top-[9px] left-0 h-4 w-4 rounded-full border-[3px]"
            />
            <a
              href={`#${id}`}
              className="text-text-link flex min-h-11 items-start pt-1 pr-3 text-[0.9375rem] leading-snug font-semibold underline underline-offset-4 hover:decoration-2"
            >
              {name}
            </a>
          </li>
        ))}
      </ol>
    </GuideDrawing>
  );
}
