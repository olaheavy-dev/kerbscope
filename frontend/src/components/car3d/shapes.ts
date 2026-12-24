import type { VehicleArchetype } from "@/lib/vehicles/vehicleAssets";

export type Knot = readonly [at: number, value: number];
type Span = readonly [from: number, to: number];

export interface Window {
  key: string;
  /** Position round the cabin, from 0 at the front centre to 1 at the rear centre. */
  around: Span;
  low: Span;
  high: Span;
  /** Which ends stand upright, like a door pillar. Other ends follow the slope of the cabin. */
  upright?: readonly [front: boolean, rear: boolean];
}

/**
 * The measurements that make one body shape, in metres. x points to the nose and 0 is the middle.
 * They describe a general car of that type, not a real model.
 */
export interface CarShape {
  halfLength: number;
  halfWidth: number;
  frontAxle: number;
  rearAxle: number;
  wheelRadius: number;
  archRadius: number;
  sill: number;
  belt: number;
  /** Height of the bonnet, sides and boot along the car. */
  shoulder: readonly Knot[];
  cabin: {
    base: number;
    height: number;
    front: Span;
    rear: Span;
    /** Above 1 keeps the rear upright and then curves it in; below 1 slopes it from the start. */
    rearCurve: number;
    halfWidth: Span;
    corner: number;
  };
  windows: readonly Window[];
  /** Where the door lines fall. Each door sits between two lines. */
  doors: readonly number[];
  /** Door lines that carry on up the side of a van. */
  tallDoors?: readonly Span[];
}

const WINDSCREEN: Window = {
  key: "windscreen",
  around: [0, 0.158],
  low: [0.1, 0.1],
  high: [0.89, 0.87],
};
const REAR_SCREEN: Window = {
  key: "rear-screen",
  around: [0.862, 1],
  low: [0.32, 0.28],
  high: [0.84, 0.87],
};

export const CAR_SHAPES: Record<VehicleArchetype, CarShape> = {
  Hatchback: {
    halfLength: 2.02,
    halfWidth: 0.87,
    frontAxle: 1.27,
    rearAxle: -1.25,
    wheelRadius: 0.315,
    archRadius: 0.375,
    sill: 0.2,
    belt: 0.95,
    shoulder: [
      [-2.02, 0.9],
      [-1.85, 0.95],
      [-1.2, 0.955],
      [0, 0.925],
      [0.95, 0.91],
      [1.45, 0.865],
      [1.8, 0.805],
      [2.02, 0.74],
    ],
    cabin: {
      base: 0.87,
      height: 0.565,
      front: [1.06, 0.2],
      rear: [-1.93, -1.57],
      rearCurve: 1.5,
      halfWidth: [0.795, 0.61],
      corner: 4.6,
    },
    windows: [
      WINDSCREEN,
      {
        key: "front-window",
        around: [0.222, 0.452],
        low: [0.17, 0.17],
        high: [0.8, 0.86],
        upright: [false, true],
      },
      {
        key: "rear-window",
        around: [0.468, 0.7],
        low: [0.17, 0.24],
        high: [0.86, 0.78],
        upright: [true, false],
      },
      REAR_SCREEN,
    ],
    doors: [0.88, 0, -0.88],
  },
  Saloon: {
    halfLength: 2.34,
    halfWidth: 0.9,
    frontAxle: 1.5,
    rearAxle: -1.33,
    wheelRadius: 0.325,
    archRadius: 0.385,
    sill: 0.2,
    belt: 0.96,
    shoulder: [
      [-2.34, 0.9],
      [-2.2, 0.97],
      [-1.6, 0.985],
      [-0.8, 0.96],
      [0.2, 0.925],
      [1.1, 0.905],
      [1.7, 0.855],
      [2.1, 0.79],
      [2.34, 0.71],
    ],
    cabin: {
      base: 0.88,
      height: 0.53,
      front: [1.13, 0.2],
      rear: [-1.72, -0.98],
      rearCurve: 0.95,
      halfWidth: [0.815, 0.62],
      corner: 4.6,
    },
    windows: [
      WINDSCREEN,
      {
        key: "front-window",
        around: [0.222, 0.462],
        low: [0.17, 0.17],
        high: [0.8, 0.86],
        upright: [false, true],
      },
      {
        key: "rear-window",
        around: [0.478, 0.735],
        low: [0.17, 0.26],
        high: [0.86, 0.74],
        upright: [true, false],
      },
      { ...REAR_SCREEN, low: [0.2, 0.2] },
    ],
    doors: [0.92, -0.02, -0.92],
  },
  SUV: {
    halfLength: 2.2,
    halfWidth: 0.93,
    frontAxle: 1.38,
    rearAxle: -1.3,
    wheelRadius: 0.37,
    archRadius: 0.44,
    sill: 0.31,
    belt: 1.13,
    shoulder: [
      [-2.2, 1.06],
      [-2.05, 1.12],
      [-1.2, 1.13],
      [0, 1.1],
      [1.05, 1.09],
      [1.6, 1.055],
      [1.98, 0.99],
      [2.2, 0.9],
    ],
    cabin: {
      base: 1.04,
      height: 0.59,
      front: [1.14, 0.38],
      rear: [-2.12, -1.86],
      rearCurve: 1.6,
      halfWidth: [0.855, 0.69],
      corner: 5,
    },
    windows: [
      WINDSCREEN,
      {
        key: "front-window",
        around: [0.216, 0.41],
        low: [0.17, 0.17],
        high: [0.8, 0.86],
        upright: [false, true],
      },
      {
        key: "rear-window",
        around: [0.424, 0.61],
        low: [0.17, 0.17],
        high: [0.86, 0.86],
        upright: [true, true],
      },
      {
        key: "side-window",
        around: [0.626, 0.745],
        low: [0.19, 0.3],
        high: [0.85, 0.76],
        upright: [true, false],
      },
      REAR_SCREEN,
    ],
    doors: [0.9, 0.02, -0.84],
  },
  Estate: {
    halfLength: 2.34,
    halfWidth: 0.9,
    frontAxle: 1.5,
    rearAxle: -1.25,
    wheelRadius: 0.325,
    archRadius: 0.385,
    sill: 0.2,
    belt: 0.96,
    shoulder: [
      [-2.34, 0.9],
      [-2.18, 0.95],
      [-1.4, 0.965],
      [0, 0.93],
      [1.1, 0.91],
      [1.7, 0.86],
      [2.1, 0.795],
      [2.34, 0.715],
    ],
    cabin: {
      base: 0.88,
      height: 0.545,
      front: [1.2, 0.28],
      rear: [-2.27, -1.9],
      rearCurve: 1.5,
      halfWidth: [0.815, 0.64],
      corner: 5,
    },
    windows: [
      WINDSCREEN,
      {
        key: "front-window",
        around: [0.216, 0.4],
        low: [0.17, 0.17],
        high: [0.8, 0.86],
        upright: [false, true],
      },
      {
        key: "rear-window",
        around: [0.414, 0.592],
        low: [0.17, 0.17],
        high: [0.86, 0.86],
        upright: [true, true],
      },
      {
        key: "side-window",
        around: [0.608, 0.765],
        low: [0.18, 0.24],
        high: [0.86, 0.78],
        upright: [true, false],
      },
      REAR_SCREEN,
    ],
    doors: [0.96, 0.06, -0.84],
  },
  Coupe: {
    halfLength: 2.2,
    halfWidth: 0.91,
    frontAxle: 1.4,
    rearAxle: -1.27,
    wheelRadius: 0.335,
    archRadius: 0.39,
    sill: 0.18,
    belt: 0.89,
    shoulder: [
      [-2.2, 0.85],
      [-2.05, 0.92],
      [-1.4, 0.92],
      [-0.4, 0.87],
      [0.6, 0.85],
      [1.2, 0.83],
      [1.7, 0.77],
      [2, 0.7],
      [2.2, 0.62],
    ],
    cabin: {
      base: 0.8,
      height: 0.47,
      front: [0.93, -0.12],
      rear: [-1.98, -0.92],
      rearCurve: 0.8,
      halfWidth: [0.81, 0.58],
      corner: 4.2,
    },
    windows: [
      WINDSCREEN,
      {
        key: "front-window",
        around: [0.23, 0.535],
        low: [0.2, 0.2],
        high: [0.78, 0.84],
        upright: [false, true],
      },
      {
        key: "side-window",
        around: [0.551, 0.69],
        low: [0.21, 0.34],
        high: [0.83, 0.66],
        upright: [true, false],
      },
      { ...REAR_SCREEN, low: [0.3, 0.3] },
    ],
    doors: [0.86, -0.5],
  },
  Van: {
    halfLength: 2.5,
    halfWidth: 0.98,
    frontAxle: 1.62,
    rearAxle: -1.45,
    wheelRadius: 0.335,
    archRadius: 0.395,
    sill: 0.24,
    belt: 1.14,
    shoulder: [
      [-2.5, 1.13],
      [-2.3, 1.14],
      [0, 1.14],
      [1.5, 1.14],
      [1.95, 1.08],
      [2.3, 0.98],
      [2.5, 0.87],
    ],
    cabin: {
      base: 1.08,
      height: 0.84,
      front: [1.98, 1.02],
      rear: [-2.47, -2.42],
      rearCurve: 1.5,
      halfWidth: [0.93, 0.83],
      corner: 8,
    },
    windows: [
      { ...WINDSCREEN, low: [0.06, 0.06], high: [0.76, 0.74] },
      {
        key: "front-window",
        around: [0.2, 0.31],
        low: [0.1, 0.1],
        high: [0.5, 0.7],
        upright: [false, true],
      },
      { key: "rear-screen", around: [0.89, 0.985], low: [0.22, 0.22], high: [0.66, 0.66] },
    ],
    doors: [1.12, 0.32, -0.86],
    tallDoors: [
      [0.32, 0.92],
      [-0.86, 0.92],
    ],
  },
};

/** The top of the roof, used to frame the car. */
export function roofHeight(shape: CarShape): number {
  return shape.cabin.base + shape.cabin.height + 0.035;
}

/** Measured from hatchback.glb, which is a little bigger than the hatchback drawn by code. */
const HATCHBACK_MODEL: CarShape = {
  ...CAR_SHAPES.Hatchback,
  halfLength: 2.11,
  halfWidth: 0.93,
  frontAxle: 1.32,
  rearAxle: -1.28,
  wheelRadius: 0.325,
  cabin: { ...CAR_SHAPES.Hatchback.cabin, front: [0.86, 0.02], rear: [-1.98, -1.6] },
};

/** The measurements of the car on screen, for placing pins and the camera. */
export function measuresOf(archetype: VehicleArchetype): CarShape {
  return archetype === "Hatchback" ? HATCHBACK_MODEL : CAR_SHAPES[archetype];
}
