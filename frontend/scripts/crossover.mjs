// The shapes below follow the original file's axes, before the crossover profile is applied.
export function trim(name, indices, xyz) {
  if (name !== "Paint_Pearl" && name !== "Satin") return [[name, indices]];
  const colour = [],
    black = [];
  for (let i = 0; i < indices.length; i += 3) {
    const tri = indices.subarray(i, i + 3);
    const height = tri.reduce((sum, k) => sum + xyz[3 * k + 1], 0) / 3;
    const width = Math.abs(tri.reduce((sum, k) => sum + xyz[3 * k], 0) / 3);
    const z = tri.reduce((sum, k) => sum + xyz[3 * k + 2], 0) / 3;
    if (name === "Satin" && z > 2.1 && height > 0.58 && height < 0.84) continue;
    const dark = name === "Satin" || height > 1.643 || width > 1.0;
    (dark ? black : colour).push(...tri);
  }
  return [
    [name, new Uint16Array(colour)],
    ["Contrast", new Uint16Array(black)],
  ].filter(([, ids]) => ids.length);
}

// Build trim as strips between pairs of points. Mirroring a strip makes the opposite side.
export function details() {
  const parts = new Map();
  function strip(name, rows) {
    if (!parts.has(name)) parts.set(name, { positions: [], indices: [] });
    const { positions, indices } = parts.get(name);
    for (const side of [1, -1]) {
      rows.forEach(([a, b], i) => {
        const n = positions.length / 3;
        for (const [x, y, z] of [a, b]) positions.push(x * side, y, z);
        if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1);
      });
    }
  }
  const nose = (x, y) => [
    x,
    y,
    2.431 - 0.17 * x * x - 0.72 * Math.max(0, x - 0.54) ** 2 - 0.057 * (y - 0.55),
  ];
  const back = (x, y) => [x, y, -2.521 + 0.162 * x * x + 0.8 * Math.max(0, x - 0.77)];
  function panel(name, surface, rows) {
    const line = rows.map(([x, low, high]) => [surface(x, low), surface(x, high)]);
    strip(name, line);
    if (name !== "Piano" && name !== "Intake" && name !== "Tail") return;
    // Return each rim into the bumper so there are no floating edges in profile.
    const depth = name === "Tail" ? 0.055 : -0.085;
    const rim = ([x, y, z]) => [
      [x, y, z],
      [x, y, z + depth],
    ];
    for (const side of [0, 1])
      strip(
        name,
        line.map((pair) => rim(pair[side])),
      );
    strip(name, line.at(-1).map(rim));
    if (rows[0][0] !== 0) strip(name, line[0].map(rim));
  }
  const grille = [
    [0, 0.551, 0.91],
    [0.28, 0.552, 0.908],
    [0.48, 0.55, 0.907],
    [0.56, 0.555, 0.9],
    [0.61, 0.64, 0.82],
  ];
  panel("Piano", nose, grille);
  panel(
    "TrimLine",
    (x, y) => [x, y, nose(x, y)[2] + 0.004],
    grille.map(([x, y]) => [x, y, y + 0.016]),
  );
  for (let row = 0; row < 5; row++) {
    for (let j = 0; j < 9; j++) {
      const x = 0.034 + j * 0.068 + (row % 2) * 0.033,
        y = 0.607 + 0.058 * row;
      if (x > 0.57 || y < 0.575 + x * x * 0.15) continue;
      panel("Pattern", (u, v) => [u, v, nose(u, v)[2] + 0.008], [
        [x - 0.028, y, y + 0.007],
        [x, y - 0.017, y - 0.005],
        [x + 0.028, y, y + 0.007],
      ]);
    }
  }
  const cheek = (x, y) => [
    x,
    y,
    2.382 - 0.42 * (x - 0.58) - 0.6 * (x - 0.58) ** 2 - 0.03 * (y - 0.6),
  ];
  panel("Intake", cheek, [
    [0.525, 0.553, 0.87],
    [0.59, 0.482, 0.824],
    [0.69, 0.473, 0.795],
    [0.79, 0.47, 0.793],
    [0.85, 0.52, 0.79],
    [0.858, 0.7, 0.79],
  ]);
  const inlay = (x, y) => [x, y, cheek(x, y)[2] + 0.009];
  panel("Fog", inlay, [
    [0.66, 0.538, 0.561],
    [0.765, 0.537, 0.566],
    [0.811, 0.54, 0.577],
  ]);
  strip("RunningLight", [
    [
      [0.57, 0.887, 2.373],
      [0.575, 0.916, 2.373],
    ],
    [
      [0.78, 0.885, 2.267],
      [0.78, 0.912, 2.267],
    ],
    [
      [0.902, 0.921, 2.111],
      [0.899, 0.944, 2.111],
    ],
  ]);
  strip("RunningLight", [
    [
      [0.57, 0.89, 2.373],
      [0.594, 0.89, 2.373],
    ],
    [inlay(0.621, 0.79), inlay(0.65, 0.8)],
    [inlay(0.767, 0.627), inlay(0.806, 0.628)],
    [inlay(0.733, 0.538), inlay(0.75, 0.538)],
  ]);
  strip(
    "Cladding",
    [-1.08, -0.75, 0, 0.72, 1.05].map((z) => [
      [0.979, 0.372, z],
      [0.99, 0.48 + 0.04 * Math.abs(z), z],
    ]),
  );
  panel("Tail", back, [
    [0, 1.074, 1.104],
    [0.38, 1.065, 1.105],
    [0.62, 1.04, 1.111],
    [0.78, 1.046, 1.13],
    [0.875, 1.105, 1.14],
  ]);
  panel("TailLight", (x, y) => [x, y, back(x, y)[2] - 0.006], [
    [0, 1.082, 1.096],
    [0.38, 1.079, 1.099],
    [0.62, 1.075, 1.102],
    [0.78, 1.092, 1.119],
    [0.865, 1.119, 1.137],
  ]);
  for (const axle of [1.47, -1.5]) {
    const points = [];
    for (let i = 0; i <= 28; i++) {
      const t = -0.13 + ((Math.PI + 0.26) * i) / 28;
      const edge = (r) => [
        1.008 - 0.022 * Math.cos(t) ** 2,
        0.39 + r * Math.sin(t),
        axle + r * Math.cos(t),
      ];
      points.push([edge(0.415), edge(0.478)]);
    }
    strip("Cladding", points);
  }
  return parts;
}
