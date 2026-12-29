/** The body of the logo's car, with its window cut out. Fill it with the "evenodd" rule. */
export const LOGO_CAR_BODY =
  "M6.8 23.2L10.6 18.2C11.4 17.1 12.7 16.5 14.1 16.5H22.2C23.5 16.5 24.7 17.1 25.6 18.1L28.4 21.2H31.2C32.4 21.2 33.4 22.2 33.4 23.4V25.8C33.4 26.5 32.8 27 32.1 27H30.5C30.1 25 28.4 23.5 26.3 23.5C24.2 23.5 22.5 25 22.1 27H16.2C15.8 25 14.1 23.5 12 23.5C9.9 23.5 8.2 25 7.8 27H6.5C5.8 27 5.3 26.5 5.3 25.8V24.2C5.3 23.7 5.6 23.3 6.1 23.2H6.8ZM13.9 18.9L11.7 21.6H23.2L21.1 18.9H13.9Z";
/** The logo's beam of light. The report card draws it large, behind the car. */
export const LOGO_BEAM = "M29.8 4.2L33.8 7.6L26.5 31.2H4.8L29.8 4.2Z";

/**
 * A car in a beam of light (docs/design-review/2026-review/logo, direction A). The browser tab and
 * phone icons in src/app are drawn from the same shapes.
 */
export function LogoSymbol({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 38 36" className={className} aria-hidden="true">
      <rect x="1" y="1" width="36" height="34" rx="8" className="fill-logo-badge" />
      <path d={LOGO_BEAM} className="fill-logo-beam" />
      <g className="fill-logo-car">
        <path fillRule="evenodd" d={LOGO_CAR_BODY} />
        <circle cx="12" cy="27.2" r="2.2" />
        <circle cx="26.3" cy="27.2" r="2.2" />
      </g>
    </svg>
  );
}
