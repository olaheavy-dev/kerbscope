"use client";

import { ContactShadows, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from "react";
import { DoubleSide, Vector3 } from "three";
import { anchorFor, isOutOfSight } from "./anchors";
import {
  HIDDEN_PIN_CLASS,
  SELECTED_PIN_CLASS,
  SEVERITY_PIN_CLASS,
  severityTone,
} from "@/lib/vehicles/severity";
import type { VehicleArchetype } from "@/lib/vehicles/vehicleAssets";
import { buildCar, type PartMaterial } from "./carShape";
import { ModelCar } from "./ModelCar";
import { layoutPins } from "./pinLayout";
import type { Place } from "./place";
import { highlightAnchors } from "./realParts";
import { CAR_SHAPES, hasModel, measuresOf, roofHeight, type DrawnArchetype } from "./shapes";

export interface CarPin {
  id: string;
  /** The number on the pin: its place in the full list, which may hold items without a pin. */
  number: number;
  zone: string;
  place: Place;
  label: string;
  severity: string;
}

interface Car3dCanvasProps {
  archetype: VehicleArchetype;
  paint: string;
  pins: readonly CarPin[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  reducedMotion: boolean;
  onLost: () => void;
  onLoadFailure: () => void;
  /** Eighth turns asked for with the buttons, for people who cannot drag. */
  turns: number;
}

function PartSurface({ kind, paint }: { kind: PartMaterial; paint: string }) {
  switch (kind) {
    case "paint":
      return (
        <meshPhysicalMaterial
          color={paint}
          metalness={0.35}
          roughness={0.38}
          clearcoat={1}
          clearcoatRoughness={0.06}
          side={DoubleSide}
        />
      );
    case "glass":
      return (
        <meshPhysicalMaterial
          color="#11161b"
          metalness={0.1}
          roughness={0.06}
          clearcoat={1}
          side={DoubleSide}
        />
      );
    case "lamp":
      return (
        <meshPhysicalMaterial
          color="#4b555e"
          metalness={0.6}
          roughness={0.12}
          clearcoat={1}
          side={DoubleSide}
        />
      );
    case "lamp-glow":
      return (
        <meshStandardMaterial
          color="#f4f8fb"
          emissive="#dfe9f0"
          emissiveIntensity={0.7}
          side={DoubleSide}
        />
      );
    case "tail":
      return (
        <meshPhysicalMaterial
          color="#8d1119"
          emissive="#5c070d"
          emissiveIntensity={0.5}
          roughness={0.15}
          clearcoat={1}
          side={DoubleSide}
        />
      );
    // UK plates are white at the front and yellow at the back.
    case "plate-white":
      return <meshStandardMaterial color="#f4f5f2" roughness={0.6} side={DoubleSide} />;
    case "plate-yellow":
      return <meshStandardMaterial color="#f2c230" roughness={0.6} side={DoubleSide} />;
    case "seam":
      return <meshStandardMaterial color="#07090b" roughness={1} side={DoubleSide} />;
    case "trim":
      return <meshStandardMaterial color="#16191d" roughness={0.7} side={DoubleSide} />;
  }
}

function Wheel({ archetype, x, side }: { archetype: DrawnArchetype; x: number; side: number }) {
  const { halfWidth, wheelRadius } = CAR_SHAPES[archetype];
  // The parts below are drawn for a 0.315 m wheel and scaled for larger ones.
  const scale = wheelRadius / 0.315;
  return (
    <group
      position={[x, wheelRadius, side * (halfWidth - 0.115)]}
      rotation={[side > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0]}
      scale={[scale, 1, scale]}
    >
      <mesh>
        <cylinderGeometry args={[0.315, 0.315, 0.2, 56]} />
        <meshStandardMaterial color="#15171a" roughness={0.92} />
      </mesh>
      <mesh position={[0, 0.085, 0]}>
        <cylinderGeometry args={[0.228, 0.22, 0.05, 48]} />
        <meshStandardMaterial color="#1d2126" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.104, 0]}>
        <cylinderGeometry args={[0.15, 0.15, 0.012, 40]} />
        <meshStandardMaterial color="#8b9298" metalness={0.8} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.112, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.226, 0.014, 12, 56]} />
        <meshStandardMaterial color="#c8cdd1" metalness={0.85} roughness={0.25} />
      </mesh>
      {Array.from({ length: 5 }, (_, i) => (
        <group key={i} rotation={[0, (i / 5) * Math.PI * 2, 0]}>
          <mesh position={[0.122, 0.12, 0]}>
            <boxGeometry args={[0.2, 0.022, 0.046]} />
            <meshStandardMaterial color="#c8cdd1" metalness={0.85} roughness={0.25} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.126, 0]}>
        <cylinderGeometry args={[0.044, 0.05, 0.03, 28]} />
        <meshStandardMaterial color="#c8cdd1" metalness={0.85} roughness={0.25} />
      </mesh>
    </group>
  );
}

function Car({ archetype, paint }: { archetype: DrawnArchetype; paint: string }) {
  const parts = useMemo(() => buildCar(archetype), [archetype]);
  const { cabin, frontAxle, halfLength, halfWidth, rearAxle, sill } = CAR_SHAPES[archetype];
  const mirror = [cabin.front[0] - 0.4, cabin.base + 0.13] as const;
  useEffect(() => () => parts.forEach((part) => part.geometry.dispose()), [parts]);
  return (
    <group>
      {parts.map((part) => (
        <mesh key={part.key} geometry={part.geometry}>
          <PartSurface kind={part.material} paint={paint} />
        </mesh>
      ))}
      {/* A dark floor and wheel wells, so nobody sees straight through the arches. */}
      <mesh position={[0, sill + 0.16, 0]}>
        <boxGeometry args={[halfLength * 2 - 0.54, 0.26, halfWidth * 2 - 0.58]} />
        <meshStandardMaterial color="#0c0e10" roughness={1} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Wheel archetype={archetype} x={frontAxle} side={side} />
          <Wheel archetype={archetype} x={rearAxle} side={side} />
          <mesh position={[mirror[0] + 0.02, mirror[1] - 0.045, side * (halfWidth - 0.07)]}>
            <boxGeometry args={[0.05, 0.035, 0.12]} />
            <meshStandardMaterial color="#16191d" roughness={0.7} />
          </mesh>
          <mesh
            position={[mirror[0], mirror[1], side * (halfWidth + 0.01)]}
            scale={[0.07, 0.065, 0.12]}
          >
            <sphereGeometry args={[1, 28, 20]} />
            <PartSurface kind="paint" paint={paint} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Moves the pin buttons to follow the car. The buttons are ordinary page buttons above the canvas,
 * so the keyboard and screen readers reach them in order. Pins behind the car are drawn hollow.
 */
function PinTracker({
  archetype,
  selected,
  pins,
  buttons,
  threads,
}: {
  archetype: VehicleArchetype;
  selected: CarPin | null;
  pins: readonly CarPin[];
  buttons: RefObject<(HTMLButtonElement | null)[]>;
  /** A line from each pin back to its part, for pins that had to move. */
  threads: RefObject<(HTMLSpanElement | null)[]>;
}) {
  const point = useMemo(() => new Vector3(), []);
  const highlights = useMemo(() => highlightAnchors(archetype, selected), [archetype, selected]);
  const anchors = useMemo(
    () => pins.map((pin) => anchorFor(pin.zone, pin.place, archetype)),
    [archetype, pins],
  );
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => invalidate(), [anchors, highlights, invalidate]);

  useFrame(({ camera, size }) => {
    const project = ({ position }: (typeof anchors)[number]) => {
      point.set(...position).project(camera);
      return {
        left: ((point.x + 1) / 2) * size.width,
        top: ((1 - point.y) / 2) * size.height,
      };
    };
    const wanted = anchors.map(project);
    layoutPins(wanted, size, highlights.map(project)).forEach(({ left, top }, index) => {
      const button = buttons.current[index];
      if (!button) return;
      button.style.transform = `translate(${left}px, ${top}px) translate(-50%, -50%)`;
      button.style.visibility = "visible";
      button.dataset.hidden = String(isOutOfSight(anchors[index]!, camera.position));
      const thread = threads.current[index];
      if (!thread) return;
      const across = wanted[index]!.left - left;
      const down = wanted[index]!.top - top;
      const moved = Math.hypot(across, down);
      thread.style.width = `${moved}px`;
      thread.style.transform = `translate(${left}px, ${top}px) rotate(${Math.atan2(down, across)}rad)`;
      thread.style.visibility = moved > 6 ? "visible" : "hidden";
    });
  });
  return null;
}

/** A phone can take the drawing context away. Then the page goes back to the picture. */
function ContextGuard({ onLost }: { onLost: () => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    canvas.addEventListener("webglcontextlost", onLost);
    return () => canvas.removeEventListener("webglcontextlost", onLost);
  }, [canvas, onLost]);
  return null;
}

/** Turns the camera to the side the selected pin is on, then hands control back. */
function CameraDirector({
  archetype,
  selected,
  taps,
  reducedMotion,
  turns,
}: {
  archetype: VehicleArchetype;
  selected: CarPin | null;
  /** Goes up with each tap, so tapping the chosen pin again turns the car back to it. */
  taps: number;
  reducedMotion: boolean;
  turns: number;
}) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const goal = useRef<number | null>(null);
  const first = useRef(true);
  const lastTurns = useRef(turns);
  const { camera, invalidate, size } = useThree();
  const roof = roofHeight(measuresOf(archetype));
  const target = useMemo(() => new Vector3(0, roof * 0.45, 0), [roof]);
  // How much bigger than the hatchback this car is, so every shape fills the same space.
  const bulk = Math.max(measuresOf(archetype).halfLength / 2.02, roof / 1.47);

  useEffect(() => {
    const change = turns - lastTurns.current;
    lastTurns.current = turns;
    if (change === 0 || !controls.current) return;
    goal.current = (goal.current ?? controls.current.getAzimuthalAngle()) - (change * Math.PI) / 4;
    invalidate();
  }, [turns, invalidate]);

  useEffect(() => {
    // A narrow screen needs more distance to fit the whole car.
    const distance = size.width / size.height < 1.5 ? 7.4 : 5;
    const offset = camera.position
      .clone()
      .sub(target)
      .setLength(distance * bulk);
    camera.position.copy(target).add(offset);
    controls.current?.update();
    invalidate();
  }, [bulk, camera, invalidate, size.height, size.width, target]);

  useEffect(() => {
    if (!selected) return;
    const { position } = anchorFor(selected.zone, selected.place, archetype);
    const [x, , z] = position;
    goal.current = Math.atan2(x + Math.sign(x || 1) * 0.9, (z || -0.6) * 2.6);
    invalidate();
  }, [archetype, selected, taps, invalidate]);

  useFrame((_, delta) => {
    const orbit = controls.current;
    if (goal.current === null || !orbit) return;
    const now = orbit.getAzimuthalAngle();
    const gap = Math.atan2(Math.sin(goal.current - now), Math.cos(goal.current - now));
    // The view opens already facing the chosen item, then glides between items.
    const step = reducedMotion || first.current ? gap : gap * Math.min(1, delta * 5);
    const offset = camera.position
      .clone()
      .sub(target)
      .applyAxisAngle(new Vector3(0, 1, 0), step);
    first.current = false;
    camera.position.copy(target).add(offset);
    orbit.update();
    if (Math.abs(gap - step) < 0.005) goal.current = null;
    else invalidate();
  });

  return (
    <OrbitControls
      ref={controls}
      target={target}
      enablePan={false}
      enableZoom={false}
      enableDamping={!reducedMotion}
      minPolarAngle={0.75}
      maxPolarAngle={1.5}
      onStart={() => {
        goal.current = null;
      }}
    />
  );
}

export default function Car3dCanvas({
  archetype,
  paint,
  pins,
  selectedId,
  onSelect,
  reducedMotion,
  onLost,
  onLoadFailure,
  turns,
}: Car3dCanvasProps) {
  const selected = pins.find((pin) => pin.id === selectedId) ?? null;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const threads = useRef<(HTMLSpanElement | null)[]>([]);
  const [taps, setTaps] = useState(0);
  const [ready, setReady] = useState(!hasModel(archetype));
  const onReady = useCallback(() => setReady(true), []);
  return (
    // A sideways swipe turns the car. An up or down swipe still scrolls the page.
    <div className="relative h-full w-full overflow-hidden **:touch-pan-y!">
      <Canvas
        aria-hidden="true"
        frameloop="demand"
        dpr={[1, 2]}
        camera={{ position: [4.1, 2.0, -4.6], fov: 32 }}
        gl={{ antialias: true, alpha: true }}
      >
        <hemisphereLight args={["#ffffff", "#59616a", 1.1]} />
        <directionalLight position={[4, 5, -6]} intensity={2.2} />
        <directionalLight position={[-4, 5, 6]} intensity={1.6} />
        {/* Studio lights made in code: no image is fetched from another site. */}
        <Environment resolution={256} frames={1}>
          <Lightformer
            position={[0, 5, 0]}
            rotation-x={Math.PI / 2}
            scale={[7, 2.4, 1]}
            intensity={3}
          />
          <Lightformer position={[0, 2, -6]} scale={[9, 1.2, 1]} intensity={2.2} />
          <Lightformer
            position={[0, 2, 6]}
            rotation-y={Math.PI}
            scale={[9, 1.2, 1]}
            intensity={2.2}
          />
          <Lightformer
            position={[7, 1.5, 0]}
            rotation-y={-Math.PI / 2}
            scale={[5, 1.4, 1]}
            intensity={1.6}
          />
          <Lightformer
            position={[-7, 1.5, 0]}
            rotation-y={Math.PI / 2}
            scale={[5, 1.4, 1]}
            intensity={1.6}
          />
        </Environment>
        {/* Outside Suspense, so it also listens while a model downloads. */}
        <ContextGuard onLost={onLost} />
        <Suspense fallback={null}>
          {hasModel(archetype) ? (
            <ModelCar
              archetype={archetype}
              paint={paint}
              selected={selected}
              onReady={onReady}
              onFailure={onLoadFailure}
            />
          ) : (
            <Car archetype={archetype} paint={paint} />
          )}
          <mesh rotation-x={-Math.PI / 2}>
            <circleGeometry args={[2.2, 72]} />
            <meshStandardMaterial color="#8a929a" transparent opacity={0.1} roughness={0.9} />
          </mesh>
          <ContactShadows
            position={[0, 0.002, 0]}
            opacity={0.6}
            scale={7}
            blur={2.2}
            far={1.4}
            frames={1}
          />
          <PinTracker
            selected={selected}
            archetype={archetype}
            pins={pins}
            buttons={buttons}
            threads={threads}
          />
          <CameraDirector
            archetype={archetype}
            selected={selected}
            taps={taps}
            reducedMotion={reducedMotion}
            turns={turns}
          />
        </Suspense>
      </Canvas>
      {ready ? null : (
        <p
          role="status"
          className="text-text-secondary absolute inset-0 grid place-items-center text-sm"
        >
          Loading the 3D car
        </p>
      )}
      {pins.map((pin, index) => (
        <span
          key={pin.id}
          ref={(element) => {
            threads.current[index] = element;
          }}
          aria-hidden="true"
          style={{ visibility: "hidden" }}
          className="bg-text-primary after:bg-text-primary pointer-events-none absolute top-0 left-0 h-0.5 origin-left after:absolute after:-top-0.5 after:-right-1 after:h-1.5 after:w-1.5 after:rounded-full"
        />
      ))}
      {pins.map((pin, index) => (
        <button
          key={pin.id}
          ref={(element) => {
            buttons.current[index] = element;
          }}
          type="button"
          aria-pressed={pin.id === selectedId}
          aria-label={`MOT item ${pin.number}, ${pin.severity.toLowerCase()}: ${pin.label}`}
          onClick={() => {
            onSelect(pin.id);
            setTaps((current) => current + 1);
          }}
          style={{ visibility: "hidden" }}
          className={`absolute top-0 left-0 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 text-sm font-bold shadow-lg data-[hidden=true]:border-dashed ${
            SEVERITY_PIN_CLASS[severityTone(pin.severity)]
          } ${
            pin.id === selectedId
              ? SELECTED_PIN_CLASS
              : `data-[hidden=true]:bg-bg-primary data-[hidden=true]:text-text-primary ${HIDDEN_PIN_CLASS[severityTone(pin.severity)]}`
          }`}
        >
          {pin.number}
        </button>
      ))}
    </div>
  );
}
