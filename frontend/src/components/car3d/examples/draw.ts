import {
  BufferGeometry,
  Material,
  Mesh,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import type { ExamplePart } from "../partWords";

// Orthographic scale, initial angles and a point on the detail, in model coordinates.
const views = {
  disc: {
    wide: 1.15,
    near: 0.59,
    start: [-0.51, 0.2],
    close: [-0.51, 0.2],
    focus: [0.59, 0.58, 0.1],
  },
  tyre: {
    wide: 1.15,
    near: 0.172,
    start: [-0.565, 0.12],
    close: [-0.39, -0.2],
    focus: [0.051, 0, 0.978],
  },
  spring: {
    wide: 1.16,
    near: 0.306,
    start: [0, 0.105],
    close: [0, 0.19],
    focus: [0.111, -0.749, 0.298],
  },
  bush: {
    wide: 1.283,
    near: 0.438,
    start: [-0.53, 0.28],
    close: [-0.18, 0.22],
    focus: [0.365, 0.438, 0.58],
  },
} as const;

/** Two views of the same size share a context. Redraw only after input or a resize. */
export function draw(
  canvas: HTMLCanvasElement,
  part: ExamplePart,
  model: (damaged: boolean) => Object3D,
  onError: () => void,
) {
  const view = views[part];
  const centre = new Vector3(...view.focus);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
  camera.position.z = 5;
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) throw new Error("WebGL unavailable");
  const scenes = [false, true].map((damaged) => new Scene().add(model(damaged)));
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  let angle: number = view.start[0],
    tilt: number = view.start[1],
    zoom = false,
    disposed = false;
  const paint = () => {
    if (disposed) return;
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(2, Math.max(devicePixelRatio, width < 700 ? 2 : 1));
    const w = Math.round((width * ratio) / 2),
      h = Math.round(height * ratio);
    if (canvas.width !== w * 2 || canvas.height !== h) renderer.setSize(w * 2, h, false);
    const scale = (zoom ? view.near : view.wide) * Math.max(1, (w / h) * 0.94);
    camera.left = -scale;
    camera.right = scale;
    camera.top = (scale * h) / w;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    const gap = zoom ? Math.round(ratio * 6) : 0;
    scenes.forEach((scene, i) => {
      scene.rotation.set(
        tilt,
        angle,
        part === "disc" ? 0.16 : 0,
        part === "tyre" || part === "disc" ? "YXZ" : "XYZ",
      );
      scene.position.set(0, 0.012, 0);
      if (zoom) {
        const target = centre.clone().applyEuler(scene.rotation);
        scene.position.set(-target.x, -target.y, 0);
      }
      renderer.setViewport(i * w, 0, w, h);
      renderer.setScissor(i * w + gap, 0, w - gap * 2, h);
      renderer.render(scene, camera);
    });
  };
  const observer = new ResizeObserver(paint);
  function dispose() {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    canvas.removeEventListener("webglcontextlost", onError);
    const resources = new Set<BufferGeometry | Material>();
    for (const scene of scenes)
      scene.traverse((child) => {
        if (child instanceof Mesh) {
          resources.add(child.geometry);
          resources.add(child.material);
        }
      });
    resources.forEach((resource) => resource.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
  }
  canvas.addEventListener("webglcontextlost", onError);
  renderer.debug.onShaderError = onError;
  observer.observe(canvas);
  try {
    paint();
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    dispose,
    zoom(close: boolean) {
      zoom = close;
      [angle, tilt] = zoom ? view.close : view.start;
      paint();
    },
    turn(x: number, y: number) {
      angle += zoom ? x * 0.55 : x;
      tilt += zoom ? y * 0.55 : y;
      tilt = Math.max(-1.38, Math.min(1.38, tilt));
      if (zoom) {
        angle = Math.max(-0.92, Math.min(0.92, angle));
        tilt = Math.max(-0.84, Math.min(0.84, tilt));
      }
      paint();
    },
  };
}
