// Makes the six general car pictures from our 3D models. Run from frontend, with an empty folder for the results:
//   node scripts/render-cars.mjs /path/to/folder
// For each car it writes the picture (webp), its paint mask (white where the paint shows) and its view (json: a matrix
// that turns a place on the 3D car into a place on the picture). Look at each picture before you copy it.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const require = createRequire(import.meta.url);
// Next.js brings sharp.
const sharp = createRequire(require.resolve("next/package.json"))("sharp");

const [out, ...only] = process.argv.slice(2);
if (!out || !existsSync(out)) throw new Error("Give the folder for the results.");

// The angle round the car from its nose, the height of the eye in degrees, and the width of the lens. They match the
// fifteen illustrations.
const VIEW = { around: 42, up: 12, lens: 27.5 };
const CARS = ["hatchback", "saloon", "suv", "estate", "coupe", "van"];

const PAGE = `<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>`;

/** Runs in the browser. Gives back two large pictures and the view. */
async function render({ car, view, size }) {
  const THREE = await import("three");
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js");
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(size.width, size.height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(
    new RoomEnvironment(),
    0.04,
  ).texture;
  scene.environmentIntensity = 0.6;
  // The saved pictures were made with three.js 0.187. Since 0.188 this light also shines on the paint,
  // so if you run this again, make all the pictures again and compare them.
  scene.add(new THREE.HemisphereLight("#ffffff", "#8b949c", 0.4));
  for (const [x, y, z, strength] of [
    [4, 6, -5, 1.3],
    [6, 3, 3, 0.5],
  ]) {
    const light = new THREE.DirectionalLight("#ffffff", strength);
    light.position.set(x, y, z);
    scene.add(light);
  }

  const { scene: model } = await new GLTFLoader().loadAsync(`/3d/${car}.glb`);
  // The same turn and mirror as the 3D view, so the steering wheel is on the right.
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  group.matrix.set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
  group.add(model);
  scene.add(group);

  const paint = new THREE.MeshPhysicalMaterial({
    color: "#5fa3cf",
    metalness: 0.25,
    roughness: 0.38,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    side: THREE.DoubleSide,
  });
  const silver = new THREE.MeshPhysicalMaterial({
    color: "#c3c7cb",
    metalness: 0.55,
    roughness: 0.38,
  });
  const calliper = new THREE.MeshPhysicalMaterial({
    color: "#6b7178",
    metalness: 0.6,
    roughness: 0.5,
  });
  const painted = [];
  model.traverse((part) => {
    if (!part.isMesh) return;
    const { name } = part.material;
    if (/^Paint_|^Handle_/.test(name)) {
      part.material = paint;
      painted.push(part);
    } else if (/^Alloy(?!Trim)/.test(name)) part.material = silver;
    else if (/^Caliper_/.test(name)) part.material = calliper;
    // The end of the glossy sill caught the light as a white spot.
    else if (car === "hatchback" && name === "Piano") part.material.roughness = 0.6;
  });

  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const middle = box.getCenter(new THREE.Vector3());
  const camera = new THREE.PerspectiveCamera(view.lens, size.width / size.height, 0.1, 60);
  const around = (view.around * Math.PI) / 180;
  const up = (view.up * Math.PI) / 180;
  const far = 2.75 / Math.tan((view.lens * Math.PI) / 360);
  camera.position.set(
    middle.x + far * Math.cos(up) * Math.cos(around),
    middle.y + far * Math.sin(up),
    middle.z - far * Math.cos(up) * Math.sin(around),
  );
  camera.lookAt(middle);
  camera.updateMatrixWorld();

  renderer.setClearColor(0x000000, 0);
  renderer.render(scene, camera);
  const picture = renderer.domElement.toDataURL("image/png");

  // The mask: the paint is white, and all else is black and still hides the paint behind it.
  const white = new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide });
  const black = new THREE.MeshBasicMaterial({ color: "#000000", side: THREE.DoubleSide });
  model.traverse((part) => {
    if (part.isMesh) part.material = painted.includes(part) ? white : black;
  });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 1);
  renderer.render(scene, camera);
  const mask = renderer.domElement.toDataURL("image/png");
  // The outline: everything that is the car, with its glass.
  renderer.setClearColor(0x000000, 0);
  renderer.render(scene, camera);
  const outline = renderer.domElement.toDataURL("image/png");
  const matrix = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).toArray();
  renderer.dispose();
  return { picture, mask, outline, matrix };
}

/** Without this, the page would shine through the glass, and the car would look different on each background. */
async function solid(picture, outline) {
  const read = (file) => sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { data, info } = await read(picture);
  const { data: edge } = await read(outline);
  const cabin = [58, 63, 69];
  for (let i = 0; i < data.length; i += 4) {
    const all = edge[i + 3];
    const seen = Math.min(data[i + 3], all);
    for (let c = 0; c < 3; c += 1)
      data[i + c] = all ? Math.round((data[i + c] * seen + cabin[c] * (all - seen)) / all) : 0;
    data[i + 3] = all;
  }
  const { width, height } = info;
  return sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
}

const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  await page.route("http://cars.local/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({ contentType: "text/html", body: PAGE });
    const file = path.startsWith("/3d/")
      ? join("src/assets/vehicles", path)
      : join("node_modules", path);
    const contentType = path.endsWith(".js") ? "text/javascript" : "application/octet-stream";
    return route.fulfill({ contentType, body: readFileSync(file) });
  });
  await page.goto("http://cars.local/");
  // Drawn three times as large, then made small, so every edge is smooth.
  const size = { width: 2880, height: 1620 };
  for (const car of only.length ? only : CARS) {
    const drawn = await page.evaluate(render, { car, view: VIEW, size });
    const bytes = (url) => Buffer.from(url.split(",")[1], "base64");
    const whole = await solid(bytes(drawn.picture), bytes(drawn.outline));
    const { data } = await sharp(whole)
      .extractChannel(3)
      .raw()
      .toBuffer({ resolveWithObject: true });
    let [left, top, right, bottom] = [size.width, size.height, 0, 0];
    for (let y = 0; y < size.height; y += 1)
      for (let x = 0; x < size.width; x += 1)
        if (data[y * size.width + x] > 8) {
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
    // The car fills 960 by 540, with a clear margin, like the illustrations.
    const [width, height, margin] = [960, 540, 14];
    const scale = Math.min(
      (width - margin * 2) / (right - left + 1),
      (height - margin * 2) / (bottom - top + 1),
    );
    const across = Math.round((right - left + 1) * scale);
    const down = Math.round((bottom - top + 1) * scale);
    const place = { left: Math.round((width - across) / 2), top: Math.round((height - down) / 2) };
    const fit = async (large, background) =>
      sharp({ create: { width, height, channels: 4, background } })
        .composite([
          {
            input: await sharp(large)
              .extract({ left, top, width: right - left + 1, height: bottom - top + 1 })
              .resize(across, down)
              .png()
              .toBuffer(),
            ...place,
          },
        ])
        .png()
        .toBuffer();
    await sharp(await fit(whole, "#00000000"))
      .webp({ quality: 90, alphaQuality: 100, effort: 6 })
      .toFile(join(out, `${car}.webp`));
    await sharp(await fit(bytes(drawn.mask), "#000000ff"))
      .greyscale()
      .png()
      .toFile(join(out, `${car}-paint.png`));
    writeFileSync(
      join(out, `${car}.json`),
      JSON.stringify({ matrix: drawn.matrix, size, left, top, scale, place, width, height }),
    );
    console.log(car, `${across} x ${down}`);
  }
} finally {
  await browser.close();
}
