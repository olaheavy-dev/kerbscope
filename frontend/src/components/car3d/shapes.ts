import type { VehicleArchetype } from "@/lib/vehicles/vehicleAssets";

type Span = readonly [from: number, to: number];

/**
 * The measurements that make one body shape, in metres. x points to the nose and 0 is the middle.
 * They describe a general car of that type, not a real model.
 */
export interface Measures {
  halfLength: number;
  halfWidth: number;
  frontAxle: number;
  rearAxle: number;
  wheelRadius: number;
  rearWheelRadius?: number;
  archRadius: number;
  sill: number;
  belt: number;
  cabin: {
    base: number;
    height: number;
    front: Span;
    rear: Span;
  };
}

/** The top of the roof, used to frame the car. */
export function roofHeight(shape: Measures): number {
  return shape.cabin.base + shape.cabin.height + 0.035;
}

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
    windscreen: Point;
    frontLight: Point;
    rearLight: Point;
    rearGlassHeight: number;
    mirror: Point;
    frontSpring: Point;
    rearSpring: Point;
    // A pad and its calliper share a centre, offset from the hub.
    frontPad: Point;
    rearPad: Point;
    exhaust?: Point;
    disc: readonly [front: number, rear: number];
    tyre: readonly [front: number, rear: number];
  };
  file: string;
  title: string;
  bodySource?: string;
  partsSource?: string;
  paint: string;
  caliper: string;
  tread: string;
  measures: Measures;
}

const SALOON: Model = {
  points: {
    windscreen: [0.466, 1.141, 0],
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
};

// Extents, axle centres and glass edges measured from the prepared files, in metres.
// The body width excludes the mirrors. Leave the URL literals visible to the bundler.
export const MODELS: Record<VehicleArchetype, Model> = {
  Hatchback: {
    points: {
      windscreen: [0.401, 1.206, 0],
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
  Saloon: SALOON,
  Estate: {
    ...SALOON,
    file: new URL("../../assets/vehicles/3d/estate.glb", import.meta.url).href,
    points: { ...SALOON.points, rearGlassHeight: 1.2 },
    measures: {
      ...SALOON.measures,
      cabin: { ...SALOON.measures.cabin, height: 0.466, rear: [-2.345, -2.029] },
    },
  },
  Van: {
    file: new URL("../../assets/vehicles/3d/van.glb", import.meta.url).href,
    title: "White Delivery Van",
    bodySource: "https://mint.gg/free-3d-models/white-delivery-van",
    partsSource: "https://tevy.dev/models/delivery-van",
    paint: "Paint_Pearl",
    caliper: "Caliper_Black",
    tread: "Tyre",
    points: {
      windscreen: [1.804, 1.849, 0],
      frontLight: [2.73, 1.03, 0.75],
      rearLight: [-2.81, 1.16, 0.95],
      // Solid rear doors. Keep rear window items on the back face.
      rearGlassHeight: 1.75,
      mirror: [1.665, 1.58, 1.14],
      // The van has no separate springs. Mark the arch above the hub.
      frontSpring: [1.993, 0.81, 0.88],
      rearSpring: [-1.81, 0.81, 0.88],
      frontPad: [1.899, 0.51, 0.863],
      rearPad: [-1.905, 0.51, 0.863],
      disc: [0.883, 0.883],
      tyre: [0.89, 0.89],
    },
    measures: {
      halfLength: 2.961,
      halfWidth: 1.074,
      frontAxle: 1.993,
      rearAxle: -1.81,
      wheelRadius: 0.394,
      archRadius: 0.435,
      sill: 0.33,
      belt: 1.47,
      cabin: { base: 1.52, height: 1.124, front: [2.122, 1.451], rear: [-2.93, -2.93] },
    },
  },
  SUV: {
    points: {
      windscreen: [0.754, 1.433, 0],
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
      windscreen: [0.372, 1.09, 0],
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
  return MODELS[archetype].measures;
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
