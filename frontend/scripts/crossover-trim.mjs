// Curves measured on the approved Mint body. All coordinates use the source
// units from crossover.mjs. Strips and panels are combined by material.
const mix = (a, b, t) => a + (b - a) * t;
const tau = Math.PI * 2;
function curve(points, x) {
  for (let i = 1; i < points.length; i++) {
    const [l, v] = points[i - 1],
      [r, w] = points[i];
    if (x <= r) return mix(v, w, Math.max(0, (x - l) / (r - l)));
  }
  return points.at(-1)[1];
}
function screen(x, y, d = 0) {
  const z = curve(
    [
      [140, 470],
      [160, 442],
      [200, 382],
      [225, 345],
      [245, 313],
      [265, 280],
      [305, 212],
      [318, 187],
      [330, 165],
    ],
    y,
  );
  return [x, y, z - 0.00066 * x * x + 7 + d];
}
const tail = (x, y, d = 0) => [x, y, -(864 - (y - 200) * 1.24 - 0.000772 * x * x + d)];
const grille = (x, y, d = 0) => [
  x,
  y,
  929 - 0.00063 * x * x + Math.max(0, -y - 12) * 0.26 - Math.max(0, y - 25) * 0.4 + d,
];
const headTop = [
  [193, 34],
  [195, 38],
  [204, 39],
  [248, 43],
  [291, 49],
  [328, 56],
  [353, 62],
  [359, 62],
  [361, 59],
];
const headBase = [
  [193, 9],
  [196, 5],
  [207, 0],
  [239, -6],
  [279, -13],
  [308, -17],
  [322, -16],
  [337, -11],
  [346, -3],
  [352, 9],
  [358, 32],
  [361, 55],
];
function lamps(patch, sign) {
  function head(x, y, d) {
    const z = curve(
      [
        [191, 900],
        [210, 895],
        [226, 888],
        [240, 880],
        [260, 867],
        [290, 846],
        [320, 821],
        [340, 800],
        [350, 786],
        [360, 768],
        [365, 759],
      ],
      x,
    );
    return [
      sign * (x + 0.36 * d),
      y,
      z - (y - 15) * (0.26 + (x - 205) * 0.00067) - Math.max(0, y - 37) * 0.23 + d + 3.6,
    ];
  }
  for (const [name, pad, depth] of [
    ["Lamp_Wall", 0, 0],
    ["AlloyTrim", 2, 1],
    ["Housing", 3.5, 1.8],
    ["Lens", 2.5, 9],
  ]) {
    patch(name, 28, 5, (u, v) => {
      const x = mix(193 + pad, 361 - pad, u);
      return head(x, mix(curve(headBase, x) + pad, curve(headTop, x) - pad, v), depth);
    });
  }
  // Three recessed projectors inside each cover.
  for (const [cx, cy, w, h] of [
    [240, 16, 31, 18],
    [278, 16, 34, 23],
    [318, 18, 33, 27],
  ]) {
    const pocket = (a, b, d) => head(cx + (w * a) / 2 + 2.7 * b, cy + (h * b) / 2 + a * 1.65, d);
    for (const [name, rx, ry, d] of [
      ["Housing", 1.04, 1.13, 3.3],
      ["AlloyTrim", 0.94, 0.99, 4.2],
      ["Housing", 0.82, 0.82, 4.6],
      ["Projector", 0.7, 0.66, 5.6],
    ]) {
      patch(name, 5, 4, (u, v) => {
        const a = 2 * u - 1,
          b = 2 * v - 1;
        return pocket(rx * a * (1 - 0.1 * b ** 6), ry * b * (1 - 0.09 * a ** 6), d);
      });
    }
    for (let row = 0; row < 4; row++)
      patch(row === 2 ? "LED" : "AlloyTrim", 4, 1, (u, v) =>
        pocket((u - 0.5) * 1.18, -0.55 + row * 0.285 + 0.19 * v, 6.6 + v * 0.3),
      );
  }
  const guide = [
    [199, 31],
    [225, 33],
    [260, 37],
    [306, 44],
    [335, 50],
    [349, 53],
    [352, 52],
    [352, 48],
    [346, 21],
    [341, 10],
    [335, 3],
    [320, -4],
  ];
  for (const [name, width, depth] of [
    ["Housing", 10, 4.1],
    ["Chrome", 8, 5.2],
    ["LED", 4.8, 6.7],
  ]) {
    for (let i = 1; i < guide.length; i++) {
      const [x, y] = guide[i - 1],
        [a, b] = guide[i];
      const length = Math.hypot(b - y, a - x);
      patch(name, 5, 1, (u, v) => {
        const k = (width * (v - 0.5)) / length,
          t = mix(-1 / length, 1 + 1 / length, u);
        return head(mix(x, a, t) + k * (b - y), mix(y, b, t) - k * (a - x), depth);
      });
    }
  }
  for (let i = 0; i < 4; i++)
    patch(i === 3 ? "Amber" : "Chrome", 1, 1, (u, v) =>
      head(202 + 4.5 * i + 4.5 * v + 2 * u, 9 + 14 * v, 5),
    );
}

function windows(patch, sign) {
  const top = [
    [-598, 224],
    [-582, 239],
    [-543, 268],
    [-518, 280],
    [-477, 293],
    [-422, 303],
    [-368, 309],
    [-278, 314],
    [-175, 317],
    [-70, 318],
    [0, 316],
    [64, 311],
    [97, 304],
    [118, 297],
    [157, 275],
    [201, 246],
    [247, 212],
    [293, 174],
    [324, 146],
  ];
  const base = [
    [-598, 218],
    [-573, 205],
    [-525, 193],
    [-440, 177],
    [-350, 165],
    [-207, 155],
    [-105, 150],
    [40, 143],
    [186, 137],
    [284, 135],
    [324, 136],
  ];
  function side(z, y, d = 0) {
    const r = Math.max(0, (-z - 320) / 300);
    return [
      sign *
        (347.8 -
          0.368 * (y - 150) +
          0.00024 * (y - 235) ** 2 -
          20 * r * r +
          Math.max(0, 170 - y) * 0.24 +
          d),
      y,
      z,
    ];
  }
  const strip = (name, n, f) => patch(name, n, 8, f, "x", sign);
  strip("Glass", 48, (u, v) => {
    const z = mix(-598, 324, u);
    return side(z, mix(curve(base, z), curve(top, z), v));
  });
  for (const [line, width, name] of [
    [base, 7, "Seal"],
    [top, 8, "Seal"],
    [base, 2.5, "Chrome"],
  ]) {
    patch(
      name,
      60,
      1,
      (u, v) => {
        const z = mix(-598, 324, u);
        return side(z, curve(line, z) + (v - 0.5) * width, name === "Chrome" ? 3 : 1.5);
      },
      "x",
      sign,
    );
  }
  for (const [bottom, upper, width] of [
    [-458, -404, 16],
    [-97, -118, 38],
    [303, 115, 29],
  ]) {
    strip("Seal", 3, (u, v) => {
      const z = mix(bottom, upper, v) + width * (u - 0.5);
      return side(z, mix(curve(base, z), curve(top, z), v), 2);
    });
  }
}

function doors(patch, shoulder, sign) {
  const side = (z, y, d) => [sign * (shoulder(y, z) + d), y, z];
  for (const [z, y, axle] of [
    [-15, 73, "Front"],
    [-446, 98, "Rear"],
  ]) {
    const grip = (a, b, d) => side(z + a, y + b - 0.052 * a, d);
    patch(
      "Recess",
      24,
      2,
      (u, v) => grip(40 * Math.cos(tau * u) * v, 11 * Math.sin(tau * u) * v, 2),
      "x",
      sign,
    );
    patch(
      "Handle_" + axle + (sign > 0 ? "Right" : "Left"),
      20,
      10,
      (u, v) => {
        const a = u * 2 - 1,
          r = Math.sqrt(Math.max(0.00001, 1 - a ** 10));
        return grip(
          40 * a,
          6.2 * Math.cos(tau * v) * r,
          6.2 + 4.15 * Math.sin(tau * v) * r - 3 * a ** 4,
        );
      },
      "x",
      sign,
    );
  }
  for (const line of [
    [
      [-143, 330],
      [-118, 343],
      [35, 336],
      [139, 319],
    ],
    [
      [-143, -111],
      [50, -90],
      [148, -102],
    ],
    [
      [-139, -344],
      [-66, -380],
      [10, -440],
      [96, -499],
      [182, -538],
    ],
  ]) {
    patch(
      "Gap",
      1,
      42,
      (u, v) => {
        const y = mix(line[0][0], line.at(-1)[0], v);
        return side(curve(line, y) + (u - 0.5) * 1.45, y, 1.7);
      },
      "x",
      sign,
    );
  }
}

// The grille, rear strip and number plates are separate from the headlights.
export function addTrim(patch, shoulder) {
  for (const sign of [1, -1]) {
    lamps(patch, sign);
    windows(patch, sign);
    doors(patch, shoulder, sign);
  }
  for (const [name, fn, width, top, base, direction] of [
    [
      "Windscreen",
      screen,
      315,
      [
        [0, 317],
        [212, 311],
        [254, 305],
        [267, 295],
        [320, 150],
      ],
      [
        [0, 151],
        [245, 147],
        [320, 146],
      ],
      1,
    ],
    [
      "Glass",
      tail,
      281,
      [
        [0, 283],
        [110, 282],
        [223, 278],
        [246, 263],
        [286, 191],
      ],
      [
        [0, 187],
        [286, 189],
      ],
      -1,
    ],
  ]) {
    patch(
      name,
      36,
      10,
      (u, v) => {
        const x = width * (2 * u - 1);
        return fn(x, mix(curve(base, Math.abs(x)), curve(top, Math.abs(x)), v), 1);
      },
      "z",
      direction,
    );
    for (const line of [top, base])
      patch(
        "Seal",
        44,
        1,
        (u, v) => {
          const x = (width + 3) * (2 * u - 1);
          return fn(x, curve(line, Math.abs(x)) + (v - 0.5) * 10, 3);
        },
        "z",
        direction,
      );
  }
  patch("Wiper", 18, 1, (u, v) => screen(mix(-270, 270, u), 152 + 4 * v, 7));
  patch("Wiper", 8, 1, (u, v) => tail(125 * u, 191 + 6 * v, 24), "z", -1);
  patch("Intake", 28, 7, (u, v) => {
    const y = mix(-51, 39, v);
    return grille(
      (2 * u - 1) *
        curve(
          [
            [-51, 145],
            [-42, 166],
            [-4, 200],
            [32, 200],
            [39, 194],
          ],
          y,
        ),
      y,
    );
  });
  for (const y of [-42, -29, -16, -3, 10, 23, 32]) {
    const w = curve(
      [
        [-42, 162],
        [-4, 194],
        [23, 194],
      ],
      y,
    );
    patch(y === 32 ? "Chrome" : "Pattern", 24, 1, (u, v) => grille(w * (u * 2 - 1), y + 4 * v, 3));
  }
  patch(
    "TailLight",
    36,
    2,
    (u, v) => {
      const x = (2 * u - 1) * 340;
      const depth = curve(
        [
          [0, 934],
          [60, 931],
          [120, 924],
          [180, 913],
          [220, 902],
          [260, 888],
          [300, 868],
          [320, 854],
          [340, 833],
        ],
        Math.abs(x),
      );
      return [x, 105 + 16 * v, -depth];
    },
    "z",
    -1,
  );
  for (const sign of [1, -1])
    patch(
      sign > 0 ? "Plate_Front" : "Plate_Rear",
      1,
      1,
      (u, v) => [
        (2 * u - 1) * 112,
        (sign > 0 ? -118 : -29) + 48 * v,
        sign * (sign > 0 ? 957 : 956),
      ],
      "z",
      sign,
    );
}
