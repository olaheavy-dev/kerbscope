/** These three licences ask that their whole text goes with the fonts and icons, so this site serves it. */
const LICENCE_TEXTS = "/licences.txt";

/**
 * Who made what this site uses. The Credits window shows this list, and nothing else.
 *
 * To add a source: write it in the LICENCE.md beside the file, then here. `credits.test.ts` fails when one is missing.
 */
export const LICENCES = {
  by: { name: "CC BY 4.0", link: "https://creativecommons.org/licenses/by/4.0/" },
  zero: { name: "CC0 1.0", link: "https://creativecommons.org/publicdomain/zero/1.0/" },
  ofl: { name: "SIL Open Font License 1.1", link: LICENCE_TEXTS },
  isc: { name: "ISC licence", link: LICENCE_TEXTS },
  mit: { name: "MIT licence", link: LICENCE_TEXTS },
  ogl: {
    name: "Open Government Licence v3.0",
    link: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
  },
} as const;

/** The licence asks for these words when the source gives none of its own. */
export const OGL_STATEMENT =
  "Contains public sector information licensed under the Open Government Licence v3.0.";

export interface Source {
  /** The name that its maker gave it. */
  work: string;
  maker: string;
  link: string;
  licence: keyof typeof LICENCES;
  /** The maker's own line, where the licence asks to keep one. */
  copyright?: string;
}

export interface Credit {
  /** For a 3D car or a font, the name of its file. */
  id: string;
  /** What it is on this site. */
  name: string;
  sources: readonly Source[];
  /** What we changed, or how we made it. */
  changes?: string;
}

export interface CreditGroup {
  id: "pictures" | "cars" | "records" | "fonts" | "icons";
  title: string;
  /** The group in a few words, for the card in the chat. */
  short: string;
  /** For every credit in the group. */
  note?: string;
  /** One licence for the whole group. The note links to it. */
  licence?: keyof typeof LICENCES;
  credits: readonly Credit[];
}

const vinish = (work: string): Source => ({
  work,
  maker: "vinish.dev",
  link: "https://vinish.dev/free-3d-models/realistic-cars",
  licence: "by",
});

const CARS_IN_3D: readonly Credit[] = [
  {
    id: "hatchback",
    name: "Hatchback",
    sources: [vinish("Hot Hatchback")],
    changes: "We also removed hidden parts and some fine detail.",
  },
  {
    id: "saloon",
    name: "Saloon",
    sources: [vinish("Sport Sedan")],
    changes: "We also removed hidden parts and some fine detail, and made the wheels silver.",
  },
  {
    id: "estate",
    name: "Estate",
    sources: [vinish("Sport Sedan")],
    changes:
      "We made it from our saloon, with a longer roof, roof rails, new rear windows and a tailgate.",
  },
  {
    id: "suv",
    name: "SUV",
    sources: [
      {
        work: "Compact SUV",
        maker: "Mint",
        link: "https://mint.gg/free-3d-models/compact-suv",
        licence: "zero",
      },
      vinish("Luxury SUV"),
    ],
    changes:
      "We smoothed Mint’s body and fitted the cabin, wheels and brakes of the Luxury SUV. The windows, lights and grille are ours.",
  },
  {
    id: "coupe",
    name: "Coupe",
    sources: [vinish("Grand Tourer")],
    changes: "We also removed hidden parts and some fine detail, and made the wheels silver.",
  },
  {
    id: "van",
    name: "Van",
    sources: [
      {
        work: "White Delivery Van",
        maker: "Mint",
        link: "https://mint.gg/free-3d-models/white-delivery-van",
        licence: "zero",
      },
      {
        work: "High-Roof Delivery Van",
        maker: "Tevy",
        link: "https://tevy.dev/models/delivery-van",
        licence: "zero",
      },
    ],
    changes:
      "We smoothed Mint’s body and fitted Tevy’s cab, wheels and brakes. The windows, lights and doors are ours.",
  },
];

/** A car can have the same source as another. Each stands here once. */
const SOURCES_IN_3D = CARS_IN_3D.flatMap(({ sources }) => sources).filter(
  ({ work }, index, all) => all.findIndex((one) => one.work === work) === index,
);

export const CREDIT_GROUPS: readonly CreditGroup[] = [
  {
    id: "pictures",
    title: "Pictures",
    short: "Views of our 3D cars, and some made with an AI picture generator",
    credits: [
      {
        id: "shape-pictures",
        name: "Car shapes",
        sources: SOURCES_IN_3D,
        changes:
          "Views of our 3D cars, painted light blue, with small faults repaired. They are illustrations, not photos of a real car.",
      },
      {
        id: "model-pictures",
        name: "Car models",
        sources: [vinish("Hot Hatchback")],
        changes:
          "Made with an AI picture generator from a view of this 3D car, changed into each model. They are illustrations, not photos of a real car.",
      },
      {
        id: "page-pictures",
        name: "Pricing and privacy pages",
        sources: [],
        changes: "Made for Kerbscope with an AI picture generator.",
      },
    ],
  },
  {
    id: "cars",
    title: "3D cars",
    short: "vinish.dev, Mint and Tevy",
    note: "We changed every car. We replaced its textures with plain colours and left its number plates blank. The 3D view mirrors it for right-hand drive and changes its paint.",
    credits: CARS_IN_3D,
  },
  {
    id: "records",
    title: "Car records",
    short: "DVLA and DVSA",
    note: OGL_STATEMENT,
    licence: "ogl",
    credits: [
      {
        id: "vehicle",
        name: "Tax and vehicle details",
        sources: [
          {
            work: "Vehicle Enquiry Service",
            maker: "DVLA",
            link: "https://developer-portal.driver-vehicle-licensing.api.gov.uk/",
            licence: "ogl",
          },
        ],
      },
      {
        id: "mot",
        name: "MOT history",
        sources: [
          {
            work: "MOT History API",
            maker: "DVSA",
            link: "https://documentation.history.mot.api.gov.uk/",
            licence: "ogl",
          },
        ],
      },
      {
        id: "recalls",
        name: "Safety recalls",
        sources: [
          {
            work: "Vehicle recalls",
            maker: "DVSA",
            link: "https://www.gov.uk/check-vehicle-recall",
            licence: "ogl",
          },
        ],
      },
      {
        id: "similar",
        name: "Similar cars",
        sources: [
          {
            work: "Anonymised MOT tests and results",
            maker: "DVSA",
            link: "https://www.data.gov.uk/dataset/c63fca52-ae4c-4b75-bab5-8b4735e1a4c9/anonymised-mot-tests-and-results",
            licence: "ogl",
          },
        ],
      },
    ],
  },
  {
    id: "fonts",
    title: "Fonts",
    short: "Onest and JetBrains Mono",
    credits: [
      {
        id: "onest",
        name: "Words",
        sources: [
          {
            work: "Onest",
            maker: "The Onest Project Authors",
            link: "https://github.com/simpals/onest",
            licence: "ofl",
            copyright: "Copyright 2021 The Onest Project Authors",
          },
        ],
      },
      {
        id: "jetbrains-mono",
        name: "Number plates and figures",
        sources: [
          {
            work: "JetBrains Mono",
            maker: "The JetBrains Mono Project Authors",
            link: "https://github.com/JetBrains/JetBrainsMono",
            licence: "ofl",
            copyright: "Copyright 2020 The JetBrains Mono Project Authors",
          },
        ],
      },
    ],
  },
  {
    id: "icons",
    title: "Icons",
    short: "Our own, with some from Lucide and Feather",
    credits: [
      {
        id: "icons",
        name: "Buttons and labels",
        sources: [
          {
            work: "Lucide",
            maker: "Lucide",
            link: "https://lucide.dev/",
            licence: "isc",
            copyright: "Copyright (c) 2026 Lucide Icons and Contributors",
          },
          {
            work: "Feather",
            maker: "Feather",
            link: "https://feathericons.com/",
            licence: "mit",
            copyright: "Copyright (c) 2013-present Cole Bemis",
          },
        ],
        changes:
          "We changed the thickness of most lines. The car parts and most others are our own.",
      },
    ],
  },
];
