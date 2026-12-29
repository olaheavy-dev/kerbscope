/**
 * Our own drawings of car parts (#385), one path each. They all sit on a 24 by 24 grid, and PartIcon draws every one
 * with the same line. A new part needs a line in the table of docs/superpowers/plans/2026-12-29-car-part-icons.md.
 */
export const PART_DRAWINGS = {
  /** A disc with its caliper. */
  brakes:
    "M14 4.9A8.2 8.2 0 1 0 14 19.1 M7.7 12a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0 -4.6 0 M10 6.9v.01 M10 17.1v.01 M4.9 12v.01 M15.2 8.3 17 5.7a2 2 0 0 1 1.6-.8 2.9 2.9 0 0 1 2.9 2.9v8.4a2.9 2.9 0 0 1-2.9 2.9 2 2 0 0 1-1.6-.8l-1.8-2.6a7 7 0 0 0 0-7.4Z",
  /** A tyre from the front, with its tread. */
  tyres:
    "M9.7 2.5h4.6a4.2 4.2 0 0 1 4.2 4.2v10.6a4.2 4.2 0 0 1-4.2 4.2H9.7a4.2 4.2 0 0 1-4.2-4.2V6.7a4.2 4.2 0 0 1 4.2-4.2Z M8.7 7.3 12 9.3l3.3-2 M8.7 11.8l3.3 2 3.3-2 M8.7 16.3l3.3 2 3.3-2",
  /** A road wheel from the side, so that it is not a flat circle like the steering wheel. */
  wheels:
    "M9 3c3.6 0 6.5 4 6.5 9S12.6 21 9 21s-6.5-4-6.5-9S5.4 3 9 3Z M9 3h6c3.6 0 6.5 4 6.5 9s-2.9 9-6.5 9H9 M9 12V3 M9 12l6.2-2.7 M9 12l4 7.1 M9 12l-4 7.1 M9 12 2.8 9.3",
  /** A coil spring. */
  suspension:
    "M6 2.7h12 M6 21.3h12 M7.2 7.9l9.6-2.2 M7.2 11.5l9.6-2.2 M7.2 15.1l9.6-2.2 M7.2 18.7l9.6-2.2",
  /** A steering wheel. */
  steering:
    "M2.75 12a9.25 9.25 0 1 0 18.5 0a9.25 9.25 0 1 0 -18.5 0 M3 10.9h5.3l1.5-1.5h4.4l1.5 1.5H21 M2.9 13.2c3.8.3 6.3 3.3 6.5 7.6 M21.1 13.2c-3.8.3-6.3 3.3-6.5 7.6",
  /** Two wheels with the shaft between them. */
  shafts:
    "M4 4.5h1A1.5 1.5 0 0 1 6.5 6v12A1.5 1.5 0 0 1 5 19.5H4A1.5 1.5 0 0 1 2.5 18V6A1.5 1.5 0 0 1 4 4.5Z M19 4.5h1A1.5 1.5 0 0 1 21.5 6v12a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 19 4.5Z M6.5 12h3 M14.5 12h3 M9.5 9.5h5v5h-5Z",
  /** A headlight with its beam. */
  lights:
    "M12.2 4.5c5.3 0 9.3 3.1 9.3 7.5s-4 7.5-9.3 7.5c-1.3-2-2-4.6-2-7.5s.7-5.5 2-7.5Z M6.8 6.3 2.5 7.7 M6.2 12H2.5 M6.8 17.7l-4.3-1.4",
  /** A windscreen with a wiper. */
  windscreen:
    "M6.3 5.3c3.8-.9 7.6-.9 11.4 0 .6.1 1 .5 1.2 1.1l2.5 8.3c.3 1-.5 1.9-1.5 1.7-5.3-.9-10.5-.9-15.8 0-1 .2-1.8-.7-1.5-1.7l2.5-8.3c.2-.6.6-1 1.2-1.1Z M13.5 20.3 9 9",
  /** A door mirror on its arm. */
  mirrors:
    "M10.5 4H18a3.5 3.5 0 0 1 3.5 3.5V11a5.5 5.5 0 0 1-5.5 5.5h-5A4 4 0 0 1 7 12.5V7.5A3.5 3.5 0 0 1 10.5 4Z M8.2 15.3 5.5 18h-3 M2.5 13.5v7.5 M11.5 12l4.5-4.5",
  /** An engine from the side. */
  engine:
    "M8.5 8h5.3l2.2 2.5h2.5V9h3v8h-3v-1.5H17L14.8 19H8.5L6 16.5V10.5Z M8 4.5h6.5 M11.2 4.5V8 M2.5 10.5v6 M2.5 13.5H6",
  /** A pipe with a cloud of smoke. */
  exhaust:
    "M2.5 12.8h9.5 M2.5 20.3h9.5 M12 12.8c1.3 0 2.3 1.7 2.3 3.75s-1 3.75-2.3 3.75-2.3-1.7-2.3-3.75 1-3.75 2.3-3.75Z M17.7 15.3h.7a2.9 2.9 0 0 0 .8-5.7 3.3 3.3 0 0 0-3.2-4.7 4 4 0 0 0-7.3.8 2.6 2.6 0 0 0-1.6 3.6",
  /** A car from the side. */
  body: "M4.3 17h-.8a1 1 0 0 1-1-1v-3.2c0-1 .7-1.9 1.7-2.1l3.3-.8 3-3.5c.5-.6 1.2-.9 2-.9h5c1 0 1.8.5 2.2 1.4l1.5 3.2c.2.4.3.8.3 1.3V16a1 1 0 0 1-1 1h-.4 M9.5 17h5.2 M4.65 17a2.25 2.25 0 1 0 4.5 0a2.25 2.25 0 1 0 -4.5 0 M15.05 17a2.25 2.25 0 1 0 4.5 0a2.25 2.25 0 1 0 -4.5 0 M11 9.9h7.5 M14.2 5.8v4.1",
  /** A person with a belt across the chest. */
  belts:
    "M9.4 5a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0 M5 21.3v-4.6a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v4.6 M8.2 11.5 17 21.3",
  /** A battery with its two poles. */
  battery:
    "M4.9 7h14.2a2.4 2.4 0 0 1 2.4 2.4v8.2a2.4 2.4 0 0 1-2.4 2.4H4.9a2.4 2.4 0 0 1-2.4-2.4V9.4A2.4 2.4 0 0 1 4.9 7Z M5.5 7V4.3H9V7 M15 7V4.3h3.5V7 M5.8 13.5h3.4 M14.8 13.5h3.6 M16.6 11.7v3.6",
  /** A horn with its sound. */
  horn: "M4 7.2h1a1.5 1.5 0 0 1 1.5 1.5v6.6a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5V8.7A1.5 1.5 0 0 1 4 7.2Z M6.5 10.2c3.6 0 6.5-1.7 8.7-5.2v14c-2.2-3.5-5.1-5.2-8.7-5.2 M18.3 9.5a4 4 0 0 1 0 5 M20.5 7.2a7.2 7.2 0 0 1 0 9.6",
  /** A fuel pump. */
  fuel: "M4 21V5a2.3 2.3 0 0 1 2.3-2.3h5.4A2.3 2.3 0 0 1 14 5v16 M2.5 21.2h13 M7.3 6h3.4v3.6H7.3Z M14 12.5h1.2a1.8 1.8 0 0 1 1.8 1.8v2.4a2.2 2.2 0 0 0 4.4 0V9.3c0-.6-.2-1.1-.6-1.5l-3-3",
  /** A nut, for a part that has no fair picture. */
  other:
    "M8.2 3.5h7.6a2 2 0 0 1 1.7 1l3.7 6.5a2 2 0 0 1 0 2l-3.7 6.5a2 2 0 0 1-1.7 1H8.2a2 2 0 0 1-1.7-1L2.8 13a2 2 0 0 1 0-2l3.7-6.5a2 2 0 0 1 1.7-1Z M8.4 12a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0",
} as const;

/** Every part that has a picture. */
export type CarPart = keyof typeof PART_DRAWINGS;
