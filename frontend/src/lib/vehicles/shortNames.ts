// Short names for common MOT items, such as "Rear left tyre worn below the legal limit". Each wording is
// a standard line on real MOT records, or in DVSA's MOT inspection manual. A line that a tester changed or added to does not match, so it stays as written.

interface ShortName {
  name: string;
  /** What the part is, for a part that few people know. */
  about: string | null;
}

/** "{place}" is where it is, such as "Rear left". A line without a place loses it. */
const NAMES: readonly (readonly [words: RegExp, one: string, both?: string, about?: string])[] = [
  [
    /^tyre worn close to legal limit\/worn on edge$/,
    "tyre close to the legal limit, or worn on its edge",
    "tyres close to the legal limit, or worn on the edge",
  ],
  [
    /^tyre worn close to legal limit$/,
    "tyre close to the legal limit",
    "tyres close to the legal limit",
  ],
  [
    /^tyre tread depth below requirements of 1\.6mm$/,
    "tyre worn below the legal limit",
    "tyres worn below the legal limit",
  ],
  [
    /^tyre slightly damaged\/cracking or perishing$/,
    "tyre slightly damaged or cracking",
    "tyres slightly damaged or cracking",
  ],
  [
    /^tyre has ply or cords exposed$/,
    "tyre with its inner cords showing",
    "tyres with their inner cords showing",
  ],
  [
    /^brake pad\(s\) wearing thin$/,
    "brake pads wearing thin",
    "brake pads wearing thin",
    "The pads press on the brake discs to stop the car.",
  ],
  [
    /^brake pad\(s\) worn down to wear indicator$/,
    "brake pads worn down to the marker",
    "brake pads worn down to the marker",
    "The pads press on the brake discs. The marker shows when they are nearly used up.",
  ],
  [
    /^brake disc worn, pitted or scored, but not seriously weakened$/,
    "brake disc worn or scored",
    "brake discs worn or scored",
    "The brake pads press on the discs to stop the car.",
  ],
  [
    /^brake hose damaged and likely to fail$/,
    "brake hose damaged and likely to fail",
    "brake hoses damaged and likely to fail",
    "The hose carries the fluid that works the brake.",
  ],
  [
    /^suspension arm pin or bush worn but not resulting in excessive movement$/,
    "suspension pin or bush worn",
    "suspension pins or bushes worn",
    "A bush is a rubber joint that holds part of the suspension.",
  ],
  [
    /^lower suspension arm ball joint has slight play$/,
    "suspension ball joint slightly loose",
    "suspension ball joints slightly loose",
    "A ball joint lets the wheel turn and move up and down.",
  ],
  [
    /^(?:lower )?suspension arm ball joint dust cover severely deteriorated$/,
    "suspension joint cover badly worn",
    "suspension joint covers badly worn",
    "The cover keeps dirt out of a joint in the suspension.",
  ],
  [
    /^coil spring fractured or broken$/,
    "spring broken",
    "springs broken",
    "The spring holds up that corner of the car.",
  ],
  [
    /^shock absorbers? has a serious fluid leak$/,
    "shock absorber leaking badly",
    "shock absorbers leaking badly",
    "A shock absorber stops the car bouncing.",
  ],
  [/^road wheel slightly distorted$/, "wheel slightly bent", "wheels slightly bent"],
  [/^position lamp not working$/, "side light not working", "side lights not working"],
  [/^stop lamp\(s\) not working$/, "brake light not working", "brake lights not working"],
  [
    /^headlamp not working on dipped beam$/,
    "headlight not working on dipped beam",
    "headlights not working on dipped beam",
  ],
  [/^headlamp aim too high$/, "headlight aimed too high", "headlights aimed too high"],
  [/^oil leak, but not excessive$/, "oil leak, not excessive"],
  [/^exhaust has a minor leak of exhaust gases$/, "exhaust with a small leak"],
  [/^exhaust has a major leak of exhaust gases$/, "exhaust with a large leak"],
  [
    /^exhaust mounting defective$/,
    "exhaust mounting faulty",
    undefined,
    "The mounting holds the exhaust under the car.",
  ],
  [
    /^windscreen damaged but not adversely affecting driver's view$/,
    "windscreen damaged, but not affecting the driver's view",
  ],
  [
    /^windscreen wiper does not clear the windscreen effectively$/,
    "windscreen wiper not clearing the glass",
    "windscreen wipers not clearing the glass",
  ],
  [
    /^windscreen washer provides insufficient washer liquid$/,
    "windscreen washer not giving enough water",
  ],
  [
    /^registration plate deteriorated but not likely to be misread$/,
    "number plate worn, but readable",
  ],
];

const PLACE = /^(?:(nearside and offside|nearside|offside)\s+)?(?:(front|rear)\s+)?(.+)$/;

/** Null when the words are not a standard line. "Inner" and "outer" have two meanings, so they do not match. */
export function shortName(text: string): ShortName | null {
  const plain = text
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.$/, "");
  const [, side, end, words] = PLACE.exec(plain) ?? [];
  const found = NAMES.find(([pattern]) => pattern.test(words ?? ""));
  if (!found) return null;
  const [, one, both, about] = found;
  const isBoth = side === "nearside and offside";
  if (isBoth && !both) return null;
  const hand = side === "nearside" ? "left" : side === "offside" ? "right" : "";
  const known = isBoth ? both! : one;
  // At the back, people call it a tail light.
  const plainName = end === "rear" ? known.replace(/^side light/, "tail light") : known;
  const name = [end, hand, plainName].filter(Boolean).join(" ");
  return { name: name.charAt(0).toUpperCase() + name.slice(1), about: about ?? null };
}
