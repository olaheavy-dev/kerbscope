import { useLoader } from "@react-three/fiber";
import { Component, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { DoubleSide, Mesh, MeshPhysicalMaterial } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { severityTone } from "@/lib/vehicles/severity";
import type { CarPin } from "./Car3dCanvas";
import { MODEL_TO_CAR, partGeometry } from "./realParts";
import type { VehicleArchetype } from "@/lib/vehicles/vehicleAssets";
import { MODELS } from "./shapes";

const watchTheme = (notify: () => void) => {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
};

/** 3D materials cannot read CSS variables, so this reads the token and follows the theme. */
function useToken(name: `--color-${string}`): string {
  return useSyncExternalStore(watchTheme, () =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim(),
  );
}

/** Tells the page when the file does not load, and forgets the failed try so the next one can work. */
class ModelGuard extends Component<
  { file: string; children: ReactNode; onFailure: () => void },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    useLoader.clear(GLTFLoader, this.props.file);
    this.props.onFailure();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface ModelCarProps {
  archetype: VehicleArchetype;
  paint: string;
  selected: CarPin | null;
  onReady: () => void;
}

/** The part named by the chosen MOT item glows through the bodywork. */
export function ModelCar({ onFailure, ...props }: ModelCarProps & { onFailure: () => void }) {
  return (
    <ModelGuard file={MODELS[props.archetype].file} onFailure={onFailure}>
      <LoadedCar {...props} />
    </ModelGuard>
  );
}

function LoadedCar({ archetype, paint, selected, onReady }: ModelCarProps) {
  const model = MODELS[archetype];
  const glowColour = useToken(
    selected && severityTone(selected.severity) === "danger"
      ? "--color-status-danger"
      : "--color-status-warning",
  );
  const { scene } = useLoader(GLTFLoader, model.file);
  const car = useMemo(() => {
    const bodywork = new MeshPhysicalMaterial({
      color: paint,
      metalness: 0.2,
      roughness: 0.4,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      side: DoubleSide,
    });
    const caliper = new MeshPhysicalMaterial({ color: "#6b7178", metalness: 0.6, roughness: 0.5 });
    // Door gaps are thinner than a pixel. Drawn slightly forward, they show as whole lines.
    const gap = new MeshPhysicalMaterial({
      color: "#0b0d10",
      roughness: 1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -40,
    });
    const copy = scene.clone(true);
    copy.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      if (object.material.name === model.paint || object.material.name.startsWith("Handle_"))
        object.material = bodywork;
      if (object.material.name === model.caliper) object.material = caliper;
      if (object.material.name === "Gap") object.material = gap;
    });
    return { copy, bodywork, caliper, gap };
  }, [model, paint, scene]);
  // The cached model owns its geometry. Only the three replacement materials belong to this view.
  useEffect(
    () => () => {
      car.bodywork.dispose();
      car.caliper.dispose();
      car.gap.dispose();
    },
    [car],
  );
  const glow = useMemo(
    () =>
      selected ? partGeometry(scene, selected.zone, selected.label, selected.place, model) : null,
    [model, scene, selected],
  );
  useEffect(() => onReady(), [onReady]);
  useEffect(() => () => glow?.dispose(), [glow]);

  return (
    <>
      <group matrix={MODEL_TO_CAR} matrixAutoUpdate={false}>
        <primitive object={car.copy} />
      </group>
      {glow ? (
        // Drawn last, over everything, so a disc behind a wheel can still be seen.
        <mesh geometry={glow} renderOrder={10} onBeforeRender={(renderer) => renderer.clearDepth()}>
          <meshStandardMaterial
            color={glowColour}
            emissive={glowColour}
            emissiveIntensity={0.55}
            transparent
            opacity={0.92}
            side={DoubleSide}
          />
        </mesh>
      ) : null}
    </>
  );
}
