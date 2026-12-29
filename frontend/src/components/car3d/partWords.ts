import type { Fault } from "@/lib/vehicles/faults";
import { severityTone } from "@/lib/vehicles/severity";

/**
 * Words for a neighbour of the part, or for a reading and not a part. "Brake hose to caliper" is
 * about the hose, so with one of these in the text nothing lights up. The pin still shows it.
 */
export const OTHER_PART: Record<"brake" | "tyre" | "suspension" | "headlamp" | "exhaust", RegExp> =
  {
    brake:
      /\b(?:hoses?|pipes?|cables?|ferrules?|unions?|back(?:ing)?[ -]?plates?|(?:(?:splash|dust)[ -]?)?(?:guards?|shields?|covers?)|levers?|mountings?|brackets?|sensors?|valves?|cylinders?)\b/,
    tyre: /\b(?:pressure|monitoring|tpms|valves?|sensors?)\b/,
    suspension:
      /\b(?:mountings?|seats?|prescribed|bush(?:es)?|pins?|shackles?|brackets?|links?|arms?)\b/,
    headlamp: /\b(?:washers?|wipers?|cleaning|level(?:l?ing|l?er)|switch(?:es)?|wiring)\b/,
    exhaust:
      /\b(?:emissions?|heat[ -]?shields?|shields?|mounts?|hangers?|rubbers?|clamps?|catalysts?|catalytic|dpf|filters?|springs?|manifolds?|recirculation|valves?|opacity|readings?|analysis|levels?|test|content|concentrations?|limits?|co|hc|monoxide|hydrocarbons?|lambda|smoke|mountings?|brackets?|sensors?)\b/,
  };

// These names also select the materials on the car. Keep Three.js out of the chat bundle.
export const PART_WORDS = {
  disc: /\bdis[ck]s?\b/,
  tyre: /\btyres?\b/,
  spring: /\bsprings?\b/,
  bush: /\bbush(?:es)?\b/,
};
export type ExamplePart = keyof typeof PART_WORDS;

/** A location can be known even when this particular illustration would be misleading.
 * Match the whole description, so a denial, a neighbouring part or a second fault cannot
 * supply the damage word. The caller has already removed the trailing MOT rule number.
 */
export function comparisonFor({
  text,
  zone,
  severity,
}: Pick<Fault, "text" | "zone" | "severity">): ExamplePart | null {
  const tone = severityTone(severity);
  if (tone === "neutral") return null;
  const words = text
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\.$/, "")
    .replace(
      /^(?:(?:nearside and offside|nearside|offside|both) )?(?:(?:front|rear) )?(?:(?:inner|outer|upper|lower) )?/,
      "",
    );
  if (/brakes?$/.test(zone) && !OTHER_PART.brake.test(words) && PART_WORDS.disc.test(words)) {
    const line = words.replace(PART_WORDS.disc, "#");
    return /^(?:brake )?# (?:worn(?:, pitted or scored(?:, but (?:not )?seriously weakened)?)?|scored|worn or scored)$/.test(
      line,
    )
      ? "disc"
      : null;
  }
  // A tyre close to the limit, a weakening spring or play in a bush is not the damage shown.
  if (tone !== "danger") return null;
  if (/tyres?$/.test(zone) && !OTHER_PART.tyre.test(words) && PART_WORDS.tyre.test(words)) {
    const line = words.replace(PART_WORDS.tyre, "#");
    return /^# (?:tread depth below requirements(?: of 1\.6\s?mm)?|(?:tread )?worn (?:down )?to (?:the )?wear (?:bars?|indicators?))$/.test(
      line,
    )
      ? "tyre"
      : null;
  }
  if (!/suspension$/.test(zone)) return null;
  if (PART_WORDS.bush.test(words)) {
    // A bush has its own example but no separate material on the car.
    const line = words.replace(PART_WORDS.bush, "#");
    return /^(?:(?:suspension |control |trailing )?(?:arm )?)# (?:rubber )?(?:split|torn|has split|rubber bonding split)$/.test(
      line,
    )
      ? "bush"
      : null;
  }
  if (!OTHER_PART.suspension.test(words) && PART_WORDS.spring.test(words)) {
    const line = words.replace(PART_WORDS.spring, "#");
    return /^(?:suspension )?coil # (?:fractured or broken|broken|snapped|fractured)$/.test(line)
      ? "spring"
      : null;
  }
  return null;
}
