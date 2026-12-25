// The words that garages and MOT testers use. A word that is not here makes a match unclear, so a gap
// costs an answer and never gives a wrong one.

/**
 * The area, the part (null when the words name only the area) and the words. Longer names come first,
 * because each name found is taken out before the next one is looked for.
 */
export const PARTS: [area: string, part: string | null, words: RegExp][] = [
  // Phrases where a part's name means something else.
  ["warnings", "wear indicator", /\b(?:pad )?wear (?:indicator|sensor)s?\b/g],
  ["key", "key battery", /\b(?:key|fob|remote)s? batter(?:y|ies)\b/g],
  ["bonnet", "bonnet", /\bbonnets?(?:[\s-](?:gas )?(?:strut|damper|spring)s?)?\b/g],
  [
    "tailgate",
    "tailgate",
    /\b(?:tailgate|hatch|boot lid)s?(?:[\s-](?:gas )?(?:strut|damper|spring)s?)?\b|\bboot (?:gas )?struts?\b/g,
  ],
  [
    "airbag",
    "airbag",
    /\b(?:air[\s-]?bag|srs)s?(?: (?:warning |malfunction indicator )?(?:lamp|light)s?)?\b/g,
  ],
  [
    "abs",
    "abs",
    /\b(?:abs|anti[\s-]?lock brak\w*(?: system)?)(?: (?:warning )?(?:lamp|light|mil)s?)?\b/g,
  ],
  [
    "engine",
    "engine warning light",
    /\b(?:engine )?(?:management|malfunction indicator) (?:lamp|light)s?\b|\bengine (?:mil|warning (?:lamp|light)|light)\b/g,
  ],
  ["warnings", null, /\bwarning (?:lamp|light)s?\b/g],

  ["lights", "brake light", /\b(?:brake|stop)[\s-]?(?:lamp|light)s?\b/g],
  ["lights", "plate light", /\b(?:registration|number)[\s-]plate (?:lamp|light)s?\b/g],
  ["lights", "headlight", /\bhead[\s-]?(?:lamp|light)s?\b|\b(?:dipped|main) beams?\b/g],
  ["lights", "fog light", /\bfog[\s-]?(?:lamp|light)s?\b/g],
  ["lights", "indicator", /\b(?:direction )?indicators?\b/g],
  ["bearings", "wheel bearing", /\b(?:wheel|hub)[\s-]bearings?\b/g],
  ["wipers", "wiper", /\b(?:wind[\s-]?screen )?wipers?(?:[\s-](?:blade|arm)s?)?\b/g],
  ["washers", "washer", /\b(?:wind[\s-]?screen |screen[\s-]?)?washers?\b|\bscreen[\s-]?wash\b/g],
  ["brakes", "handbrake", /\b(?:hand|parking)[\s-]?brakes?\b/g],
  ["brakes", "brake fluid", /\bbrake fluid\b/g],
  ["brakes", "brake hose", /\b(?:brake|flexi(?:ble)?)[\s-](?:brake )?hoses?\b/g],
  ["brakes", "brake pipe", /\bbrake[\s-]pipes?\b/g],
  ["brakes", "wheel cylinder", /\b(?:wheel|brake)[\s-]cylinders?\b/g],
  ["brakes", "brake disc", /\b(?:dis[ck]|rotor)s?\b/g],
  ["brakes", "brake pad", /\bpads?\b(?:\(s\))?/g],
  ["brakes", "brake drum", /\bdrums?\b/g],
  ["brakes", "brake shoe", /\bshoes?\b/g],
  ["brakes", "brake caliper", /\bcall?ipers?\b/g],
  ["tyre pressure", "sensor", /\btpms\b|\bt[yi]re pressure (?:monitor\w*|sensors?)\b/g],
  ["spare", "spare tyre", /\bspare (?:t[yi]re|wheel)s?\b/g],
  ["wheels", "wheel", /\bwheels?\b/g],
  ["tyres", "tyre", /\bt[yi]res?\b|\btread(?: depth)?\b/g],
  // Steering joints are here too, because a ball joint can belong to either.
  ["suspension", "track rod", /\b(?:track|tie)[\s-]rods?(?:[\s-]ends?)?\b/g],
  ["suspension", "steering rack", /\bsteering racks?\b/g],
  [
    "suspension",
    "drop link",
    /\b(?:drop|stabili[sz]er|anti[\s-]?roll[\s-]bar)[\s-]link(?:s|ages?)?\b/g,
  ],
  ["suspension", "anti-roll bar", /\banti[\s-]?roll[\s-]bars?\b/g],
  [
    "suspension",
    "shock absorber",
    /\bshock[\s-]?absorbers?\b|\bshocks?\b|\bdampers?\b|\bstruts?\b/g,
  ],
  [
    "suspension",
    "suspension arm",
    /\bwishbones?\b|\b(?:track control|control|suspension|trailing)[\s-]arms?\b|\b(?<=(?:upper|lower) )arms?\b/g,
  ],
  ["suspension", "spring", /\b(?:coil |road )?springs?\b/g],
  ["suspension", "ball joint", /\bball[\s-]?joints?\b/g],
  ["suspension", "bush", /\bbush(?:es|ings?)?\b/g],
  ["suspension", "pin", /\bpins?\b/g],
  ["driveshaft", "cv boot", /\b(?:cv|constant velocity)(?:[\s-]joint)?[\s-](?:boot|gaiter)s?\b/g],
  ["driveshaft", null, /\bdrive[\s-]?shafts?\b|\bcv\b|\bconstant velocity\b/g],
  ["exhaust", "catalytic converter", /\bcatalytic converters?\b|\bcatalysts?\b/g],
  ["exhaust", "particulate filter", /\bdpf\b|\bparticulate filters?\b/g],
  ["exhaust", "oxygen sensor", /\b(?:oxygen|lambda|o2)[\s-]sensors?\b/g],
  // An emissions reading does not say which part is at fault.
  [
    "exhaust",
    null,
    /\b(?:exhaust )?(?:carbon monoxide|hydrocarbons?|lambda readings?|smoke|emissions?|emits)\b/g,
  ],
  ["exhaust", "exhaust", /\bexhausts?\b(?: gas(?:es)?)?/g],
  ["exhaust", null, /\b(?:silencer|back[\s-]?box|mid[\s-]?pipe)(?:s|es)?\b/g],
  ["windscreen", "windscreen", /\bwind[\s-]?screens?\b/g],
  ["interior mirror", "interior mirror", /\b(?:interior|inside)\s+mirrors?\b/g],
  ["mirrors", "mirror", /\b(?:door |wing )?mirrors?\b/g],
  ["seat-belts", "seat belt", /\bseat[\s-]?belts?\b/g],
  ["number plates", "number plate", /\b(?:number|registration)[\s-]plates?\b/g],
  ["battery", "battery", /\bbatter(?:y|ies)\b/g],
  ["horn", "horn", /\bhorns?\b/g],
  ["body", "sill", /\bsills?\b/g],
  ["body", "subframe", /\bsub[\s-]?frames?\b/g],
  ["bumper", null, /\bbumpers?\b/g],
  ["door", null, /\bdoors?\b/g],
  ["seat", null, /\bseats?\b/g],
  ["fuel", null, /\bfuel\b/g],
  ["undertray", "undertray", /\bunder[\s-]?trays?\b/g],
  ["clutch", null, /\bclutch(?:es)?\b/g],
  ["alternator", "alternator", /\balternators?\b/g],
  ["starter", "starter motor", /\bstarter(?: motor)?s?\b/g],
  ["gearbox", null, /\bgearbox(?:es)?\b/g],
  ["cam belt", "cam belt", /\b(?:cam|timing)[\s-]?(?:belt|chain)s?\b/g],
  ["water pump", "water pump", /\bwater pumps?\b/g],
  ["air con", null, /\bair[\s-]?con(?:ditioning)?\b/g],

  // Only an area, so never a match alone.
  ["lights", null, /\b(?:lamp|light|bulb)s?\b/g],
  ["brakes", null, /\bbrak(?:es?|ing)\b|\blinings?\b|\bactuators?\b/g],
  ["suspension", null, /\bsuspension\b|\bsteering\b|\beps\b/g],
  ["body", null, /\bweld\w*/g],
  ["engine", null, /\bengine\b|\boil\b|\bcoolant\b/g],
];

/** Words on a quote that do not change which part it is. */
export const FILLER = new Set(
  `a an the of for to on in at by with your car vehicle new replace replaced replacing replacement
  renew renewed renewal repair repaired repairs fix fit fitted fitting supply supplied remove refit
  install installed diagnostic diagnostics diagnosis check inspect change adjust adjustment labour parts part cost price each per inc including vat
  genuine oem standard axle corner corners assembly kit quantity qty only and or service
  one two three four worn damaged leaking corroded broken split perished defective
  blown worn-out upper lower inner outer advisory mot
  michelin pirelli continental goodyear dunlop bridgestone hankook avon bosch brembo pagid`
    .split(/\s+/)
    .filter(Boolean),
);

/** Words in a fault that say what is wrong with a part, and not which part it is. */
export const TESTER_WORDS = new Set(
  `pitted scored scoring seriously significantly excessively slightly likely fail failure weakened
  weakness wear wearing thin low close legal limit limits below requirements requirement minimum
  meets met only just efficiency movement excessive resulting result results deteriorated
  deterioration damage cracked cracking fractured cut bulge bulging deep cord cords exposed visible
  misted misting light leak leaks leakage minor major dangerous insecure missing inoperative
  working operating correctly incorrectly aim aimed too high beam image contaminated binding
  fluctuating imbalanced seized sticking noisy rough play loose security strength structural
  structure surface contact area edge edges adversely affecting affected
  view driver's vision swept zone clear cleared clears does not but has have is are been be being
  from as so that this it its and or any no more than less mm depth across primary grooves pattern
  tread sidewall ageing aging perishing starting start beginning start near end approx approximately
  monitor recommend recommended recommends replacing soon future slight heavily badly severely
  indicates indicate system malfunction fault provides insufficient liquid gas gases ineffective
  both serious condition poor`
    .split(/\s+/)
    .filter(Boolean),
);
