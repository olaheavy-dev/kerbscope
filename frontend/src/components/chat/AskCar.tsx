const WHEELS = [12, 26.3];

/** The car from our logo, which faces the text box. Its light comes on when there is something to ask. */
export function AskCar({
  isLit,
  isMoving,
  className,
}: {
  isLit: boolean;
  isMoving: boolean;
  className: string;
}) {
  return (
    <svg viewBox="3 14 33 16.5" aria-hidden="true" className={`-scale-x-100 ${className}`}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M6.8 23.2L10.6 18.2C11.4 17.1 12.7 16.5 14.1 16.5H22.2C23.5 16.5 24.7 17.1 25.6 18.1L28.4 21.2H31.2C32.4 21.2 33.4 22.2 33.4 23.4V25.8C33.4 26.5 32.8 27 32.1 27H30.5C30.1 25 28.4 23.5 26.3 23.5C24.2 23.5 22.5 25 22.1 27H16.2C15.8 25 14.1 23.5 12 23.5C9.9 23.5 8.2 25 7.8 27H6.5C5.8 27 5.3 26.5 5.3 25.8V24.2C5.3 23.7 5.6 23.3 6.1 23.2H6.8ZM13.9 18.9L11.7 21.6H23.2L21.1 18.9H13.9Z"
      />
      <circle
        cx={31.8}
        cy={23.7}
        r={1.6}
        // The car and the light are both pale, so the light that is on has an edge.
        strokeWidth={0.9}
        className={`transition-colors duration-200 motion-reduce:transition-none ${isLit ? "fill-logo-beam stroke-cta-bg" : "fill-cta-bg"}`}
      />
      {WHEELS.map((x) => (
        <g
          key={x}
          className={isMoving ? "animate-car-wheel motion-reduce:animate-none" : ""}
          style={{ transformOrigin: `${x}px 27.2px` }}
        >
          <circle cx={x} cy={27.2} r={2.5} fill="currentColor" />
          <path
            d={`M${x} 25.6v3.2M${x - 1.6} 27.2h3.2`}
            strokeWidth={0.8}
            className="stroke-cta-bg"
          />
        </g>
      ))}
    </svg>
  );
}
