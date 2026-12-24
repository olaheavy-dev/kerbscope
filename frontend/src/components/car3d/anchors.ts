import { AXLES } from "./hatchbackShape";

export type Anchor = readonly [x: number, y: number, z: number];

const { front, rear, height } = AXLES;
const NEARSIDE = -0.9;
const OFFSIDE = 0.9;

/**
 * Where each MOT zone sits on the car. A zone with no side in the MOT text uses the nearside,
 * the side the first view shows. The panel text never claims a side the MOT did not record.
 */
const ANCHORS: Record<string, Anchor> = {
  front_left_brake: [front, height, NEARSIDE],
  front_right_brake: [front, height, OFFSIDE],
  front_brakes: [front, height, NEARSIDE],
  rear_left_brake: [rear, height, NEARSIDE],
  rear_right_brake: [rear, height, OFFSIDE],
  rear_brakes: [rear, height, NEARSIDE],
  brakes: [front, height, NEARSIDE],
  front_left_tyre: [front + 0.2, 0.12, NEARSIDE],
  front_right_tyre: [front + 0.2, 0.12, OFFSIDE],
  front_tyres: [front + 0.2, 0.12, NEARSIDE],
  rear_left_tyre: [rear - 0.2, 0.12, NEARSIDE],
  rear_right_tyre: [rear - 0.2, 0.12, OFFSIDE],
  rear_tyres: [rear - 0.2, 0.12, NEARSIDE],
  tyres: [front + 0.2, 0.12, NEARSIDE],
  front_left_suspension: [front, 0.76, NEARSIDE],
  front_right_suspension: [front, 0.76, OFFSIDE],
  front_suspension: [front, 0.76, NEARSIDE],
  rear_left_suspension: [rear, 0.76, NEARSIDE],
  rear_right_suspension: [rear, 0.76, OFFSIDE],
  rear_suspension: [rear, 0.76, NEARSIDE],
  suspension: [front, 0.76, NEARSIDE],
  front_lights: [1.86, 0.64, -0.62],
  rear_lights: [-1.92, 0.78, -0.62],
  windscreen: [0.7, 1.2, 0],
  rear_glass: [-1.82, 1.2, 0],
  mirrors: [0.72, 1.02, -0.98],
  engine_bay: [1.4, 0.92, 0],
  chassis_underbody: [0, 0.2, NEARSIDE],
  exhaust_emissions: [-2.02, 0.32, 0.45],
  general: [0, 0.62, NEARSIDE],
};

export function anchorFor(zone: string): Anchor {
  return ANCHORS[zone] ?? ANCHORS.general!;
}
