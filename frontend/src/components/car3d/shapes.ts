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

export type DrawnArchetype = "Estate" | "Van";
export type ModelArchetype = Exclude<VehicleArchetype, DrawnArchetype>;

export function hasModel(shape: VehicleArchetype): shape is ModelArchetype {
  return Object.hasOwn(MODELS, shape);
}

export const CAR_SHAPES: Record<DrawnArchetype, CarShape> = {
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
export function roofHeight(shape: Measures): number {
  return shape.cabin.base + shape.cabin.height + 0.035;
}

/** What placing pins and the camera needs, for a drawn car or a model file. */
export type Measures = Omit<CarShape, "shoulder" | "windows" | "doors" | "tallDoors" | "cabin"> & {
  cabin: Pick<CarShape["cabin"], "base" | "height" | "front" | "rear">;
  rearWheelRadius?: number;
};

/** Measured from hatchback.glb. */
const HATCHBACK_MODEL: Measures = {
  halfLength: 2.11,
  halfWidth: 0.93,
  frontAxle: 1.32,
  rearAxle: -1.28,
  wheelRadius: 0.325,
  archRadius: 0.375,
  sill: 0.2,
  belt: 0.95,
  cabin: {
    base: 0.87,
    height: 0.565,
    front: [0.86, 0.02],
    rear: [-1.98, -1.6],
  },
};

type Point = readonly [length: number, height: number, distanceFromCentre: number];

export interface Model {
  // Use the positive side here. The MOT text decides which side to show.
  points: {
    frontLight: Point;
    rearLight: Point;
    rearGlassHeight: number;
    mirror: Point;
    frontSpring: Point;
    rearSpring: Point;
    // A pad and its calliper share a centre, offset from the hub.
    frontPad: Point;
    rearPad: Point;
    exhaust: Point;
    disc: readonly [front: number, rear: number];
    tyre: readonly [front: number, rear: number];
  };
  file: string;
  title: string;
  bodySource?: string;
  paint: string;
  caliper: string;
  tread: string;
  measures: Measures;
}

// Extents, axle centres and glass edges measured from the prepared files, in metres.
// The body width excludes the mirrors. Leave the URL literals visible to the bundler.
export const MODELS: Record<ModelArchetype, Model> = {
  Hatchback: {
    points: {
      frontLight: [1.76, 0.68, 0.68],
      rearGlassHeight: 1.18,
      rearLight: [-1.85, 0.86, 0.68],
      mirror: [0.51, 0.98, 0.95],
      frontSpring: [1.27, 0.49, 0.61],
      rearSpring: [-1.33, 0.49, 0.61],
      frontPad: [1.47, 0.27, 0.755],
      rearPad: [-1.42, 0.27, 0.755],
      exhaust: [-1.92, 0.23, 0.33],
      disc: [0.76, 0.76],
      tyre: [0.78, 0.78],
    },
    file: new URL("../../assets/vehicles/3d/hatchback.glb", import.meta.url).href,
    title: "Hot Hatchback",
    paint: "Paint_Red",
    caliper: "Caliper_Red",
    tread: "Tread_Sport",
    measures: HATCHBACK_MODEL,
  },
  Saloon: {
    points: {
      frontLight: [1.97, 0.66, 0.68],
      rearGlassHeight: 1.22,
      rearLight: [-2.22, 0.88, 0.61],
      mirror: [0.49, 1, 0.95],
      frontSpring: [1.38, 0.51, 0.63],
      rearSpring: [-1.48, 0.51, 0.63],
      frontPad: [1.598, 0.284, 0.78],
      rearPad: [-1.598, 0.284, 0.78],
      exhaust: [-2.13, 0.2, 0.31],
      disc: [0.78, 0.78],
      tyre: [0.8, 0.8],
    },
    file: new URL("../../assets/vehicles/3d/saloon.glb", import.meta.url).href,
    title: "Sport Sedan",
    paint: "Paint_Grey",
    caliper: "Caliper_Red",
    tread: "Tread_Sport",
    measures: {
      halfLength: 2.479,
      halfWidth: 0.96,
      frontAxle: 1.43,
      rearAxle: -1.43,
      wheelRadius: 0.345,
      archRadius: 0.4,
      sill: 0.18,
      belt: 0.969,
      cabin: { base: 0.969, height: 0.449, front: [0.836, 0.038], rear: [-1.826, -0.929] },
    },
  },
  SUV: {
    points: {
      frontLight: [1.96, 0.92, 0.65],
      rearGlassHeight: 1.42,
      rearLight: [-2, 1.13, 0.72],
      mirror: [0.59, 1.32, 0.93],
      frontSpring: [1.26, 0.54, 0.62],
      rearSpring: [-1.4, 0.54, 0.62],
      frontPad: [1.48, 0.323, 0.761],
      rearPad: [-1.518, 0.324, 0.761],
      exhaust: [-1.78, 0.3, 0.25],
      disc: [0.76, 0.76],
      tyre: [0.78, 0.78],
    },
    file: new URL("../../assets/vehicles/3d/suv.glb", import.meta.url).href,
    title: "Luxury SUV",
    bodySource: "https://mint.gg/free-3d-models/compact-suv",
    paint: "Paint_Pearl",
    caliper: "Caliper_Black",
    tread: "Tread_Car",
    measures: {
      halfLength: 2.21,
      halfWidth: 0.93,
      frontAxle: 1.31,
      rearAxle: -1.353,
      wheelRadius: 0.385,
      archRadius: 0.43,
      sill: 0.33,
      belt: 1.21,
      cabin: { base: 1.21, height: 0.51, front: [1.07, 0.41], rear: [-2.04, -1.74] },
    },
  },
  Coupe: {
    points: {
      frontLight: [1.97, 0.66, 0.7],
      rearGlassHeight: 1.16,
      rearLight: [-2.19, 0.8, 0.58],
      mirror: [0.38, 0.97, 0.94],
      frontSpring: [1.41, 0.52, 0.62],
      rearSpring: [-1.39, 0.52, 0.63],
      frontPad: [1.628, 0.294, 0.77],
      rearPad: [-1.503, 0.3, 0.78],
      exhaust: [-2.13, 0.21, 0.31],
      disc: [0.77, 0.78],
      tyre: [0.79, 0.8],
    },
    file: new URL("../../assets/vehicles/3d/coupe.glb", import.meta.url).href,
    title: "Grand Tourer",
    paint: "Paint_Maroon",
    caliper: "Caliper_Black",
    tread: "Tread_Sport",
    measures: {
      halfLength: 2.427,
      halfWidth: 0.95,
      frontAxle: 1.46,
      rearAxle: -1.34,
      wheelRadius: 0.355,
      rearWheelRadius: 0.36,
      archRadius: 0.41,
      sill: 0.182,
      belt: 0.898,
      cabin: { base: 0.898, height: 0.394, front: [0.768, -0.037], rear: [-1.551, -0.703] },
    },
  },
};

export function measuresOf(archetype: VehicleArchetype): Measures {
  return hasModel(archetype) ? MODELS[archetype].measures : CAR_SHAPES[archetype];
}

/** Frame the car from its length and height relative to the hatchback. */
export function cameraDistance(shape: Measures, aspect: number, elevation = 0) {
  const bulk = Math.max(shape.halfLength / 2.02, roofHeight(shape) / 1.47);
  // Keep a margin for the bumper corners as the car turns side-on.
  // Looking down brings the front bumper toward the bottom edge. Ease back
  // with the vertical component of the unit viewing direction. The file tests
  // check the margins at both tilt limits and partway between them.
  const verticalFit = 4.05 + 5 * elevation;
  return bulk * Math.max(aspect < 1.5 ? 7.4 : 5, 8.3 / aspect, verticalFit);
}
