const WHEELS = [52, 148];

/** A car on a moving road, drawn in lines. It is only a picture: the words beside it say what happens. */
export function DrivingCar({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 200 92"
      fill="none"
      strokeWidth={3.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <g className="animate-car-ride stroke-text-primary motion-reduce:animate-none">
        {/* The light in front, as in our logo. */}
        <path
          d="M184 47 L200 42 V62 L184 55 Z"
          stroke="none"
          className="fill-accent-primary"
          opacity={0.35}
        />
        <path
          d="M20 66 H15 A5 5 0 0 1 10 61 V50 C10 44 14 41 20 40 L42 36 L58 20 C61 17 65 15 70 15 H102 C107 15 111 17 114 20 L132 37 L168 42 C178 44 185 49 185 57 V61 A5 5 0 0 1 180 66 H165 M69 66 H131"
          className="fill-bg-secondary"
        />
        <path d="M54 36 L66 24 H84 V36 Z M94 24 H104 L118 36 H94 Z" className="fill-accent-soft" />
        <path d="M94 46 H102" />
      </g>
      {WHEELS.map((x) => (
        <g key={x} className="stroke-text-primary">
          <circle cx={x} cy={66} r={14} className="fill-bg-secondary" />
          <g
            className="stroke-accent-primary animate-car-wheel motion-reduce:animate-none"
            style={{ transformOrigin: `${x}px 66px` }}
          >
            <path d={`M${x} 60 V72 M${x - 6} 66 H${x + 6}`} strokeWidth={3} />
          </g>
        </g>
      ))}
      <path
        d="M4 86 H196"
        strokeDasharray="22 14"
        className="stroke-border-secondary animate-car-road motion-reduce:animate-none"
      />
    </svg>
  );
}
