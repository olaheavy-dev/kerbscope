import { useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { DoubleSide, Mesh, MeshPhysicalMaterial } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { CarPin } from "./Car3dCanvas";
import { MODEL_TO_CAR, partGeometry } from "./realParts";

const HATCHBACK = new URL("../../assets/vehicles/3d/hatchback.glb", import.meta.url).href;

/** The realistic hatchback. The part named by the chosen MOT item glows through the bodywork. */
export function ModelCar({
  paint,
  selected,
  onReady,
}: {
  paint: string;
  selected: CarPin | null;
  onReady: () => void;
}) {
  const { scene } = useLoader(GLTFLoader, HATCHBACK);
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
      if (object.material.name === "Paint_Red") object.material = bodywork;
      if (object.material.name === "Caliper_Red") object.material = caliper;
      if (object.material.name === "Gap") object.material = gap;
    });
    return copy;
  }, [paint, scene]);
  const glow = useMemo(
    () => (selected ? partGeometry(scene, selected.zone, selected.label, selected.place) : null),
    [scene, selected],
  );
  useEffect(() => onReady(), [onReady]);
  useEffect(() => () => glow?.dispose(), [glow]);

  return (
    <>
      <group matrix={MODEL_TO_CAR} matrixAutoUpdate={false}>
        <primitive object={car} />
      </group>
      {glow ? (
        // Drawn last, over everything, so a disc behind a wheel can still be seen.
        <mesh geometry={glow} renderOrder={10} onBeforeRender={(renderer) => renderer.clearDepth()}>
          <meshStandardMaterial
            color={selected?.serious ? "#f97066" : "#fdb022"}
            emissive={selected?.serious ? "#f97066" : "#fdb022"}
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
