// Where things stand at the top of the report card. The page and the saved picture both read this, so they match.

/**
 * Makes the logo's beam large: a transform from the logo's own units to per cent of the panel. The panel can be any
 * height, and the beam stretches with it.
 */
export const BEAM = [3.02, 0, 0, 4.11, 9.8, -27.3] as const;
/** For a panel that has only the car, under the words, on a very narrow card. The light comes from the right edge. */
export const BEAM_ALONE = [4.09, 0, 0, 4.11, -12.5, -27.3] as const;

/** How far across the light begins at this height. Both are per cent. White words must end before it. */
export const beamEdge = (down: number) => {
  const [a, , , d, e, f] = BEAM;
  // The left side of LOGO_BEAM goes from 29.8, 4.2 to 4.8, 31.2.
  return a * (29.8 - (((down - f) / d - 4.2) * 25) / 27) + e;
};

/** Per cent of the panel's width. */
export const CAR = { width: 57, right: 6.5, bottom: 2.6 };

/** The thin line round the car. The panel is royal blue and pale blue in both themes, so both lines always show. */
export const CAR_EDGE = { light: "rgb(255 255 255 / 0.85)", dark: "rgb(10 24 56 / 0.6)" } as const;

/** Per cent of the panel's width. The name of the car ends here, before the mirror on the far side of the picture. */
export const NAME_RIGHT = 47;

/** A long name gets smaller letters, so that it stays beside the light. */
export const isLongName = (name: string) => name.length > 26;
