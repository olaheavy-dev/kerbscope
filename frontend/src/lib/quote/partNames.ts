// The words that garages and MOT testers use. A word that is not here makes a match unclear. A word that
// is here by mistake can give a wrong match, so each one needs a reason: what else can it mean?

const VALVE_AND_BALANCE = /\bvalves?\s*(?:&|\+|and|,|\/)\s*balanc\w*/g;
const NEW_TYRE = /\b\d{3}\/\d{2}|\bnew\b(?=.*\btyres?\b)/;
const ONE_PLACE =
  /(?:\b(?:[no][./]?s(?:[./]?[fr])?|(?:near|off)[\s-]?side|left|right|hand|front|rear)\b[\s./]*)+/g;

/**
 * With a tyre size, or a new tyre, the valve comes with it. Not when a second tyre or a second place
 * stands between them: "new O/S/R tyre and N/S/F tyre valve & balance".
 */
export function writeOutValves(text: string): string {
  return text.replace(VALVE_AND_BALANCE, (found, index: number) => {
    const before = text.slice(0, index);
    const isOneTyre =
      (before.match(/\btyres?\b/g) ?? []).length <= 1 &&
      (before.match(ONE_PLACE) ?? []).length <= 1;
    return NEW_TYRE.test(before) && isOneTyre ? "fitted" : found;
  });
}

/** Garage shorthand, written out before anything else reads the line. The order matters. */
export const SHORTHAND: [short: RegExp, full: string][] = [
  // One corner after the other: "N/S/F/R", "NSF/R" and "F/R pads".
  [/\bn[./]?s[./]?f\s?\/\s?(?:n[./]?s[./]?)?r\b/g, "nearside front and nearside rear"],
  [/\bo[./]?s[./]?f\s?\/\s?(?:o[./]?s[./]?)?r\b/g, "offside front and offside rear"],
  [/\bn[./]?s[./]?r\s?\/\s?(?:n[./]?s[./]?)?f\b/g, "nearside front and nearside rear"],
  [/\bo[./]?s[./]?r\s?\/\s?(?:o[./]?s[./]?)?f\b/g, "offside front and offside rear"],
  // Not "F/R/H", the front right hand.
  [/\bf\s?\/\s?r\b(?!\s?\/?\s?h\b)/g, "front and rear"],
  // Balancing is part of fitting a tyre. Alone, or with only a valve, it is another job.
  [/(?<=\btyres?\b.*|\b\d{3}\/\d{2}.*)\bfit\w*\s*(?:&|\+|and|,|\/)\s*balanc\w*/g, "fitted"],
  [/\bfit\w*\s*(?:&|\+|and|,|\/)\s*balanc\w*(?=.*\btyres?\b)/g, "fitted"],
  // Setting the aim is one job. An adjustment of anything else does not renew a part.
  [
    /\badj(?:ust\w*)?\b(?=(?:(?!\b(?:and|plus)\b)[^,;&+()])*\baim\b)|(?<=\baim\b(?:(?!\b(?:and|plus)\b)[^,;&+()])*)\badj(?:ust\w*)?\b/g,
    " ",
  ],
  // Official MOT wording, and not the case of a lamp.
  [/\bin the case of\b/g, " "],
  // "S/F" and "S+F" mean supply and fit, and never a place.
  [/(?<![a-z][/.]?)\bs\s?[/+&]\s?f\b/g, "supply fit"],
  [/\br\s?&\s?r\b/g, "remove refit"],
  [/\bu\/s\b/g, "faulty"],
  [/\b(?:n[./]?s[./]?|l\/h\/)f\b/g, "nearside front"],
  [/\b(?:n[./]?s[./]?|l\/h\/)r\b/g, "nearside rear"],
  [/\b(?:o[./]?s[./]?|r\/h\/)f\b/g, "offside front"],
  [/\b(?:o[./]?s[./]?|r\/h\/)r\b/g, "offside rear"],
  [/\bh\/?brake\b/g, "handbrake"],
  [/\b(?:h\/?lamp|h\/?light|hl)s?\b/g, "headlamp"],
  [/\bf\/(?=pads?\b|dis[ck]s?\b|brakes?\b)/g, "front "],
  [/\br\/(?=pads?\b|dis[ck]s?\b|brakes?\b)/g, "rear "],
  [/\bfrt\b/g, "front"],
  [/\blwr\b/g, "lower"],
  [/\bupr\b/g, "upper"],
  [/\bbrk\b/g, "brake"],
  [/\bcyl\b/g, "cylinder"],
  [/\bbatt\b/g, "battery"],
  [/\bbrgs?\b/g, "bearing"],
  [/\bjts?\b/g, "joint"],
  [/\bblbs?\b/g, "bulb"],
  [/\bfog ?lamp bulbs?\b/g, "fog bulb"],
  [/\bdrop ?links?\b/g, "drop link"],
  [/\bdrive ?shafts? (?=constant velocity)/g, ""],
  [/\brigid brake/g, "brake"],
  [/\bback ?box\b/g, "back box"],
  [/\bfully synth(?:etic)?\b/g, ""],
  [/\binop\b/g, "inoperative"],
  [/\bfilt\b/g, "filter"],
  [/\breg plates?\b/g, "number plate"],
  [/\bp\/s (?=pipe|hose|pump|rack)/g, "power steering "],
  [/\beml\b/g, "engine management light"],
  [/\bdip(?:ped)? beam\b/g, "dipped beam"],
  [/\bbottom ball/g, "lower ball"],
  [/\bseat ?belts?\b/g, "seat belt"],
  [/\bcam ?belt\b/g, "cam belt"],
  [/\bair ?con\b/g, "air con"],
  [/\bpr\b/g, "pair"],
  [/\bassy\b/g, "assembly"],
  [/\barb\b/g, "anti-roll bar"],
  [/\bshockers?\b/g, "shock absorber"],
  [/\bgait(?:o|e)rs?\b/g, "gaiter"],
  [/\bsiezed\b/g, "seized"],
  [/\bcat\b/g, "catalytic converter"],
  [/\brecon(?:ditioned)? units?\b/g, "reconditioned"],
  [/\boil\s?(?:&|\+|and)\s?filters?\b/g, "oil filter"],
  // An upper or lower ball joint is the one on that suspension arm.
  [/\b(upper|lower) (?=ball[\s-]?joint)/g, "$1 arm "],
];

/**
 * The area, the part (null when the words name only the area) and the words. Longer names come first,
 * because each name found is taken out before the next one is looked for.
 */
export const PARTS: [area: string, part: string | null, words: RegExp][] = [
  // Phrases where a part's name means something else.
  ["warnings", "wear indicator", /\b(?:pad )?wear (?:indicator|sensor)s?\b/g],
  ["key", "key battery", /\b(?:key fob|key|fob|remote)s? batter(?:y|ies)\b/g],
  ["warnings", "steering angle sensor", /\bsteering angle sensors?\b/g],
  // Jobs that no MOT item is about, so that they are read and not guessed at.
  ["filters", "cabin filter", /\b(?:cabin|pollen)(?:\s?\/\s?(?:cabin|pollen))?[\s-]filters?\b/g],
  ["engine", "oil filter", /\boil[\s-]filters?\b/g],
  ["fuel", "fuel filter", /\bfuel[\s-]filters?\b/g],
  ["filters", "air filter", /\bair[\s-]filters?\b/g],
  ["ignition", "plug", /\b(?:spark|glow)[\s-]?plugs?\b/g],
  ["ignition", "coil pack", /\bcoil[\s-]?packs?\b|\bignition coils?\b/g],
  // The record can say "oil leak" with no part, so a gasket may be about it.
  ["engine", "engine gasket", /\b(?:cam|rocker|valve) cover gaskets?\b|\bhead gaskets?\b/g],
  ["engine", "gearbox oil", /\b(?:gearbox|transmission) (?:oil|fluid)\b/g],
  // A tyre worn on one edge can come from the alignment, and a charging light from the alternator.
  ["alignment", null, /\bon (?:the )?(?:inner |outer )?edge\b/g],
  ["alternator", null, /\bbattery charging(?: warning)?(?: (?:lamp|light))?\b/g],
  ["alignment", "alignment", /\b(?:wheel|laser) alignment\b|\btracking\b/g],
  [
    "door",
    null,
    /(?<!anti[\s-]?)\b(?:door |central )?lock(?:s|ing)?\b(?! ?(?:wheel|nut))(?: actuators?)?/g,
  ],
  ["service", null, /\b(?:full |interim |major |minor |annual )?servic(?:e|ing)\b/g],
  ["bonnet", "bonnet strut", /\bbonnets?[\s-](?:gas )?(?:strut|damper|spring)s?\b/g],
  ["bonnet", "bonnet", /\bbonnets?\b/g],
  [
    "tailgate",
    "tailgate strut",
    /\b(?:tailgate|hatch|boot lid|boot)[\s-](?:gas )?(?:strut|damper|spring)s?\b/g,
  ],
  ["tailgate", "tailgate", /\b(?:tailgate|hatch|boot lid)s?\b/g],
  [
    "airbag",
    "airbag",
    /\b(?:air[\s-]?bag|srs)s?(?: (?:warning |malfunction indicator )?(?:lamp|light)s?)?\b/g,
  ],
  // The sensor at one wheel is not the warning light, although one can cause the other.
  [
    "abs",
    "stability control",
    /\b(?:electronic )?stability control(?: (?:warning )?(?:lamp|light)s?)?\b|\besc\b|\besp\b/g,
  ],
  [
    "abs",
    "abs sensor",
    /\b(?:abs|anti[\s-]?lock brak\w*(?: system)?)(?: wheel speed)? sensors?\b/g,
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
  ["warnings", null, /\b(?:(?:main|dipped) beam )?warning (?:lamp|light)s?\b/g],

  ["lights", "mirror indicator", /\bmirror (?:indicator|repeater)s?\b/g],
  [
    "lights",
    "brake light high level",
    /\b(?:high[\s-]level|centre|third|3rd)[\s-](?:mounted )?(?:brake|stop)[\s-]?(?:lamp|light)s?\b/g,
  ],
  ["lights", "brake light", /\b(?:brake|stop)[\s-]?(?:lamp|light)s?\b/g],
  ["lights", "plate light", /\b(?:registration|number)[\s-]plate (?:lamp|light|bulb)s?\b/g],
  ["lights", "headlight", /\bhead[\s-]?(?:lamp|light)s?\b|\b(?:dipped|main) beams?\b/g],
  ["lights", "fog light", /\bfog[\s-]?(?:lamp|light|bulb)s?\b/g],
  ["lights", "indicator", /\b(?:direction )?indicators?\b/g],
  ["bearings", "wheel bearing", /\b(?:wheel|hub)[\s-]bearings?(?: kits?)?\b/g],
  ["wipers", "wiper arm", /\b(?:wind[\s-]?screen )?wiper[\s-]arms?\b/g],
  ["wipers", "wiper", /\b(?:wind[\s-]?screen )?wipers?(?:[\s-](?:blade|arm)s?)?\b/g],
  ["washers", "washer", /\b(?:wind[\s-]?screen |screen[\s-]?)?washers?\b|\bscreen[\s-]?wash\b/g],
  ["brakes", "handbrake cable", /\b(?:hand|parking)[\s-]?brakes? cables?\b/g],
  ["brakes", "handbrake", /\b(?:hand|parking)[\s-]?brakes?\b/g],
  ["brakes", "brake fluid", /\bbrake[\s-]fluid\b/g],
  ["brakes", "brake hose", /\b(?:brake|flexi(?:ble)?)[\s-](?:brake )?hoses?\b/g],
  ["brakes", "brake pipe", /\bbrake[\s-](?:pipe|line)s?\b/g],
  [
    "brakes",
    "wheel cylinder",
    /\b(?:wheel|brake shoe|brake|shoe)[\s-](?:slave[\s-])?cylinders?\b/g,
  ],
  ["brakes", "brake disc", /\b(?:dis[ck]|rotor)s?\b/g],
  ["brakes", "brake pad", /\bpads?\b(?:\(s\))?/g],
  ["brakes", "brake drum", /\bdrums?\b/g],
  ["brakes", "brake shoe", /\bshoes?\b/g],
  ["brakes", "brake caliper", /\bcall?ipers?\b/g],
  ["bearings", null, /\bhubs?\b/g],
  ["steering wheel", null, /\bsteering wheels?\b/g],
  ["tyre pressure", "sensor", /\btpms\b|\bt[yi]re pressure (?:monitor\w*|sensors?)\b/g],
  ["spare", "spare tyre", /\bspare (?:t[yi]re|wheel)s?\b/g],
  ["wheels", "wheel", /\balloys?(?: wheels?)?\b|\bwheels?\b/g],
  ["tyres", "tyre", /\bt[yi]res?\b|\btread(?: depth)?\b/g],
  // Steering joints are here too, because a ball joint can belong to either.
  ["power steering", "power steering pipe", /\bpower steering (?:pipe or hose|pipe|hose)s?\b/g],
  ["suspension", "track rod", /\b(?:track|tie)[\s-]rods?(?:[\s-]ends?)?\b/g],
  ["body", "subframe bush", /\bsub[\s-]?frames? bush(?:es)?\b/g],
  ["suspension", "steering rack gaiter", /\bsteering racks? (?:boot|gaiter)s?\b/g],
  ["suspension", "steering rack", /\bsteering racks?\b/g],
  [
    "suspension",
    "drop link",
    /\b(?:anti[\s-]?roll[\s-]bar[\s-])?(?:drop|stabili[sz]er|anti[\s-]?roll[\s-]bar)[\s-]link(?:s|ages?)?\b/g,
  ],
  ["suspension", "anti-roll bar", /\banti[\s-]?roll[\s-]bars?\b/g],
  [
    "suspension",
    "top mount",
    /\b(?:(?:strut|shock(?: absorber)?|suspension) )?top mount(?:s|ings?)?\b/g,
  ],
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
  [
    "driveshaft",
    "cv boot",
    /\b(?:drive[\s-]?shaft (?:joint )?)?(?:cv|constant velocity)(?:[\s-]joint)?[\s-](?:boot|gaiter)s?\b|\bdrive[\s-]?shaft(?: joint)?[\s-](?:boot|gaiter)s?\b/g,
  ],
  ["driveshaft", null, /\bdrive[\s-]?shafts?\b|\bcv\b|\bconstant velocity\b/g],
  [
    "exhaust",
    "exhaust mounting",
    /\bexhausts? (?:mount(?:s|ings?)?|hangers?|rubbers?|brackets?)\b/g,
  ],
  ["exhaust", "catalytic converter", /\bcatalytic convert[eo]rs?\b|\bcatalysts?\b/g],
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
  ["mirrors", "mirror", /\b(?:door |wing )?mirrors?(?: glass)?\b/g],
  ["seat-belts", "seat belt", /\bseat[\s-]?belts?\b/g],
  ["number plates", "number plate", /\b(?:number|registration)[\s-]plates?\b/g],
  ["battery", "battery", /\bbatter(?:y|ies)\b/g],
  ["horn", "horn", /\bhorns?\b|\baudible warning\b/g],
  ["body", "sill", /\bsills?\b/g],
  ["body", "subframe", /\bsub[\s-]?frames?\b/g],
  ["bumper", null, /\bbumpers?\b/g],
  ["door", null, /\bdoors?\b/g],
  ["seat", null, /\bseats?\b/g],
  ["fuel", null, /\bfuel\b/g],
  ["undertray", "undertray", /\bunder[\s-]?trays?\b/g],
  ["clutch", null, /\bclutch(?:es)?(?: (?:slave|master) cylinders?)?\b/g],
  ["alternator", "alternator", /\balternators?\b/g],
  ["starter", "starter motor", /\bstarter(?: motor)?s?\b/g],
  ["engine", "gearbox", /\bgearbox(?:es)?\b/g],
  ["cam belt", "cam belt", /\b(?:cam|timing)[\s-]?(?:belt|chain)s?\b/g],
  ["aux belt", "aux belt", /\b(?:aux|auxiliary|fan|serpentine)[\s-]belts?\b/g],
  ["engine", "thermostat", /\bthermostats?\b/g],
  ["engine", "radiator", /\bradiators?\b/g],
  ["engine", "coolant change", /\bcoolant (?:flush|change)\b/g],
  ["heater", null, /\bheaters?\b|\bblower motors?\b/g],
  ["windows", null, /\bwindow (?:regulator|motor|switch)(?:e?s)?\b/g],
  ["fuel", "injector", /\binjectors?\b/g],
  ["fuel", "carbon clean", /\bcarbon clean\b/g],
  ["flywheel", null, /\b(?:dual mass )?flywheels?\b|\bdmf\b/g],
  ["engine", "turbo", /\bturbo(?:charger)?s?\b/g],
  ["power steering", null, /\bpower steering\b/g],
  ["engine", "water pump", /\bwater pumps?\b/g],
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
  install installed diagnostic diagnostics diagnosis check inspect change labour parts part cost price each per inc including vat
  genuine oem standard axle corner corners assembly kit quantity qty only and or
  one two three four worn damaged leaking corroded broken split perished defective
  blown blowing worn-out upper lower inner outer advisory mot
  inc fitting faulty old dead set axle off free strip secure resecure re-secure snapped frayed rusted
  cylinder-head kunifer copper budget premium mid-range sticking seized lipped stretched swap
  swapped press pressed in out while there need needs needed requires required both all bonding
  stop start programming   drain refill flush
  inoperative noisy perished suply     vented amber
  smart plus fully complete only full hydraulic
  falken kumho yokohama toyo uniroyal firestone nexen maxxis landsail nankang davanti rainsport
  crossclimate excel synth
  varta exide yuasa lemforder febi trw ate mintex ferodo luk sachs gates ngk denso valeo hella osram
  philips monroe kyb bilstein apec delphi meyle moog aerotwin eicher textar skf fag
  faulty recon reconditioned investigate diagnose
   genuine make up carry out after topped regas    crack cracked view rear-view pc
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
  both serious condition poor inoperative illuminated indicating ply reach enough free excess
  exterior thick covered grease other material exceed exceeds default limited inadequate
  effectively affect opacity levels
  rigid multiple sources accordance when rotated cloudy operated operative obviously
  serious standard mark movement indicating adjustment open
  whole hydraulic fluid prevents prevent etc no longer working worn-out lump tear separation partial
  caused causing cause fall falling vehicle webbing frayed stretched
  rough excessively rotation play lost missing-part sharp function functions operate operates
  inappropriate incorrect colour emitted intensity obscured reduced illuminate illuminates lamp
  lamps flash flashing rate discoloured rough roughness detached disconnected damaged weakened weak
  position mounting-loose securely fixed secured spread bent distorted deformed misread conform
  conforms specified characters missing unreadable incomplete smear smearing chip chipped stone
  zone circle outside inside within driver passenger ageing unduly
  holed showing signs severe split longer preventing ingress dirt single all obviously obligatory functioning intended
  road chafed twisted inadvertently release extent rigidity reduced performance`
    .split(/\s+/)
    .filter(Boolean),
);
