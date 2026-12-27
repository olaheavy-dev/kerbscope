import * as T from "three";
// Coordinates in metres. z runs towards the tail in the panel profiles.
// The original saloon stores vertex coordinates at one third scale.
export function estate(root) {
  let paint;
  root.traverse((o) => {
    if (o.material?.name === "Paint_Grey") paint = o.material;
  });
  const mix = (a, b, t) => a + (b - a) * t,
    clamp = (t) => Math.max(0, Math.min(1, t));
  const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
  const start = 0.239,
    belt = (z) => 0.982 + 0.024 * (z - 0.25);
  const mat = (color, metalness = 0.06, roughness = 0.4, opt = {}) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide, ...opt });
  const black = mat(0x0b0e12, 0.17, 0.29),
    seal = mat(0x161b22, 0.04, 0.57),
    trim = mat(0x353e47, 0.36, 0.26);
  const chrome = mat(0x9aa9b7, 0.67, 0.25),
    interior = mat(0x252c32, 0.01, 0.86);
  const red = mat(0x9b0612, 0.26, 0.24, { emissive: 0x6b0309 });
  const glass = mat(0x182938, 0.19, 0.12, {
    transparent: true,
    opacity: 0.77,
    depthWrite: false,
    side: T.FrontSide,
  });
  const clear = mat(0x182734, 0.17, 0.12, {
    transparent: true,
    opacity: 0.69,
    depthWrite: false,
    side: T.FrontSide,
  });
  glass.name = "Glass";
  clear.name = "Side_Glass";
  // Retain every part below the sill and the front half of the cabin.
  root.traverse((o) => {
    if (
      !o.isMesh ||
      ![
        paint.name,
        "Paint_Grey",
        "Glass",
        "Frit",
        "Seal",
        "Piano",
        "Carbon",
        "Skin",
        "Gap",
        "Headliner_Dark",
      ].includes(o.material.name)
    )
      return;
    const g = o.geometry,
      p = g.attributes.position,
      n = g.attributes.normal,
      ix = g.index;
    if (!ix || !p) return;
    const verts = [],
      normals = [],
      index = [],
      used = new Map();
    const points = Array.from({ length: p.count }, (_, i) => [
      p.getX(i),
      p.getY(i),
      p.getZ(i),
      n.getX(i),
      n.getY(i),
      n.getZ(i),
    ]);
    function emit(a) {
      if (!used.has(a)) {
        used.set(a, verts.length / 3);
        verts.push(...a.slice(0, 3));
        normals.push(...a.slice(3));
      }
      index.push(used.get(a));
    }
    function fan(poly) {
      for (let i = 2; i < poly.length; i++) {
        emit(poly[0]);
        emit(poly[i - 1]);
        emit(poly[i]);
      }
    }
    const cuts = [(v) => -3 * v[2] - start, (v) => 3 * v[1] - belt(-3 * v[2])];
    for (let i = 0; i < ix.count; i += 3) {
      let poly = [0, 1, 2].map((k) => points[ix.getX(i + k)]);
      if (cuts.some((test) => poly.every((v) => test(v) < 0))) {
        fan(poly);
        continue;
      }
      for (const test of cuts) {
        const outside = [],
          inside = [];
        for (let j = 0; j < poly.length; j++) {
          const a = poly[j],
            b = poly[(j + 1) % poly.length],
            f = test(a),
            h = test(b);
          (f < 0 ? outside : inside).push(a);
          if (f < 0 != h < 0) {
            const t = f / (f - h),
              q = a.map((x, k) => mix(x, b[k], t));
            outside.push(q);
            inside.push(q);
          }
        }
        fan(outside);
        poly = inside;
      }
    }
    if (!index.length) {
      o.visible = false;
      return;
    }
    const out = new T.BufferGeometry();
    out.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
    out.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
    out.setIndex(index);
    o.geometry = out;
  });
  function sheet(m, n, k, fn, axis = 1, sign = 1) {
    n = Math.ceil(n * 0.34);
    k = Math.ceil(k * 0.34);
    const pos = [],
      ix = [];
    for (let j = 0; j <= k; j++)
      for (let i = 0; i <= n; i++) {
        const a = pos.length / 3;
        pos.push(...fn(i / n, j / k));
        if (i && j) ix.push(a - n - 2, a - n - 1, a - 1, a - 1, a - n - 1, a);
      }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    const norm = g.attributes.normal.array;
    let sum = 0;
    for (let i = axis; i < norm.length; i += 3) sum += norm[i];
    if (sum * sign < 0) {
      g.setIndex(ix.reverse());
      g.computeVertexNormals();
    }
    root.add(new T.Mesh(g, m));
  }
  function curve(values, u) {
    const x = clamp(u) * (values.length - 1),
      i = Math.min(values.length - 2, Math.floor(x)),
      t = x - i;
    const f = (k) => values[Math.max(0, Math.min(k, values.length - 1))];
    return (
      mix(f(i), f(i + 1), smooth(t)) +
      t * (1 - t) * ((1 - t) * (f(i + 1) - f(i - 1)) - t * (f(i + 2) - f(i))) * 0.5
    );
  }
  const widths = [
    0.7902, 0.7884, 0.7872, 0.785, 0.7818, 0.7804, 0.7789, 0.7776, 0.7764, 0.7745, 0.7734, 0.7724,
    0.7718, 0.7708, 0.7709, 0.7726, 0.7755, 0.7772, 0.7829, 0.7912, 0.7964, 0.8014, 0.8053, 0.8089,
    0.8119, 0.8149, 0.8172, 0.819, 0.8199, 0.8206, 0.8203, 0.8197, 0.8179, 0.8136, 0.8105, 0.8051,
    0.7988, 0.791, 0.78, 0.7681, 0.7524, 0.7212,
  ];
  const edge = (z) => curve(widths, (z - 0.2) / 2.05);
  const H = (z) =>
    1.409 + 0.055 * (1 - Math.exp(-3.46 * (z - start))) - 0.034 * Math.max(0, z - 1.06) ** 2;
  const foot = (z) => 0.992 + 0.019 * (z - 0.17) + 0.041 * smooth((z - 0.72) / 1.56);
  const crown = (z) => H(z) - 0.119 - 0.009 * smooth((z - 1.48) / 0.48);
  const paneWidth = (z) => 0.779 - 0.025 * (z - 0.24) - 0.026 * smooth((z - 1.37) / 0.85);
  const head = (z) => 0.62 - 0.019 * (z - 0.24) - 0.018 * smooth((z - 1.37) / 0.85);
  const roofEnd = 1.949;
  function sidePoint(z, t, d = 0) {
    return [
      mix(paneWidth(z), head(z), t) + 0.01 * Math.sin(t * Math.PI) + d,
      mix(foot(z), crown(z), t),
      -z,
    ];
  }
  function arch(z, u) {
    const x = head(z),
      top = H(z),
      base = crown(z),
      q = 1 - u;
    return [
      x - 0.159 * u + 0.018 * u * q,
      base + (top - 0.028 - base) * (1 - q * q * 0.86 - q * 0.14),
      -z,
    ];
  }
  const centre = (z, q) => [(head(z) - 0.159) * q, H(z) - 0.028 * q * q, -z];
  const mirror = (s, p) => [s * p[0], p[1], p[2]];
  const stop = (t) => 2.25 - 0.265 * t - 0.036 * t * t;
  const arc = (u, r = 0.045) =>
    u < r
      ? r - Math.sqrt(Math.max(0, r * r - (u - r) ** 2))
      : u > 1 - r
        ? r - Math.sqrt(Math.max(0, r * r - (1 - u - r) ** 2))
        : 0;
  const paneEnd = (t) => 2.124 - 0.283 * t - 0.067 * t ** 4 - (0.062 * arc(t, 0.18)) / 0.18;
  for (const s of [1, -1]) {
    const point = (z, t, d = 0) => mirror(s, sidePoint(z, t, d));
    const sweep = (m, n, k, startZ, endZ, v0, v1, depth) =>
      sheet(
        m,
        n,
        k,
        (a, b) => {
          const t = mix(v0, v1, b);
          return point(mix(startZ(t), endZ(t), a), t, depth);
        },
        0,
        s,
      );
    // A short curved return closes the new sills into the original waist.
    sheet(
      paint,
      110,
      9,
      (u, v) => {
        const z = mix(start - 0.007, 2.25, u);
        return [
          s * (mix(edge(z), paneWidth(z), v) + 0.0025 * Math.sin(v * Math.PI)),
          mix(belt(z) - 0.004, foot(z) + 0.002, 1 - (1 - v) ** 1.67),
          -z,
        ];
      },
      0,
      s,
    );
    sheet(paint, 84, 18, (u, v) => mirror(s, arch(mix(start - 0.008, roofEnd, u), v)), 0, s);
    sweep(paint, 15, 48, (t) => paneEnd(t) - 0.01, stop, 0, 1, 0);
    sweep(
      black,
      8,
      24,
      (t) => 0.174 + 0.008 * t,
      (t) => 0.318 + 0.015 * t,
      0,
      1,
      0.011,
    );
    sweep(
      black,
      9,
      24,
      (t) => 1.223 - 0.165 * t,
      (t) => 1.302 - 0.159 * t,
      0,
      1,
      0.008,
    );
    const band = (m, f, g, y0, y1, d, n = 62, k = 4) => sweep(m, n, k, f, g, y0, y1, d);
    const first = (t) => 0.311 + 0.012 * t,
      last = (t) => paneEnd(t) + 0.004;
    band(black, first, last, 0, 0.055, 0.002);
    band(black, first, last, 0.937, 1, 0.002);
    band(black, (t) => paneEnd(t) - 0.064, last, 0, 1, 0.003, 7, 42);
    band(clear, first, (t) => 1.235 - 0.164 * t, 0.048, 0.943, 0.003, 38, 20);
    band(
      glass,
      (t) => 1.295 - 0.16 * t,
      (t) => paneEnd(t) - 0.055,
      0.048,
      0.943,
      0.003,
      42,
      24,
    );
    band(
      seal,
      (t) => 1.247 - 0.165 * t,
      (t) => 1.262 - 0.165 * t,
      0,
      1,
      0.006,
      2,
      22,
    );
    band(
      chrome,
      () => 0.22,
      () => paneEnd(0),
      0.003,
      0.027,
      0.008,
    );
    band(
      chrome,
      () => 0.238,
      () => paneEnd(1),
      0.987,
      1.003,
      0.006,
    );
    band(
      chrome,
      (t) => paneEnd(t) - 0.008,
      (t) => paneEnd(t) + 0.004,
      0,
      1,
      0.006,
      2,
      46,
    );
    sheet(
      seal,
      94,
      2,
      (u, v) => {
        const [x, y, z] = arch(mix(start, roofEnd, u), 0.301 + 0.029 * v);
        return [s * (x + 0.0018), y + 0.0017, z];
      },
      0,
      s,
    );
    sheet(
      interior,
      48,
      1,
      (u, v) => {
        const z = mix(0.229, 2.25, u);
        return [s * mix(paneWidth(z), 0.54, v), foot(z) - 0.008 - v * 0.067, -z];
      },
      0,
      -s,
    );
    // Slim satin rails with tapered feet on the crown.
    for (const base of [true, false])
      sheet(base ? black : chrome, 74, 12, (u, v) => {
        const z = mix(0.101, 1.857, u),
          q = Math.PI * 2 * v,
          t = smooth(u * 11) * smooth((1 - u) * 10);
        const x = 0.423 - 0.032 * u,
          y = H(z) - 0.028 * (x / (head(z) - 0.159)) ** 2;
        return [
          s * (x + (0.008 + 0.011 * t) * Math.cos(q)),
          y - 0.007 + t * (base ? 0.012 : 0.027) + (0.006 + 0.006 * t) * Math.sin(q),
          -z,
        ];
      });
  }
  sheet(paint, 94, 32, (u, v) => centre(mix(start - 0.016, roofEnd, u), 2 * v - 1));
  sheet(
    interior,
    40,
    16,
    (u, v) => {
      const z = mix(0.227, 1.972, u);
      return [(0.5 - v) * 1.18, H(z) - 0.064 - 0.045 * (2 * v - 1) ** 4, -z];
    },
    1,
    -1,
  );
  sheet(interior, 10, 16, (u, v) => [(u - 0.5) * 1.43, 0.981 + 0.026 * v, -1.368 - v * 0.923]);
  for (const s of [1, -1]) {
    sheet(
      seal,
      2,
      9,
      (u, v) => {
        const z = 1.251 - 0.012 * v + 0.005 * u,
          x = mix(edge(z), paneWidth(z), v) + 0.0025 * Math.sin(v * Math.PI);
        return [
          s * (x + 0.001),
          mix(belt(z) - 0.004, foot(z) + 0.002, 1 - (1 - v) ** 1.67) + 0.001,
          -z,
        ];
      },
      0,
      s,
    );
  }
  function back(q, t, d = 0) {
    const [x, y, z] = sidePoint(stop(t), t);
    const camber = 0.131 - 0.083 * t;
    return [x * q, y + 0.007 * (1 - q * q), z - camber * (1 - q * q) - d];
  }
  function bootPanel(q, t, d = 0) {
    const [x, y, z] = back(q, 0);
    const x0 = q * 0.7212,
      a = Math.abs(q);
    const orig = curve(
      [
        2.4096, 2.4095, 2.4091, 2.4083, 2.407, 2.405, 2.4021, 2.3985, 2.3941, 2.3886, 2.3818,
        2.3738, 2.3648, 2.3549, 2.3434, 2.3299, 2.3156,
      ],
      a,
    );
    const edgeT = smooth((t - 0.57) / 0.43);
    const f = t * t * t;
    const depth =
      mix(orig, -z, 0.185 * t + 0.815 * f) -
      0.0023 * (1 - smooth(t * 5)) +
      0.0045 * Math.sin(t * Math.PI) -
      0.007 * smooth((a - 0.932) / 0.068) * Math.sin(Math.PI * t);
    return [mix(x0, x, edgeT), mix(0.941, y, t), -depth - d];
  }
  for (const s of [-1, 1]) {
    sheet(
      paint,
      14,
      30,
      (u, v) => {
        const z = 2.25,
          w = bootPanel(s, 0.555 + 0.445 * v);
        const end = [
          s * (mix(edge(z), paneWidth(z), v) + 0.0025 * Math.sin(v * Math.PI)),
          mix(belt(z) - 0.004, foot(z) + 0.002, 1 - (1 - v) ** 1.67),
          -z,
        ];
        return w.map((a, i) => mix(a, end[i], u));
      },
      0,
      s,
    );
    sheet(
      paint,
      10,
      20,
      (u, v) => {
        const q = bootPanel(s, 0.555 * v);
        return [q[0] + s * 0.014 * u, q[1], q[2] + 0.034 * u];
      },
      0,
      s,
    );
  }
  sheet(paint, 124, 32, (u, v) => bootPanel(2 * u - 1, v), 2, -1);
  for (const s of [-1, 1])
    sheet(
      black,
      2,
      32,
      (u, v) => bootPanel(s * (0.861 + 0.006 * u + 0.047 * smooth((v - 0.1) / 0.9)), v, 0.0013),
      2,
      -1,
    );
  const far = (t) => 0.934 + 0.027 * t - (0.052 * arc(t, 0.15)) / 0.15;
  for (const s of [-1, 1]) {
    sheet(paint, 10, 40, (u, v) => back(s * mix(far(v) - 0.006, 1, u), v), 2, -1);
    sheet(black, 3, 64, (u, v) => back(s * (far(v) + 0.023 + 0.008 * u), v, 0.002), 2, -1);
    sheet(black, 8, 40, (u, v) => back(s * mix(far(v) - 0.069, far(v), u), v, 0.003), 2, -1);
    sheet(
      paint,
      24,
      12,
      (u, v) => {
        const A = arch(roofEnd, u),
          B = back(1 - (u * 0.159) / head(roofEnd), 1);
        return mirror(
          s,
          A.map((x, i) => mix(x, B[i], v)),
        );
      },
      2,
      -1,
    );
  }
  const rearSheet = (m, v0, v1, d) =>
    sheet(
      m,
      64,
      12,
      (u, v) => {
        const t = mix(v0, v1, v);
        return back((2 * u - 1) * far(t), t, d);
      },
      2,
      -1,
    );
  rearSheet(black, 0, 0.125, 0.003);
  rearSheet(black, 0.918, 1, 0.003);
  sheet(
    glass,
    64,
    26,
    (u, v) => {
      const t = 0.117 + 0.81 * v;
      return back((2 * u - 1) * (far(t) - 0.061), t, 0.005);
    },
    2,
    -1,
  );
  sheet(
    paint,
    48,
    8,
    (u, v) => {
      const q = 2 * u - 1,
        A = centre(roofEnd, q),
        B = back((q * (head(roofEnd) - 0.159)) / head(roofEnd), 1);
      return A.map((x, i) => mix(x, B[i], v));
    },
    2,
    -1,
  );
  const heater = mat(0x482f24, 0.1, 0.6, { transparent: true, opacity: 0.58, depthWrite: false });
  for (let i = 0; i < 9; i++)
    sheet(
      heater,
      38,
      1,
      (u, v) => back((u - 0.5) * 1.74, 0.19 + 0.08 * i + 0.003 * v, 0.006),
      2,
      -1,
    );
  // Wiper, pivot and blade follow the curvature of the tailgate glass.
  sheet(black, 24, 4, (u, v) => back(0.045 + 0.7 * u, 0.154 + 0.032 * v + 0.035 * u, 0.023), 2, -1);
  sheet(
    trim,
    16,
    5,
    (u, v) =>
      back(
        -0.012 + 0.415 * u,
        0.075 + 0.038 * v + 0.101 * u,
        0.029 + 0.005 * Math.sin(v * Math.PI),
      ),
    2,
    -1,
  );
  sheet(
    black,
    28,
    4,
    (u, v) =>
      back(
        0.044 * v * Math.cos(2 * Math.PI * u),
        0.094 + 0.084 * v * Math.sin(2 * Math.PI * u),
        0.034 + 0.005 * (1 - v),
      ),
    2,
    -1,
  );
  function spoiler(q, v) {
    const z = roofEnd - 0.06 + 0.233 * v - 0.046 * q * q * v;
    return [
      q * (head(roofEnd) - 0.032 + 0.018 * v),
      H(roofEnd) - 0.035 * q * q + 0.006 - 0.018 * v + 0.011 * Math.sin(v * Math.PI),
      -z,
    ];
  }
  sheet(paint, 64, 16, (u, v) => spoiler(2 * u - 1, v));
  sheet(
    black,
    60,
    4,
    (u, v) => {
      const [x, y, z] = spoiler(2 * u - 1, 1);
      return [x, y - 0.028 * v, z + 0.012 * v];
    },
    2,
    -1,
  );
  sheet(
    black,
    58,
    8,
    (u, v) => {
      const [x, y, z] = spoiler(2 * u - 1, 1);
      return [x, y - 0.028 - 0.047 * v, z + 0.012 + 0.126 * v];
    },
    1,
    -1,
  );
  sheet(
    red,
    40,
    3,
    (u, v) => {
      const [x, y, z] = spoiler((u - 0.5) * 1.115, 1);
      return [x, y - 0.008 - 0.016 * v, z - 0.003];
    },
    2,
    -1,
  );
  for (const s of [-1, 1])
    sheet(
      black,
      18,
      9,
      (u, v) => {
        const p = spoiler(s, u),
          q = back(s * 0.97, 0.79 + 0.21 * (1 - u));
        return p.map((x, i) => mix(x, q[i], v));
      },
      0,
      s,
    );
  for (const s of [-1, 1])
    sheet(
      paint,
      20,
      7,
      (u, v) => {
        const [x, y, z] = spoiler(s, u);
        return [x + s * 0.004 * Math.sin(v * Math.PI), y - v * (0.053 - 0.025 * u), z + 0.012 * v];
      },
      0,
      s,
    );
}
