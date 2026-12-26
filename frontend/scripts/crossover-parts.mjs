import { axle, scale } from "./crossover.mjs";

// The same scale and centre for each wheel, brake, spring and damper.
const radius = 166.5;
const fit = radius / 0.39;
const height = radius;
export function fitNodes(nodes) {
  for (const node of nodes) {
    if (node.name.startsWith("Wheel_")) {
      const [x, , z] = node.translation;
      node.translation = [338 * Math.sign(x) * scale, height * scale, axle(z > 0) * scale];
    }
    if (node.name === "Steering_Wheel") {
      node.translation = cabin(0.41, 1.175, 0.25);
      node.rotation = [Math.sin(-0.215), 0, 0, Math.cos(-0.215)];
    }
  }
}

function cabin(x, y, z) {
  return [380 * x * scale, (415 * y + 10) * scale, (430 * z + 87) * scale];
}

export function runningGear(mesh, name, positions, normals) {
  const gear = ["Spring", "Damper", "Pad", "Caliper_Black"].includes(name);
  if (
    mesh === 0 &&
    !gear &&
    ![
      "Exhaust",
      "Seat_Cream",
      "Seat_Insert_Cream",
      "Trim",
      "Wood",
      "Headliner",
      "Mirror_Case",
    ].includes(name)
  )
    return false;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      y = positions[i + 1],
      z = positions[i + 2];
    let point;
    if (mesh === 1) point = [x * fit * scale, y * fit * scale, z * fit * scale];
    else if (mesh === 2) point = [380 * x * scale, 415 * y * scale, 430 * z * scale];
    else if (gear) {
      const dx = x - Math.sign(x) * (z > 0 ? 0.845 : 0.85);
      point = [
        (338 * Math.sign(x) + dx * fit) * scale,
        y * fit * scale,
        (axle(z > 0) + (z - (z > 0 ? 1.47 : -1.5)) * fit) * scale,
      ];
    } else if (name === "Exhaust") point = [x * 0.84, y * 0.88, z * 0.85];
    else point = cabin(x, y, z + (name.startsWith("Seat") ? 0.111 : 0));
    if (mesh === 2 || (!gear && mesh === 0)) {
      const sizes = name === "Exhaust" ? [0.84, 0.88, 0.85] : [380, 415, 430];
      const n = sizes.map((v, j) => normals[i + j] / v);
      const length = Math.hypot(...n) || 1;
      normals.set(
        n.map((v) => v / length),
        i,
      );
    }
    positions.set(point, i);
  }
  return true;
}

const palette = {
  Paint_Pearl: 0x679bc0,
  Cladding: 0x21262d,
  Seal: 0x101820,
  Intake: 0x0b1119,
  Pattern: 0x434a55,
  Recess: 0x263d4c,
  Gap: 0x172433,
  Chrome: 0xbac6d1,
  Mirror: 0x91a4b3,
  Wiper: 0x111416,
  Glass: 0x213848,
  Windscreen: 0x354b5c,
  Tail: 0x641520,
  TailLight: 0x9c1721,
  Housing: 0x101720,
  Lamp_Wall: 0x090e18,
  AlloyTrim: 0x667684,
  Projector: 0x668399,
  Amber: 0xe89b42,
  LED: 0xe6f5ff,
  Lens: 0x9ab1c7,
};
export function finish(name) {
  const paint = name.startsWith("Handle_") ? "Paint_Pearl" : name;
  const hex = palette[paint];
  if (hex === undefined && !name.startsWith("Plate_")) throw Error("No colour for " + name);
  const rgb = [16, 8, 0].map((shift) => (((hex >> shift) & 255) / 255) ** 2.2);
  const alpha = { Glass: 0.64, Windscreen: 0.44, Lens: 0.15 }[name] ?? 1;
  const plate = name === "Plate_Front" ? [0.9, 0.91, 0.88, 1] : [0.89, 0.54, 0.03, 1];
  return {
    name,
    doubleSided: true,
    alphaMode: alpha < 1 ? "BLEND" : "OPAQUE",
    pbrMetallicRoughness: {
      baseColorFactor: name.startsWith("Plate_") ? plate : [...rgb, alpha],
      roughnessFactor: alpha < 1 ? 0.21 : 0.52,
      metallicFactor: name === "Chrome" ? 0.63 : 0.13,
    },
    emissiveFactor: name === "LED" ? [0.69, 0.79, 0.93] : [0, 0, 0],
  };
}
