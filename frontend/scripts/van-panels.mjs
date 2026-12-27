import * as T from "three";
// The panel profiles use thousandths of a Mint model unit. Convert back
// once at the trim group, before sizing the whole van in metres.
export function panels(fit, shell, cabParts) {
  function trimShell(g) {
    const pos = g.attributes.position,
      norm = g.attributes.normal;
    const verts = [],
      norms = [],
      idx = [],
      used = new Map();
    const original = Array.from({ length: pos.count }, (_, i) => [
      pos.getX(i) * 1000,
      pos.getY(i) * 1000,
      pos.getZ(i) * 1000,
      norm.getX(i),
      norm.getY(i),
      norm.getZ(i),
    ]);
    function emit(v) {
      if (!used.has(v)) {
        used.set(v, verts.length / 3);
        verts.push(v[0] / 1000, v[1] / 1000, v[2] / 1000);
        norms.push(...v.slice(3, 6));
      }
      idx.push(used.get(v));
    }
    function clip(poly, edges, keepInside = false) {
      if (edges.some((f) => poly.every((p) => f(p) < 0))) return [poly];
      let outside = [];
      for (const f of edges) {
        const inside = [],
          out = [];
        for (let j = 0; j < poly.length; j++) {
          const a = poly[j],
            b = poly[(j + 1) % poly.length],
            u = f(a),
            v = f(b);
          (u >= 0 ? inside : out).push(a);
          if (u < 0 !== v < 0) {
            const r = u / (u - v),
              p = a.map((x, k) => x + (b[k] - x) * r);
            inside.push(p);
            out.push(p);
          }
        }
        if (out.length > 2) outside.push(out);
        poly = inside;
        if (poly.length < 3) break;
      }
      if (keepInside && poly.length >= 3) outside.push(poly);
      return outside;
    }
    const cuts = [
      [
        (p) => p[2] - 400,
        (p) => p[1] - 36,
        (p) => 245 - p[1],
        (p) => 291 - 0.102 * (p[1] - 31) - p[0],
        (p) => 291 - 0.102 * (p[1] - 31) + p[0],
      ],
      ...[-1, 1].map((sign) => [
        (p) => sign * p[0] - 272,
        (p) => 333 - sign * p[0],
        (p) => p[2] + 0.22 * p[1] - 326,
        (p) => 618 - p[2] - 0.917 * p[1],
        (p) => p[1] + 0.163 * p[2] - 127,
        (p) => 230 - p[1],
        (p) => 276 - p[1] - 0.137 * p[2],
      ]),
    ];
    for (let i = 0; i < g.index.count; i += 3) {
      const face = [0, 1, 2].map((k) => original[g.index.getX(i + k)]);
      let polys = [face];
      if (face.some((p) => p[1] > 0 && p[2] > 180))
        for (const cut of cuts) polys = polys.flatMap((p) => clip(p, cut));
      // Split triangles on the trim line so the paint stops at a straight edge.
      if (face.some((p) => p[1] < -235) && face.some((p) => p[1] > -235))
        polys = polys.flatMap((p) => clip(p, [(v) => v[1] + 235], true));
      for (const p of polys)
        for (let j = 2; j < p.length; j++) {
          emit(p[0]);
          emit(p[j - 1]);
          emit(p[j]);
        }
    }
    const geom = new T.BufferGeometry();
    geom.setIndex(idx);
    for (const [key, data, n] of [
      ["position", verts, 3],
      ["normal", norms, 3],
    ])
      geom.setAttribute(key, new T.Float32BufferAttribute(data, n));
    return geom;
  }
  shell.geometry = trimShell(shell.geometry);
  const trim = new T.Group();
  fit.add(trim);
  trim.scale.setScalar(0.001);
  const mix = (a, b, t) => a + (b - a) * t;
  function surface(mat, n, m, fn, axis = 2, sign = 1) {
    n = Math.ceil(n * 0.18);
    m = Math.ceil(m * 0.18);
    const pos = [],
      indices = [];
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        const k = pos.length / 3;
        pos.push(...fn(i / n, j / m));
        if (i && j) {
          const a = k - n - 2,
            b = a + 1,
            c = k - 1;
          indices.push(a, b, c, c, b, k);
        }
      }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    let dir = 0;
    for (let i = axis; i < g.attributes.normal.array.length; i += 3)
      dir += g.attributes.normal.array[i];
    if (dir * sign < 0) {
      indices.reverse();
      g.setIndex(indices);
      g.computeVertexNormals();
    }
    const obj = new T.Mesh(g, mat);
    trim.add(obj);
    return obj;
  }
  function finish(color, metalness = 0.1, roughness = 0.46, options = {}) {
    return new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      side: T.DoubleSide,
      ...options,
    });
  }
  const seal = finish(0x10181e, 0.08, 0.6),
    black = finish(0x0c1015, 0.06, 0.31),
    steel = finish(0x59666e, 0.72, 0.32),
    chrome = finish(0xc2cdd6, 0.84, 0.19);
  const glass = finish(0x3b576b, 0.34, 0.11, {
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
    side: T.FrontSide,
    envMapIntensity: 1.2,
  });
  const sideGlass = finish(0x354e62, 0.28, 0.135, {
    transparent: true,
    opacity: 0.61,
    depthWrite: false,
    side: T.FrontSide,
    envMapIntensity: 1.2,
  });
  const paneSide = (u, v, s, depth = 0) => {
    const z = mix(mix(296, 262, v), mix(636, 414, v), u);
    const y = mix(118 - 0.168 * z, 241 - 10 * u ** 4, v);
    return [s * (322.5 - 0.106 * y - 0.019 * (z - 335) + depth), y, z];
  };
  function shield(x, y, delta = 0) {
    return [
      x,
      y,
      715.2 -
        0.955 * y +
        0.000355 * (y - 115) ** 2 -
        (0.000551 - 0.00000052 * y) * x * x -
        0.00000000105 * x ** 4 +
        delta,
    ];
  }
  function wind(u, v, delta = 0) {
    const q = 2 * u - 1,
      y = 27 + v * (223 - 6 * q ** 4);
    return shield(q * (300 - 26 * v), y, delta + 2 * v ** 3 + 2.7 * v ** 2 * q * q);
  }
  function rounded(u, v, ru, rv) {
    const a = (Math.abs(u - 0.5) - (0.5 - ru)) / ru,
      b = (Math.abs(v - 0.5) - (0.5 - rv)) / rv;
    if (a > 0 && b > 0) {
      u -= Math.sign(u - 0.5) * a * ru * (1 - Math.sqrt(1 - b * b * 0.5));
      v -= Math.sign(v - 0.5) * b * rv * (1 - Math.sqrt(1 - a * a * 0.5));
    }
    return [u, v];
  }
  function frame(f, mat, dx, dy, depth, axis = 2, s = 1, ru = 0.05, rv = 0.1) {
    const pt = (u, v, d = depth) => f(...rounded(u, v, ru, rv), d);
    surface(mat, 60, 18, (u, v) => pt(u, dy * v), axis, s);
    surface(mat, 60, 18, (u, v) => pt(u, 1 - dy * v), axis, s);
    for (let t of [0, 1])
      surface(mat, 5, 40, (u, v) => pt(t ? 1 - dx * u : dx * u, dy + v * (1 - 2 * dy)), axis, s);
  }
  frame(wind, seal, 0.024, 0.066, 2.8);
  frame(wind, black, 0.014, 0.04, 3.5);
  surface(glass, 72, 30, (u, v) => wind(0.017 + 0.966 * u, 0.047 + 0.906 * v, 3.3));
  for (const sign of [-1, 1]) {
    const pane = (u, v, d) => paneSide(u, v, sign, d);
    frame(pane, seal, 0.069, 0.081, 4, 0, sign, 0.13, 0.155);
    frame(pane, black, 0.043, 0.055, 5, 0, sign, 0.13, 0.155);
    surface(
      sideGlass,
      40,
      25,
      (u, v) => pane(...rounded(0.048 + 0.904 * u, 0.062 + 0.876 * v, 0.13, 0.155), 4.6),
      0,
      sign,
    );
    surface(black, 6, 22, (u, v) => pane(0.797 + 0.028 * u, 0.05 + 0.9 * v, 5.8), 0, sign);
    surface(black, 9, 12, (u, v) => pane(0.797 + 0.18 * u, 0.056 + 0.35 * (1 - u) * v, 7), 0, sign);
  }
  for (let side of [-1, 1]) {
    surface(black, 32, 2, (u, v) =>
      shield(-137 + side * 140 + u * 268, 45 + side * 1.8 + 6 * u - 1.9 * u * u + 3.4 * v, 10),
    );
    surface(seal, 22, 2, (u, v) =>
      shield(side * 140 - 116 + 115 * u, 33 + (15 + side * 2) * u + 4 * v, 10.5),
    );
  }

  for (const p of cabParts) {
    const coords = p.pos.map((x, i) =>
      i % 3 === 0 ? -x * 302 : i % 3 === 1 ? Math.min(251, x * 321 - 351) : x * 265 + 93,
    );
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(coords, 3));
    g.setIndex(p.ix.reverse());
    g.computeVertexNormals();
    const material =
      p.name === "seat"
        ? finish(0x555d62, 0.03, 0.81)
        : p.name === "wheel"
          ? finish(0x171d23, 0.04, 0.54)
          : finish(0x202932, 0.04, 0.71);
    const mesh = new T.Mesh(g, material);
    if (p.name === "wheel") mesh.name = "Steering_Wheel";
    trim.add(mesh);
  }
  const inner = finish(0x172027, 0.02, 0.81);
  surface(inner, 1, 1, (u, v) => [570 * u - 285, 355 * v - 90, 215]);
  for (const q of [-1, 1])
    surface(inner, 4, 5, (u, v) => [q * (280 - 20 * v), 309 * v - 60, 216 + 58 * u], 0, -q);
  surface(inner, 2, 1, (u, v) => [504 * u - 252, 254, 220 + 196 * v], 1, -1);
  surface(
    inner,
    12,
    3,
    (u, v) => [560 * u - 280, 22 + 8 * v, 525 + 125 * v - 40 * (u * 2 - 1) ** 2],
    1,
    1,
  );
  for (const sign of [-1, 1])
    surface(
      inner,
      3,
      14,
      (u, v) => [sign * (286 - 18 * v - 9 * u), 25 + 221 * v, 626 - 202 * v - 26 * u],
      0,
      -sign,
    );
  const led = finish(0xd9edff, 0.15, 0.2, { emissive: 0xc3e4ff, emissiveIntensity: 1.17 });
  const lampLens = finish(0x8ba8bc, 0.27, 0.1, {
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
    side: T.FrontSide,
    envMapIntensity: 1.6,
  });
  const iris = finish(0x111c27, 0.56, 0.16),
    amber = finish(0xe59936, 0.36, 0.25, { emissive: 0x7b330a });
  const shine = finish(0x9ab3c6, 0.5, 0.15, { emissive: 0x25313a });
  const baseZ = [918, 915, 911, 908, 904, 900, 895, 889, 882, 875, 868, 858, 848, 836, 821, 800];
  function nose(x, y) {
    const a = (x - 170) / 10,
      i = Math.max(0, Math.min(14, Math.floor(a))),
      t = a - i;
    const f = (i) => baseZ[Math.max(0, Math.min(i, 15))];
    const p = f(i),
      q = f(i + 1),
      a0 = (q - f(i - 1)) / 2,
      a1 = (f(i + 2) - p) / 2;
    return (
      mix(p, q, t * t * (3 - 2 * t)) +
      t * (1 - t) * ((1 - t) * a0 - t * a1) -
      0.113 * (y + 135) -
      0.0014 * Math.max(y + 104, 0) ** 2 -
      0.075 * Math.max(x - 300, 0) * Math.max(x - 300, 0)
    );
  }
  for (const s of [1, -1]) {
    const lamp = (u, v, d = 0) => {
      const x = mix(166 + 36 * v, 283 + 32 * v + 15 * v * (1 - v), u);
      const y = mix(-175 + 3 * u + 11 * u ** 4, -91 + 31 * u - 10 * u ** 8, v);
      return [s * x, y, nose(x, y) + d];
    };
    const cover = (material, dx, dy, d) =>
      surface(
        material,
        42,
        28,
        (u, v) => lamp(...rounded(dx + (1 - 2 * dx) * u, dy + (1 - 2 * dy) * v, 0.122, 0.145), d),
        2,
        1,
      );
    cover(seal, 0, 0, 6);
    cover(steel, 0.022, 0.026, 7);
    cover(black, 0.038, 0.054, 8);
    const line = (material, lo, hi, bot, top, d) =>
      surface(material, 40, 3, (u, v) => lamp(mix(lo, hi, u), mix(bot, top, v), d));
    line(chrome, 0.078, 0.9, 0.742, 0.895, 9);
    line(led, 0.079, 0.9, 0.79, 0.865, 10.4);
    surface(led, 5, 24, (u, v) => lamp(0.073 + 0.054 * u, 0.405 + v * 0.445, 10.6));
    line(steel, 0.124, 0.82, 0.11, 0.14, 9.5);
    line(amber, 0.846, 0.913, 0.254, 0.648, 10);
    for (let i = 0; i < 3; i++)
      line(black, 0.842, 0.915, 0.34 + i * 0.114, 0.354 + i * 0.114, 10.3);
    function circle(x, y, r, mat, depth, bow) {
      surface(mat, 36, 7, (u, v) => {
        const theta = u * 2 * Math.PI,
          xx = x + Math.cos(theta) * v * r,
          yy = y + Math.sin(theta) * v * r;
        return [s * xx, yy, nose(xx, yy) + depth + bow * (1 - v * v)];
      });
    }
    for (const [x, y, r] of [
      [222, -137, 17.6],
      [264, -126, 20.2],
    ]) {
      circle(x, y, r + 2, steel, 9.3, 1);
      circle(x, y, r, chrome, 10.5, 1);
      for (let j = 0; j < 24; j++)
        surface(
          j % 2 === 1 ? steel : chrome,
          2,
          2,
          (u, v) => {
            const theta = ((j + u) * Math.PI) / 12,
              rr = r * (1 - v * 0.3),
              xx = x + rr * Math.cos(theta),
              yy = y + rr * Math.sin(theta);
            return [s * xx, yy, nose(xx, yy) + 12.2 - 1.8 * v + 1.3 * Math.sin(u * Math.PI)];
          },
          2,
          1,
        );
      circle(x, y, r - 4.2, black, 12.3, 1);
      circle(x, y, r - 5.6, chrome, 12.8, -0.6);
      circle(x, y, r - 6.9, iris, 13.1, 3.4);
      surface(shine, 18, 3, (u, v) => {
        const theta = 0.16 * Math.PI + 0.66 * Math.PI * u,
          rr = (r - 7.2) * (0.61 + 0.22 * v);
        const xx = x + rr * Math.cos(theta),
          yy = y + rr * Math.sin(theta);
        return [s * xx, yy, nose(xx, yy) + 16.5];
      });
      circle(x - 3, y + 3, 1.65, led, 17, 0.4);
      circle(x + 3, y - 5, 1.35, steel, 16.8, 0.3);
    }
    surface(
      lampLens,
      40,
      20,
      (u, v) =>
        lamp(
          ...rounded(0.03 + 0.94 * u, 0.04 + 0.92 * v, 0.122, 0.145),
          14 + 8 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v),
        ),
      2,
      1,
    );
  }

  // Side panels, sliding door and grille.
  const makeover = new T.Group();

  trim.add(makeover);
  function panel(...args) {
    const piece = surface(...args);
    makeover.add(piece);
    return piece;
  }
  function ramp(a, b, x) {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }
  const paint = finish(0xefeff0, 0.055, 0.55),
    gap = finish(0x46494c, 0.06, 0.7),
    graphite = finish(0x222b32, 0.36, 0.32);
  function inset(z, y, x0, x1, y0, y1, r) {
    const a = Math.abs(z - (x0 + x1) / 2) - (x1 - x0) / 2 + r,
      b = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r;
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r;
  }
  function flank(z, y) {
    const h = Math.max(0, y);
    const press = Math.min(
      inset(z, y, -825, -337, 39, 245, 36),
      inset(z, y, -264, 197, 39, 245, 29),
    );
    return (
      335.9 -
      0.041 * y -
      0.00018 * y * y -
      0.00000034 * h * h * h -
      0.000014 * (z + 196) ** 2 -
      6 * ramp(4, -10, press) -
      1.6 * ramp(20, 34, y) -
      1.6 * ramp(287, 297, y) -
      8 * ramp(351, 407, y)
    );
  }
  function snout(x, y) {
    return 934 - 0.000756 * x * x - 0.000000003 * x ** 4 - 0.075 * (y + 129);
  }
  {
    const geom = shell.geometry,
      pos = geom.attributes.position,
      ns = geom.attributes.normal;
    const nodes = new Map(),
      ids = [];
    for (let i = 0; i < pos.count; i++) {
      const x = 1000 * pos.getX(i),
        y = 1000 * pos.getY(i),
        z = 1000 * pos.getZ(i),
        a = Math.abs(x);
      const key = [x, y, z].map((n) => n.toFixed(3)).join(",");
      if (!nodes.has(key))
        nodes.set(key, { n: new T.Vector3(ns.getX(i), ns.getY(i), ns.getZ(i)), near: new Set() });
      ids.push(nodes.get(key));
      // Blend the raised patch above the windscreen into the surrounding roof.
      if (a < 110 && y > 260 && y < 380 && z > 310) {
        const t = ramp(110, 60, a) * ramp(260, 298, y) * ramp(380, 350, y);
        const slope = 1.15 + 0.004 * (y - 310);
        const target = 421 - 1.15 * (y - 310) - 0.002 * (y - 310) ** 2 - 0.00055 * x * x;
        pos.setZ(i, mix(z, target, t) / 1000);
        ids[i].n.lerp(new T.Vector3(0.0011 * x, slope, 1).normalize(), t).normalize();
      }
      if (a > 230 && z > -865 && z < 255 && y > -181 && y < 383) {
        const t = ramp(0, 22, Math.min(z + 865, 255 - z, y + 181, 383 - y));
        pos.setX(i, (Math.sign(x) * mix(a, Math.min(a, flank(z, y) - 6), t)) / 1000);
      }
      if (a > 289 && z > -439 && z < 255 && y > -350 && y < -241)
        pos.setX(
          i,
          (Math.sign(x) *
            mix(a, Math.min(305, a), ramp(0, 21, Math.min(z + 439, 255 - z, y + 350, -241 - y)))) /
            1000,
        );
      if (z > 875 && y > -192 && y < -79 && a < 155 + 0.31 * (y + 190))
        pos.setZ(i, Math.min(z, snout(x, y) - 6) / 1000);
    }
    for (let i = 0; i < geom.index.count; i += 3) {
      const tri = [0, 1, 2].map((j) => ids[geom.index.getX(i + j)]);
      for (const p of tri) for (const q of tri) if (q !== p) p.near.add(q);
    }
    for (let pass = 0; pass < 4; pass++) {
      for (const p of nodes.values()) {
        const tmp = new T.Vector3();
        for (const q of p.near) if (q.n.dot(p.n) > 0.73) tmp.add(q.n);
        p.m = p.n.clone().lerp(tmp.normalize(), 0.54).normalize();
      }
      for (const p of nodes.values()) p.n = p.m;
    }
    for (let i = 0; i < ids.length; i++) {
      const n = ids[i].n;
      ns.setXYZ(i, n.x, n.y, n.z);
    }
  }
  {
    const g = shell.geometry,
      pos = g.attributes.position,
      roof = [],
      rest = [];
    for (let i = 0; i < g.index.count; i += 3) {
      const tri = [g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)];
      const high = tri.every(
        (j) => pos.getY(j) > 0.312 && pos.getZ(j) < 0.38 && pos.getZ(j) > -0.818,
      );
      (high ? roof : rest).push(...tri);
    }
    const top = shell.clone();
    top.geometry = g.clone();
    top.material = paint;
    top.geometry.setIndex(roof);
    g.setIndex(rest);
    makeover.add(top);
    top.scale.multiplyScalar(1000);
  }
  for (const s of [1, -1]) {
    const at = (z, y, d = 0) => [s * (flank(z, y) + d), y, z];
    const skin = panel(
      paint,
      252,
      130,
      (u, v) => {
        const z = mix(-883, 266, u),
          y = mix(-194 + 23 * ramp(105, 0, Math.abs(z + 584)), 392, v);
        return at(
          z,
          y,
          -15 *
            ramp(
              23,
              0,
              Math.min(z + 883, 266 - z, y + 194 - 23 * ramp(105, 0, Math.abs(z + 584)), 392 - y),
            ),
        );
      },
      0,
      s,
    );
    const sn = skin.geometry.attributes.normal,
      sp = skin.geometry.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const z = sp.getZ(i),
        y = sp.getY(i);
      if (Math.min(z + 883, 266 - z, y + 194 - 23 * ramp(105, 0, Math.abs(z + 584)), 392 - y) > 31)
        continue;
      const normal = new T.Vector3(
        s,
        (flank(z, y - 0.2) - flank(z, y + 0.2)) * 2.5,
        (flank(z - 0.2, y) - flank(z + 0.2, y)) * 2.5,
      ).normalize();
      sn.setXYZ(i, normal.x, normal.y, normal.z);
    }
    const skirt = panel(
      paint,
      66,
      24,
      (u, v) => {
        const z = mix(-441, 275, u),
          y = mix(-356, -238, v);
        return [
          s *
            (337 +
              0.249 * (y + 265) -
              0.001 * (y + 265) ** 2 -
              21 * ramp(25, 0, Math.min(z + 441, 275 - z, y + 356, -238 - y))),
          y,
          z,
        ];
      },
      0,
      s,
    );
    const nn = skirt.geometry.attributes.normal;
    for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0.957 * s, -0.29, 0);
    const mid = finish(0x303236, 0.04, 0.62);
    const belt = (u, v, d = 0) => {
      const z = mix(-874, 274, u),
        y = mix(-248, -174, v);
      return [
        s *
          (347 +
            2 * Math.sin(v * Math.PI) -
            1.7 * u -
            11 * ramp(-730, -874, z) -
            13 * ramp(0.92, 1, v) -
            13 * ramp(0.08, 0, v) -
            9 * ramp(0.012, 0, Math.min(u, 1 - u)) +
            d),
        y,
        z,
      ];
    };
    for (const [a, b] of [
      [-874, -584],
      [-584, 274],
    ]) {
      panel(
        mid,
        96,
        26,
        (u, v) => {
          let edge = Math.sqrt(Math.max(0, 149 ** 2 - (78 + 74 * v) ** 2));
          let z = a === -874 ? mix(a, b - edge, u) : mix(a + edge, b, u);
          return belt((z + 874) / 1148, v);
        },
        0,
        s,
      );
    }
    function arch(u, v) {
      const t = mix(-0.089, Math.PI + 0.089, u),
        rad = 134 + 32 * v + 8 * Math.sin(t) * (1 - v);
      const y = -326 + rad * Math.sin(t),
        z = -584 + rad * Math.cos(t);
      const w =
        349 +
        3 * Math.sin(v * Math.PI) -
        26 * ramp(0.78, 1, v) -
        21 * ramp(-223, -349, y) -
        9 * ramp(0.15, 0, v);
      return [s * w, y, z];
    }
    panel(mid, 114, 22, arch, 0, s);
    panel(
      seal,
      114,
      2,
      (u, v) => {
        const [x, y, z] = arch(u, 0);
        return [mix(x, 262 * s, v), y, z];
      },
      0,
      s,
    );
    for (const z of [-317, 241])
      if (s === 1) panel(black, 1, 26, (u, v) => belt((z + 874 + u * 3) / 1148, v, 1), 0, s);
    function strip(mat, z0, z1, y0, y1, d, r = 0) {
      panel(
        mat,
        44,
        10,
        (u, v) => {
          if (r)
            [u, v] = rounded(u, v, Math.min(0.49, r / (z1 - z0)), Math.min(0.49, r / (y1 - y0)));
          return at(mix(z0, z1, u), mix(y0, y1, v), d);
        },
        0,
        s,
      );
    }
    if (s === 1) {
      const line = (f, n) => panel(gap, n, 1, f, 0, s);
      for (const k of [-1, 1]) {
        line((u, v) => at(-38 + k * (278 + 3 * v), mix(-179, 277, u), 0.65), 84);
        line(
          (u, v) =>
            at(
              -38 + k * (256 + (22 + 3 * v) * Math.cos((u * Math.PI) / 2)),
              277 + (22 + 3 * v) * Math.sin((u * Math.PI) / 2),
              0.65,
            ),
          20,
        );
        panel(
          gap,
          1,
          25,
          (u, v) => {
            const y = mix(-331, -245, v);
            return [
              s * (338.3 + 0.249 * (y + 265) - 0.001 * (y + 265) ** 2),
              y,
              -38 + k * (278 + 3 * u),
            ];
          },
          0,
          s,
        );
      }
      panel(gap, 34, 1, (u, v) => [s * 316.4, -331 + 2 * v, mix(-319, 243, u)], 0, s);
      line((u, v) => at(mix(-294, 218, u), 299 + 3 * v, 0.65), 80);
      strip(seal, -841, -322, -2, 12, 1, 5);
      strip(steel, -838, -323, 6, 9, 2, 1);
      strip(gap, 111, 195, -55, -26, 1, 14);
      strip(black, 119, 188, -50, -29, 2, 10);
      panel(
        graphite,
        32,
        12,
        (u, v) => {
          const [a, b] = rounded(u, v, 0.09, 0.48);
          return at(
            112 + 84 * a,
            -43 + 12 * b,
            3 + 8 * Math.sin(a * Math.PI) ** 0.5 + 3.3 * Math.sin(b * Math.PI),
          );
        },
        0,
        s,
      );
    }
  }
  function grille(u, v, d = 0) {
    const x = (2 * u - 1) * (155 + 34 * v + 9 * v * (1 - v)),
      y = -193 + 111 * v + 7 * (2 * u - 1) ** 2;
    return [x, y, snout(x, y) + d];
  }
  function surround(mat, dx, dy, d) {
    panel(mat, 92, 35, (u, v) =>
      grille(...rounded(dx + (1 - 2 * dx) * u, dy + (1 - 2 * dy) * v, 0.115, 0.215), d),
    );
  }
  surround(seal, 0, 0, 3);
  surround(chrome, 0.009, 0.024, 3.6);
  surround(graphite, 0.015, 0.049, 4.1);
  surround(black, 0.026, 0.09, 4.5);
  for (let i = 1; i <= 39; i++) {
    panel(seal, 3, 12, (u, v) =>
      grille(0.039 + i * 0.023 + 0.006 * u, 0.115 + 0.772 * v, 4.6 + Math.sin(u * Math.PI)),
    );
  }
  for (let j = 0; j < 4; j++) {
    const t = 0.158 + j * 0.2;
    panel(graphite, 72, 10, (u, v) =>
      grille(0.024 + 0.952 * u, t + 0.125 * v, 5 + 6 * Math.sin(v * Math.PI * 0.94) + 1.7 * v),
    );
    panel(j === 3 ? chrome : steel, 72, 3, (u, v) =>
      grille(
        0.023 + 0.954 * u,
        t + 0.083 + 0.027 * v,
        11.1 + 1.2 * Math.sin(v * Math.PI) - 1.4 * v,
      ),
    );
  }
  // Rear doors and front bumper.
  const endParts = new T.Group();

  trim.add(endParts);
  function endSurface(...args) {
    const piece = surface(...args);
    endParts.add(piece);
    return piece;
  }
  const moulding = finish(0x34373b, 0.045, 0.52),
    recess = finish(0x161a1f, 0.04, 0.62),
    handle = finish(0x282d32, 0.08, 0.4);
  function rearZ(x, y) {
    const h = Math.max(y + 12, 0);
    return (
      938.6 -
      0.033 * (y + 100) -
      0.00012 * x * x -
      0.00000054 * h ** 3 -
      0.000096 * Math.min(0, y + 76) ** 2
    );
  }
  function halfWidth(y) {
    return 269 - 0.02 * (y + 186) - 0.000205 * Math.max(0, y) ** 2;
  }
  function bumperTop(x) {
    const a = Math.abs(x);
    return -204 + 6 * Math.min(1, a / 150) ** 2 + 22 * ramp(130, 185, a) - 16 * ramp(264, 320, a);
  }
  function bumperDepth(x, y) {
    const a = Math.abs(x);
    return (
      953.1 -
      0.00051 * a * a -
      0.0000000032 * a ** 4 -
      0.00555 * Math.max(0, a - 234) ** 2 -
      0.0049 * Math.max(0, a - 267) ** 2 -
      14 * ramp(-301, -335, y) -
      47 * ramp(-318, -345, y) -
      7 * ramp(bumperTop(x) - 19, bumperTop(x), y) -
      16 * ramp(bumperTop(x), bumperTop(x) + 4, y) -
      3.6 * ramp(-282, -294, y) * ramp(105, 143, a)
    );
  }
  {
    const p = shell.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * 1000,
        y = p.getY(i) * 1000,
        z = p.getZ(i) * 1000,
        a = Math.abs(x);
      if (z < -817 && a < halfWidth(y) + 2 && y > -244 && y < 362) {
        const t = ramp(0, 18, Math.min(halfWidth(y) + 2 - a, y + 244, 362 - y));
        p.setZ(i, mix(z, Math.max(z, -rearZ(x, y) + 17), t) / 1000);
      }
      if (z > 867 && a < 161 && y > -214 && y < -161) {
        p.setZ(i, Math.min(z, 921 - 0.0008 * x * x) / 1000);
      } else if (z > 791 && y < bumperTop(x) + 9 && y > -339 && a < 327) {
        const t = ramp(0, 14, Math.min(bumperTop(x) + 9 - y, y + 339, 327 - a));
        p.setZ(i, mix(z, Math.min(z, bumperDepth(x, y) - 22), t) / 1000);
      }
    }
  }
  function tail(x, y, d = 0) {
    return [x, y, -rearZ(x, y) - d];
  }
  const backPaint = finish(0xe9e9eb, 0.06, 0.48);
  function doorPoint(s, u, v, d = 0) {
    const [a, b] = rounded(u, v, 0.105, 0.05);
    const y = mix(-242, 360, b),
      x = s * mix(1.6, halfWidth(y), a);
    return tail(x, y, d);
  }
  for (const s of [-1, 1]) {
    endSurface(
      gap,
      78,
      145,
      (u, v) =>
        doorPoint(
          s,
          u,
          v,
          1.7 - 9 * ramp(1, 12, Math.min(u * 245, (1 - u) * 245, v * 599, (1 - v) * 599)),
        ),
      2,
      -1,
    );
    endSurface(
      backPaint,
      94,
      176,
      (u, v) => {
        const [x, y] = doorPoint(s, 0.002 + 0.987 * u, 0.005 + 0.99 * v);
        const a = Math.abs(x);
        const relief = inset(a + 0.00016 * Math.max(0, y - 38) ** 2, y, 22, 237, 34, 251, 25);
        const edge = Math.min(u * 245, (1 - u) * 245, v * 599, (1 - v) * 599);
        const depth =
          5.5 -
          5.35 * ramp(4, -10, relief) -
          3.8 * ramp(6, 0, edge) -
          1.6 * ramp(-165, -177, y) -
          0.85 * ramp(22, 34, y);
        return tail(x, y, depth);
      },
      2,
      -1,
    );
    for (const cy of [-132, 198]) {
      endSurface(
        handle,
        14,
        14,
        (u, v) => {
          const [a, b] = rounded(u, v, 0.22, 0.24),
            y = cy + 20 * (b - 0.5);
          return tail(s * (halfWidth(y) - 12 + 20 * a), y, 6 + 4 * Math.sin(a * Math.PI));
        },
        2,
        -1,
      );
    }
  }
  endSurface(recess, 2, 120, (u, v) => tail(mix(-2.5, 2.5, u), mix(-228, 345, v), 3.3), 2, -1);
  function rearPull(mat, w, h, d, bow) {
    endSurface(
      mat,
      44,
      16,
      (u, v) => {
        const [a, b] = rounded(u, v, 0.17, 0.45);
        return tail(
          55 + w * (a - 0.5),
          -34 + (b - 0.5) * h,
          d + bow * Math.sin(a * Math.PI) ** 0.56 * Math.sin(0.45 + 2.18 * b),
        );
      },
      2,
      -1,
    );
  }
  rearPull(handle, 81, 28, 6.6, 0);
  rearPull(black, 73, 22, 7.6, 0);
  rearPull(moulding, 80, 12, 9, 8);
  function chin(x, y, d = 0) {
    return [x, y, bumperDepth(x, y) + d];
  }
  endSurface(paint, 120, 16, (u, v) => {
    const x = (2 * u - 1) * 179,
      a = Math.abs(x);
    const y = bumperTop(x) - 5 + v * 29;
    const z = mix(946 - 0.00071 * x * x, 921 - 0.000795 * x * x, v) - 12 * ramp(162, 179, a);
    return [x, y, z];
  });
  function pocket(x, y) {
    const a = Math.abs(x);
    const vent = inset(x * (1 - 0.0024 * (y + 239)), y, -160, 160, -264, -216, 15);
    const outer = inset(a - 0.115 * (y + 242), y, 199, 289, -269, -215, 15);
    const plate = inset(x, y, -104, 104, -316, -275, 6);
    return [vent, outer, plate];
  }
  endSurface(moulding, 224, 92, (u, v) => {
    const x = (2 * u - 1) * (328 - 12 * (1 - v) ** 4);
    const y = mix(-343, bumperTop(x) + 4, v);
    const [vent, side, plate] = pocket(x, y);
    const d =
      -12 * ramp(5, -7, vent) -
      9 * ramp(4, -7, side) -
      3 * ramp(3, -4, plate) -
      26 * ramp(314, 328, Math.abs(x));
    return chin(x, y, d);
  });
  function insert(mat, n, m, x0, x1, y0, y1, r, d, warp = (x) => x) {
    endSurface(mat, n, m, (u, v) => {
      const [a, b] = rounded(u, v, r / Math.abs(x1 - x0), r / (y1 - y0));
      const y = mix(y0, y1, b),
        x = warp(mix(x0, x1, a), y);
      return chin(x, y, typeof d === "function" ? d(a, b) : d);
    });
  }
  const ventShape = (x, y) => x / (1 - 0.0024 * (y + 239));
  insert(black, 112, 26, -157, 157, -261, -218, 12, -7.6, ventShape);
  for (let k = -9; k <= 9; k++)
    insert(recess, 4, 10, k * 15 - 1.5, k * 15 + 1.5, -259, -221, 0.7, -7, ventShape);
  for (const cy of [-249, -237, -225]) {
    insert(
      handle,
      80,
      7,
      -155,
      155,
      cy - 3,
      cy + 2,
      2,
      (u, v) => -5.5 + 3.4 * Math.sin(v * Math.PI * 0.85),
      ventShape,
    );
  }
  for (const s of [-1, 1]) {
    const corner = (x, y) => s * (x + 0.115 * (y + 242));
    insert(recess, 36, 22, 204, 284, -264, -220, 12, -6.2, corner);
    insert(handle, 36, 20, 208, 280, -260, -224, 10, -4.8, corner);
    for (const cy of [-250, -240, -230])
      insert(
        moulding,
        32,
        5,
        207,
        249,
        cy,
        cy + 3,
        1,
        (u, v) => -4 + 2 * Math.sin(Math.PI * v),
        corner,
      );
    const ring = (mat, r, d) =>
      endSurface(mat, 46, 8, (u, v) => {
        const a = 2 * Math.PI * u;
        return chin(s * (261 + r * v * Math.cos(a)), -242 + r * v * Math.sin(a), d);
      });
    ring(black, 16, -2);
    ring(moulding, 13.5, -1);
    ring(recess, 10, 0.2);
  }
  insert(
    handle,
    56,
    15,
    -102,
    102,
    -315,
    -277,
    4,
    (a, b) => -1.3 + 14 * ramp(-301, -335, -315 + 38 * b),
  );
  for (const s of [-1, 1]) insert(black, 6, 6, s * 85 - 2, s * 85 + 2, -298, -294, 1.8, 0.3);
  // Rear light clusters.
  const tailUnits = new T.Group();
  trim.add(tailUnits);
  const gasket = finish(0x24171c, 0.13, 0.39),
    wine = finish(0x590510, 0.24, 0.29, { emissive: 0x1c0004 });
  const ruby = finish(0xb9091b, 0.35, 0.22, { emissive: 0x520006 });
  const rubyRib = finish(0xf32a32, 0.22, 0.21, { emissive: 0x7b0205 });
  const cutRed = finish(0xde1323, 0.28, 0.18, { emissive: 0x450008 });
  const clearRib = finish(0xe6edf2, 0.52, 0.24, { emissive: 0x4c535a });
  const signal = finish(0xff9025, 0.43, 0.22, { emissive: 0x9b3903 });
  const silvered = finish(0xa4b1bb, 0.68, 0.23);
  // Clear outer lens over the reflector prisms.
  const lensCoat = finish(0x9ea4ab, 0.76, 0.098, {
    transparent: true,
    opacity: 0.23,
    depthWrite: false,
    side: T.FrontSide,
  });
  function clusterPiece(...args) {
    const part = surface(...args);
    tailUnits.add(part);
    return part;
  }
  function arcPoint(t) {
    const cubic = (a, b, c, d, k) =>
      a * (1 - k) ** 3 + 3 * b * k * (1 - k) ** 2 + 3 * c * k * k * (1 - k) + d * k ** 3;
    if (t < 0.5) return [cubic(273, 291, 310, 320, t * 2), cubic(929, 928, 926, 918, t * 2)];
    return [cubic(320, 330, 328, 330, t * 2 - 1), cubic(918, 910, 889, 868, t * 2 - 1)];
  }
  for (const s of [-1, 1]) {
    function pos(u, v, d) {
      const [x, z] = arcPoint(u),
        [a, b] = arcPoint(u + 0.0002);
      const mag = Math.hypot(a - x, b - z);
      const y = -181 + 198 * v + 2.2 * u + 2.8 * u * v;
      const offset = d + 1.4 * Math.sin(v * Math.PI) + 1.8 * Math.sin(u * Math.PI);
      return [
        s * (x - 3.7 * v ** 3 - (offset * (b - z)) / mag),
        y,
        -(z - 2.5 * v ** 2 + (offset * (a - x)) / mag),
      ];
    }
    function layer(mat, x, y, w, h, r, d, n = 58, m = 12) {
      return clusterPiece(
        mat,
        n,
        m,
        (u, v) => {
          const [a, b] = rounded(
            u,
            v,
            Math.min(0.49, r / (100 * w)),
            Math.min(0.49, r / (198 * h)),
          );
          return pos(x + w * a, y + h * b, typeof d === "function" ? d(a, b) : d);
        },
        2,
        -1,
      );
    }
    function casing(mat, margin, depth, bevel, rad) {
      layer(
        mat,
        margin,
        margin * 0.5,
        1 - 2 * margin,
        1 - margin,
        rad,
        (u, v) => {
          const edge = Math.min(u * 100, (1 - u) * 100, v * 198, (1 - v) * 198);
          return depth - bevel * ramp(mat === gasket ? 2.9 : 5, 0, edge);
        },
        72,
        90,
      );
    }
    casing(gasket, 0, 3, 7, 10);
    casing(wine, 0.027, 3.5, 4, 8);
    layer(ruby, 0.04, 0.021, 0.92, 0.958, 7, 3.9, 56, 54);
    layer(wine, 0.067, 0.045, 0.866, 0.91, 6, 4.25, 56, 52);
    const band = (mat, base, h, level, n, k, left = 0.092, width = 0.813) => {
      layer(
        mat,
        left,
        base,
        width,
        h,
        2.1,
        (a, b) =>
          level + 0.76 * Math.sin(n * Math.PI * a) ** 2 + 0.48 * Math.sin(k * Math.PI * b) ** 2,
        n * 6,
        k * 6,
      );
    };
    // Moulded reflector prisms sit behind the three horizontal light guides.
    band(cutRed, 0.061, 0.191, 4.45, 24, 8);
    band(ruby, 0.541, 0.397, 4.45, 23, 14);
    for (const y of [0.59, 0.714, 0.838]) {
      layer(wine, 0.093, y - 0.011, 0.754, 0.075, 4, 5.82);
      layer(rubyRib, 0.109, y, 0.73, 0.052, 3.8, (a, b) => 6.2 + 1.1 * Math.sin(b * Math.PI));
      layer(cutRed, 0.125, y + 0.009, 0.69, 0.012, 1, 7.33);
    }
    layer(rubyRib, 0.793, 0.587, 0.061, 0.3, 3, 7.5, 8, 30);
    layer(rubyRib, 0.102, 0.078, 0.765, 0.025, 2.2, 6);
    layer(rubyRib, 0.102, 0.214, 0.765, 0.025, 2.2, 6);
    layer(recess, 0.055, 0.268, 0.89, 0.256, 3.5, 4.68);
    layer(silvered, 0.073, 0.282, 0.857, 0.226, 2.2, 4.96);
    band(clearRib, 0.291, 0.098, 5.24, 21, 3, 0.089, 0.818);
    band(signal, 0.41, 0.091, 5.24, 21, 3, 0.089, 0.818);
    layer(graphite, 0.071, 0.392, 0.856, 0.015, 1.25, 6.64);
    for (const y of [0.282, 0.501]) layer(chrome, 0.073, y, 0.85, 0.009, 0.8, 6.68);
    // Roll the transparent shell into the perimeter seal.
    layer(
      lensCoat,
      0.023,
      0.012,
      0.954,
      0.976,
      8,
      (a, b) => {
        const edge = Math.min(a * 100, (1 - a) * 100, b * 198, (1 - b) * 198);
        return 8.5 + 1.6 * Math.sin(Math.PI * a) * Math.sin(Math.PI * b) - 7 * ramp(9, 0, edge);
      },
      74,
      90,
    );
  }

  glass.name = "Windscreen";
  sideGlass.name = "Glass";
  lampLens.name = "Lens";
  led.name = "LED";
  iris.name = "Projector";
  paint.name = backPaint.name = "Paint_Pearl";
  ruby.name = "TailLight";
  const front = finish(0xffffff),
    rear = finish(0xffffff);
  front.name = "Plate_Front";
  rear.name = "Plate_Rear";
  front.color.setRGB(0.9, 0.91, 0.88);
  rear.color.setRGB(0.89, 0.54, 0.03);
  surface(front, 12, 3, (u, v) => [(u - 0.5) * 168, -311 + 34 * v, 955]);
  surface(rear, 12, 3, (u, v) => tail(50 + 168 * u, -130 + 34 * v, 9), 2, -1);
  return paint;
}
