import { useTheme } from "next-themes";
import React, { Component, forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, Instance, Instances } from "@react-three/drei";
import * as THREE from "three";
import { AnimatePresence, motion } from "motion/react";
import {
  Anchor,
  Building2,
  Eye,
  Lock,
  PackageCheck,
  PackageOpen,
  ScanLine,
  ShieldCheck,
  Truck as TruckIcon,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SupplyNetwork } from "./SupplyNetwork";

/* ================================================================== */
/* Palette (light / dark)                                               */
/* ================================================================== */

type Palette = ReturnType<typeof makePalette>;
const makePalette = (dark: boolean) =>
  dark
    ? {
        bg: "#0a0a0c",
        ground: "#141417",
        apron: "#1b1b1f",
        road: "#232328",
        lane: "#8a8a94",
        water: "#0c2238",
        quay: "#2a2a30",
        building: "#202025",
        roof: "#2c2c33",
        trim: "#147b72",
        house: ["#26262c", "#2d2d34", "#222228"],
        roofHouse: "#3a3a44",
        tower: "#18181c",
        window: "#fbbf24",
        windowEmissive: 0.9,
        trailer: "#a1a1aa",
        tire: "#050506",
        hemi: 0.6,
        sun: 0.95,
        tree: "#2f6b4a",
      }
    : {
        bg: "#eef3fa",
        ground: "#e6ecf5",
        apron: "#d9e1ed",
        road: "#c3cddc",
        lane: "#ffffff",
        water: "#6fb3ea",
        quay: "#cdd6e3",
        building: "#f8fafc",
        roof: "#dfe6f1",
        trim: "#2563eb",
        house: ["#ffffff", "#f1f5f9", "#e2e8f0"],
        roofHouse: "#94a3b8",
        tower: "#dbe3ee",
        window: "#93c5fd",
        windowEmissive: 0.15,
        trailer: "#e2e8f0",
        tire: "#1e293b",
        hemi: 1.0,
        sun: 1.6,
        tree: "#34a06f",
      };

const CONTAINER_COLORS = ["#3b82f6", "#397b9a", "#147b72", "#147b72", "#10b981", "#447492", "#64748b", "#eab308"];
const CAB_COLORS = ["#3b82f6", "#397b9a", "#0ea5e9", "#147b72", "#10b981", "#447492"];

const rng = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const smooth = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/* ================================================================== */
/* World layout                                                         */
/* ================================================================== */

const ROAD = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(-8, 0, 15),
    new THREE.Vector3(8, 0, 15),
    new THREE.Vector3(24, 0, 15),
    new THREE.Vector3(28, 0, 11),
    new THREE.Vector3(28, 0, -11),
    new THREE.Vector3(24, 0, -15),
    new THREE.Vector3(8, 0, -15),
    new THREE.Vector3(-8, 0, -15),
    new THREE.Vector3(-12, 0, -11),
    new THREE.Vector3(-12, 0, 11),
  ],
  true,
  "catmullrom",
  0.2,
);
const ROAD_LEN = ROAD.getLength();

const nearestU = (p: THREE.Vector3) => {
  let best = 0;
  let bestD = Infinity;
  const v = new THREE.Vector3();
  for (let i = 0; i < 800; i++) {
    ROAD.getPointAt(i / 800, v);
    const d = v.distanceToSquared(p);
    if (d < bestD) {
      bestD = d;
      best = i / 800;
    }
  }
  return best;
};

type Stop = { u: number; name: string; load: boolean };
const STOPS: Stop[] = [
  { u: nearestU(new THREE.Vector3(6, 0, 15)), name: "DC‑South", load: true },
  { u: nearestU(new THREE.Vector3(28, 0, 0)), name: "Customer hub", load: false },
  { u: nearestU(new THREE.Vector3(6, 0, -15)), name: "DC‑North", load: true },
  { u: nearestU(new THREE.Vector3(-12, 0, 2)), name: "Port terminal", load: false },
];

const GATES = [
  { id: "A", pos: new THREE.Vector3(-12, 0, -6), rot: 0 },
  { id: "B", pos: new THREE.Vector3(-3, 0, 15), rot: Math.PI / 2 },
];

export type ViewKey = "overview" | "port" | "warehouse" | "lastmile" | "security";
const VIEWS: Record<ViewKey, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [40, 36, 50], target: [6, 0, 0] },
  port: { pos: [-2, 15, 24], target: [-23, 2, 0] },
  warehouse: { pos: [24, 15, 30], target: [6, 1, 3] },
  lastmile: { pos: [54, 17, 22], target: [33, 1, 0] },
  security: { pos: [-10, 34, 38], target: [6, 4, 0] },
};

export type SimEvent = { id: number; kind: "load" | "unload" | "gate"; text: string; meta: string };

/* ================================================================== */
/* Helpers                                                              */
/* ================================================================== */

function ribbonGeometry(curve: THREE.Curve<THREE.Vector3>, width: number, segs: number, y = 0.02) {
  const pos: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const u = (i / segs) % 1;
    curve.getPointAt(u, p);
    curve.getTangentAt(u, t);
    const nx = -t.z;
    const nz = t.x;
    const len = Math.hypot(nx, nz) || 1;
    pos.push(p.x + (nx / len) * width * 0.5, y, p.z + (nz / len) * width * 0.5);
    pos.push(p.x - (nx / len) * width * 0.5, y, p.z - (nz / len) * width * 0.5);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const Tag: React.FC<{ position: [number, number, number]; tone?: string; children: React.ReactNode }> = ({
  position,
  tone = "bg-emerald-400",
  children,
}) => (
  <Html position={position} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
    <div className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-slate-950/75 px-2.5 py-1 font-mono text-[10px] text-white shadow-lg backdrop-blur-md">
      <span className={cn("h-1.5 w-1.5 rounded-full", tone)} />
      {children}
    </div>
  </Html>
);

/* ================================================================== */
/* Vehicles                                                             */
/* ================================================================== */

type TruckProps = {
  color: string;
  palette: Palette;
  containerColor?: string;
  crates?: boolean;
  containerRef?: React.Ref<THREE.Mesh>;
} & JSX.IntrinsicElements["group"];

const Wheels: React.FC<{ palette: Palette; zs: number[] }> = ({ palette, zs }) => (
  <>
    {zs.flatMap((z) =>
      [-0.72, 0.72].map((x) => (
        <mesh key={`${x}-${z}`} position={[x, 0.32, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.32, 0.32, 0.28, 14]} />
          <meshStandardMaterial color={palette.tire} roughness={0.9} />
        </mesh>
      )),
    )}
  </>
);

/** Forward direction is +Z. */
const Truck = forwardRef<THREE.Group, TruckProps>(
  ({ color, palette, containerColor = "#3b82f6", crates, containerRef, ...rest }, ref) => (
    <group ref={ref} {...rest}>
      {/* cab */}
      <mesh position={[0, 0.95, 1.95]} castShadow>
        <boxGeometry args={[1.55, 1.35, 1.15]} />
        <meshStandardMaterial color={color} roughness={0.45} metalness={0.2} />
      </mesh>
      <mesh position={[0, 1.15, 2.53]}>
        <boxGeometry args={[1.35, 0.55, 0.02]} />
        <meshStandardMaterial color="#0b1220" roughness={0.1} metalness={0.6} />
      </mesh>
      {[-0.52, 0.52].map((x) => (
        <mesh key={x} position={[x, 0.6, 2.54]}>
          <boxGeometry args={[0.28, 0.14, 0.02]} />
          <meshStandardMaterial color="#fff7d6" emissive="#fff3c4" emissiveIntensity={1.4} />
        </mesh>
      ))}
      {/* chassis + flatbed */}
      <mesh position={[0, 0.42, 0.2]} castShadow>
        <boxGeometry args={[1.25, 0.22, 4.7]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
      <mesh position={[0, 0.6, -0.3]} castShadow>
        <boxGeometry args={[1.65, 0.16, 3.6]} />
        <meshStandardMaterial color={palette.trailer} roughness={0.7} />
      </mesh>
      {crates ? (
        <group position={[0, 0.68, -0.3]}>
          {[-1.1, 0, 1.1].map((z, i) => (
            <mesh key={z} position={[0, 0.35, z]} castShadow>
              <boxGeometry args={[1.3, 0.7 + (i % 2) * 0.2, 0.9]} />
              <meshStandardMaterial color="#c08a52" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ) : (
        <mesh ref={containerRef} position={[0, 1.38, -0.3]} castShadow>
          <boxGeometry args={[1.55, 1.4, 3.4]} />
          <meshStandardMaterial color={containerColor} roughness={0.55} metalness={0.15} />
        </mesh>
      )}
      <Wheels palette={palette} zs={[1.85, -0.9, -1.7]} />
    </group>
  ),
);
Truck.displayName = "Truck";

type TruckSim = { u: number; wait: number; last: number; cargo: number; target: number };

const TruckFleet: React.FC<{
  palette: Palette;
  positions: React.MutableRefObject<THREE.Vector3[]>;
  onEvent: React.MutableRefObject<(e: Omit<SimEvent, "id">) => void>;
}> = ({ palette, positions, onEvent }) => {
  const COUNT = 6;
  const groups = useRef<(THREE.Group | null)[]>([]);
  const containers = useRef<(THREE.Mesh | null)[]>([]);
  const sims = useRef<TruckSim[]>(
    Array.from({ length: COUNT }, (_, i) => ({ u: i / COUNT, wait: 0, last: -1, cargo: i % 2, target: i % 2 })),
  );
  const tmpP = useMemo(() => new THREE.Vector3(), []);
  const tmpT = useMemo(() => new THREE.Vector3(), []);

  if (positions.current.length !== COUNT) {
    positions.current = Array.from({ length: COUNT }, () => new THREE.Vector3(9999, 0, 9999));
  }

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const SPEED = 6.5;
    const GAP = 7 / ROAD_LEN;
    const s = sims.current;

    for (let i = 0; i < COUNT; i++) {
      const t = s[i];
      // distance to nearest truck ahead along the loop
      let ahead = 1;
      for (let j = 0; j < COUNT; j++) {
        if (j === i) continue;
        const d = (s[j].u - t.u + 1) % 1;
        if (d < ahead) ahead = d;
      }

      if (t.wait > 0) {
        t.wait -= dt;
      } else if (ahead > GAP) {
        const step = (SPEED * dt) / ROAD_LEN;
        let stopped = false;
        for (let k = 0; k < STOPS.length; k++) {
          const st = STOPS[k];
          const d = (st.u - t.u + 1) % 1;
          if (k !== t.last && d <= step) {
            t.u = st.u;
            t.wait = 2.8;
            t.last = k;
            t.target = st.load ? 1 : 0;
            stopped = true;
            onEvent.current({
              kind: st.load ? "load" : "unload",
              text: `TRK‑0${i + 1} ${st.load ? "loading" : "unloading"}`,
              meta: st.name,
            });
            break;
          }
        }
        if (!stopped) t.u = (t.u + step) % 1;
      }

      t.cargo = THREE.MathUtils.damp(t.cargo, t.target, t.wait > 0 ? 2.2 : 6, dt);

      const g = groups.current[i];
      if (g) {
        ROAD.getPointAt(t.u, tmpP);
        ROAD.getTangentAt(t.u, tmpT);
        // drive on the right-hand lane
        g.position.set(tmpP.x + tmpT.z * 0.85, 0, tmpP.z - tmpT.x * 0.85);
        g.rotation.y = Math.atan2(tmpT.x, tmpT.z);
        positions.current[i].copy(g.position);
      }
      const c = containers.current[i];
      if (c) {
        const k = Math.max(0.001, t.cargo);
        c.scale.set(1, k, 1);
        c.position.y = 0.68 + 0.7 * k;
        c.visible = t.cargo > 0.02;
      }
    }
  });

  return (
    <>
      {Array.from({ length: COUNT }, (_, i) => (
        <Truck
          key={i}
          ref={(el) => (groups.current[i] = el)}
          containerRef={(el) => (containers.current[i] = el)}
          color={CAB_COLORS[i % CAB_COLORS.length]}
          containerColor={CONTAINER_COLORS[(i * 3) % CONTAINER_COLORS.length]}
          palette={palette}
        />
      ))}
    </>
  );
};

const Forklift: React.FC<{ from: [number, number, number]; to: [number, number, number]; offset: number }> = ({
  from,
  to,
  offset,
}) => {
  const ref = useRef<THREE.Group>(null);
  const pallet = useRef<THREE.Group>(null);
  const a = useMemo(() => new THREE.Vector3(...from), [from]);
  const b = useMemo(() => new THREE.Vector3(...to), [to]);
  const heading = Math.atan2(b.x - a.x, b.z - a.z);

  useFrame(({ clock }) => {
    const p = ((clock.elapsedTime + offset) % 7) / 7;
    let k: number;
    let carry: boolean;
    if (p < 0.4) [k, carry] = [smooth(p / 0.4), true];
    else if (p < 0.5) [k, carry] = [1, p < 0.44];
    else if (p < 0.9) [k, carry] = [1 - smooth((p - 0.5) / 0.4), false];
    else [k, carry] = [0, p > 0.95];
    ref.current?.position.lerpVectors(a, b, k);
    if (pallet.current) pallet.current.visible = carry;
  });

  return (
    <group ref={ref} rotation={[0, heading, 0]}>
      <mesh position={[0, 0.45, 0]} castShadow>
        <boxGeometry args={[0.9, 0.6, 1.2]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.05, -0.2]} castShadow>
        <boxGeometry args={[0.8, 0.08, 0.7]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      <mesh position={[0, 0.85, 0.65]}>
        <boxGeometry args={[0.75, 1.5, 0.08]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <group ref={pallet} position={[0, 0.35, 1.15]}>
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[0.9, 0.12, 0.9]} />
          <meshStandardMaterial color="#a16207" />
        </mesh>
        <mesh position={[0, 0.35, 0]} castShadow>
          <boxGeometry args={[0.8, 0.55, 0.8]} />
          <meshStandardMaterial color="#c08a52" roughness={0.9} />
        </mesh>
      </group>
      {[-0.4, 0.4].flatMap((z) =>
        [-0.45, 0.45].map((x) => (
          <mesh key={`${x}${z}`} position={[x, 0.18, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.18, 0.18, 0.14, 10]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        )),
      )}
    </group>
  );
};

/* ================================================================== */
/* Port                                                                 */
/* ================================================================== */

const CONTAINER_SIZE: [number, number, number] = [1.1, 1, 2.6];

const Ship: React.FC = () => {
  const ref = useRef<THREE.Group>(null);
  const deck = useMemo(() => {
    const r = rng(7);
    const items: { p: [number, number, number]; c: string }[] = [];
    for (const x of [-2.4, -1.2, 0, 1.2, 2.4])
      for (let z = -8; z <= 11; z += 2.8) {
        const levels = 1 + Math.floor(r() * 2.2);
        for (let l = 0; l < levels; l++)
          items.push({ p: [x, 2.0 + l, z], c: CONTAINER_COLORS[Math.floor(r() * CONTAINER_COLORS.length)] });
      }
    return items;
  }, []);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    ref.current.position.y = -0.35 + Math.sin(t * 0.8) * 0.06;
    ref.current.rotation.z = Math.sin(t * 0.6) * 0.008;
  });

  return (
    <group ref={ref} position={[-27, -0.35, 0]}>
      <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[7, 2.2, 26]} />
        <meshStandardMaterial color="#1e3a5f" roughness={0.6} />
      </mesh>
      <mesh position={[0, -0.45, 0]}>
        <boxGeometry args={[7.05, 0.5, 26.05]} />
        <meshStandardMaterial color="#275563" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.55, 13.4]} rotation={[0, Math.PI / 4, 0]}>
        <cylinderGeometry args={[0.1, 4.9, 2.2, 4]} />
        <meshStandardMaterial color="#1e3a5f" />
      </mesh>
      <mesh position={[0, 3.3, -11.3]} castShadow>
        <boxGeometry args={[6, 3.6, 2.6]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
      </mesh>
      <mesh position={[0, 4.6, -10]}>
        <boxGeometry args={[5.6, 0.6, 0.05]} />
        <meshStandardMaterial color="#0b1220" emissive="#38bdf8" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0, 6, -11.8]}>
        <cylinderGeometry args={[0.5, 0.6, 1.8, 12]} />
        <meshStandardMaterial color="#447492" />
      </mesh>
      <Instances limit={deck.length} castShadow>
        <boxGeometry args={CONTAINER_SIZE} />
        <meshStandardMaterial roughness={0.55} />
        {deck.map((d, i) => (
          <Instance key={i} position={d.p} color={d.c} />
        ))}
      </Instances>
    </group>
  );
};

const DistantShip: React.FC = () => {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.z = 45 - ((clock.elapsedTime * 1.6) % 90);
  });
  return (
    <group ref={ref} position={[-46, -0.3, 0]} rotation={[0, Math.PI, 0]}>
      <mesh castShadow>
        <boxGeometry args={[4, 1.4, 15]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[0, 1.3, -5.5]}>
        <boxGeometry args={[3.4, 1.8, 2]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      {[-3, 0, 3].map((z, i) => (
        <mesh key={z} position={[0, 1.2, z + 1.5]}>
          <boxGeometry args={[3, 1, 2.4]} />
          <meshStandardMaterial color={CONTAINER_COLORS[i + 2]} />
        </mesh>
      ))}
    </group>
  );
};

const Crane: React.FC<{ z: number; offset: number; color: string }> = ({ z, offset, color }) => {
  const trolley = useRef<THREE.Mesh>(null);
  const cable = useRef<THREE.Mesh>(null);
  const hook = useRef<THREE.Group>(null);
  const box = useRef<THREE.Mesh>(null);
  const BOOM_Y = 8.4;
  const cColor = useMemo(() => CONTAINER_COLORS[Math.abs(Math.round(z)) % CONTAINER_COLORS.length], [z]);

  useFrame(({ clock }) => {
    const p = ((clock.elapsedTime + offset) % 9) / 9;
    const SHIP_X = -27;
    const YARD_X = -16.6;
    const HIGH = 6.4;
    const SHIP_LOW = 3.9;
    const YARD_LOW = 1.15;
    const seg = (a: number, b: number) => smooth(clamp01((p - a) / (b - a)));
    let x = YARD_X;
    let y = HIGH;
    let carry = false;
    if (p < 0.15) x = THREE.MathUtils.lerp(YARD_X, SHIP_X, seg(0, 0.15));
    else if (p < 0.3) [x, y] = [SHIP_X, THREE.MathUtils.lerp(HIGH, SHIP_LOW, seg(0.15, 0.3))];
    else if (p < 0.45) [x, y, carry] = [SHIP_X, THREE.MathUtils.lerp(SHIP_LOW, HIGH, seg(0.3, 0.45)), true];
    else if (p < 0.65) [x, carry] = [THREE.MathUtils.lerp(SHIP_X, YARD_X, seg(0.45, 0.65)), true];
    else if (p < 0.8) [y, carry] = [THREE.MathUtils.lerp(HIGH, YARD_LOW, seg(0.65, 0.8)), true];
    else if (p < 0.92) y = THREE.MathUtils.lerp(YARD_LOW, HIGH, seg(0.8, 0.92));

    if (trolley.current) trolley.current.position.x = x;
    if (hook.current) hook.current.position.set(x, y, 0);
    if (cable.current) {
      cable.current.position.set(x, (BOOM_Y + y) / 2, 0);
      cable.current.scale.y = BOOM_Y - y;
    }
    if (box.current) box.current.visible = carry;
  });

  return (
    <group position={[0, 0, z]}>
      {[-20.3, -17.9].flatMap((x) =>
        [-1.7, 1.7].map((zz) => (
          <mesh key={`${x}${zz}`} position={[x, 4.3, zz]} castShadow>
            <boxGeometry args={[0.35, 8.6, 0.35]} />
            <meshStandardMaterial color={color} roughness={0.5} />
          </mesh>
        )),
      )}
      {[-1.7, 1.7].map((zz) => (
        <mesh key={zz} position={[-23, 8.75, zz]} castShadow>
          <boxGeometry args={[19, 0.45, 0.35]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[-14.6, 8.4, 0]} castShadow>
        <boxGeometry args={[1.6, 1.6, 3.6]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh ref={trolley} position={[-20, 8.75, 0]}>
        <boxGeometry args={[1.2, 0.6, 3.6]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      <mesh ref={cable}>
        <boxGeometry args={[0.05, 1, 0.05]} />
        <meshBasicMaterial color="#94a3b8" />
      </mesh>
      <group ref={hook}>
        <mesh>
          <boxGeometry args={[1.2, 0.15, 2.7]} />
          <meshStandardMaterial color="#eab308" />
        </mesh>
        <mesh ref={box} position={[0, -0.58, 0]} castShadow>
          <boxGeometry args={CONTAINER_SIZE} />
          <meshStandardMaterial color={cColor} roughness={0.55} />
        </mesh>
      </group>
    </group>
  );
};

const Port: React.FC<{ palette: Palette }> = ({ palette }) => {
  const yard = useMemo(() => {
    const r = rng(42);
    const items: { p: [number, number, number]; c: string }[] = [];
    for (const x of [-15.2, -14]) {
      for (let z = -12; z <= 12; z += 2.9) {
        const h = 1 + Math.floor(r() * 3);
        for (let l = 0; l < h; l++)
          items.push({ p: [x, 0.5 + l, z], c: CONTAINER_COLORS[Math.floor(r() * CONTAINER_COLORS.length)] });
      }
    }
    return items;
  }, []);

  return (
    <group>
      {/* water */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-50, -0.35, 0]} receiveShadow>
        <planeGeometry args={[60, 140]} />
        <meshStandardMaterial color={palette.water} roughness={0.15} metalness={0.4} />
      </mesh>
      {/* quay edge */}
      <mesh position={[-20.2, -0.2, 0]}>
        <boxGeometry args={[0.4, 0.5, 140]} />
        <meshStandardMaterial color={palette.quay} />
      </mesh>
      {/* bollards */}
      {[-10, -5, 0, 5, 10].map((z) => (
        <mesh key={z} position={[-20.6, 0.2, z]}>
          <cylinderGeometry args={[0.15, 0.2, 0.4, 8]} />
          <meshStandardMaterial color="#facc15" />
        </mesh>
      ))}
      <Ship />
      <DistantShip />
      <Crane z={-4.5} offset={0} color={palette.trim} />
      <Crane z={4.5} offset={4.2} color={palette.trim} />
      <Instances limit={yard.length} castShadow receiveShadow>
        <boxGeometry args={CONTAINER_SIZE} />
        <meshStandardMaterial roughness={0.55} />
        {yard.map((d, i) => (
          <Instance key={i} position={d.p} color={d.c} />
        ))}
      </Instances>
    </group>
  );
};

/* ================================================================== */
/* Warehouses + customers                                               */
/* ================================================================== */

const Warehouse: React.FC<{
  palette: Palette;
  position: [number, number, number];
  facing: 1 | -1;
  label: string;
}> = ({ palette, position, facing, label }) => {
  const lights = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  useFrame(({ clock }) => {
    lights.current.forEach((m, i) => {
      if (m) m.emissiveIntensity = 0.6 + Math.max(0, Math.sin(clock.elapsedTime * 2 + i * 1.3)) * 1.6;
    });
  });
  const W = 16;
  const D = 7;
  const H = 4.6;
  const front = (D / 2) * facing;

  return (
    <group position={position}>
      <mesh position={[0, H / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[W, H, D]} />
        <meshStandardMaterial color={palette.building} roughness={0.85} />
      </mesh>
      <mesh position={[0, H + 0.12, 0]} castShadow>
        <boxGeometry args={[W + 0.3, 0.25, D + 0.3]} />
        <meshStandardMaterial color={palette.roof} roughness={0.8} />
      </mesh>
      {/* brand stripe */}
      <mesh position={[0, H - 0.4, front + 0.02 * facing]}>
        <boxGeometry args={[W, 0.22, 0.04]} />
        <meshStandardMaterial color={palette.trim} emissive={palette.trim} emissiveIntensity={0.8} />
      </mesh>
      {/* rooftop units + solar */}
      {[-5, 0, 5].map((x) => (
        <mesh key={x} position={[x, H + 0.6, -facing * 1.2]} castShadow>
          <boxGeometry args={[1.4, 0.8, 1.2]} />
          <meshStandardMaterial color="#94a3b8" />
        </mesh>
      ))}
      {[-5.5, -2.5, 0.5, 3.5].map((x) => (
        <mesh key={x} position={[x, H + 0.3, facing * 1.4]} rotation={[facing * 0.25, 0, 0]}>
          <boxGeometry args={[2.6, 0.06, 1.8]} />
          <meshStandardMaterial color="#1e3a8a" metalness={0.6} roughness={0.25} />
        </mesh>
      ))}
      {/* dock doors */}
      {[-6, -2, 2, 6].map((x, i) => (
        <group key={x} position={[x, 0, front]}>
          <mesh position={[0, 1.4, 0.03 * facing]}>
            <boxGeometry args={[2.3, 2.6, 0.06]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0, 3.0, 0.08 * facing]}>
            <boxGeometry args={[0.5, 0.18, 0.08]} />
            <meshStandardMaterial
              ref={(m) => (lights.current[i] = m)}
              color={i % 2 ? "#22c55e" : "#f59e0b"}
              emissive={i % 2 ? "#22c55e" : "#f59e0b"}
            />
          </mesh>
          <mesh position={[0, 0.03, facing * 1.6]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.6, 3]} />
            <meshStandardMaterial color={palette.apron} />
          </mesh>
        </group>
      ))}
      <Tag position={[0, H + 2.2, 0]} tone="bg-sky-400">
        {label}
      </Tag>
    </group>
  );
};

const Customers: React.FC<{ palette: Palette }> = ({ palette }) => {
  const blocks = useMemo(() => {
    const r = rng(11);
    const list: { p: [number, number, number]; s: [number, number, number]; c: string; store: boolean }[] = [];
    for (let x = 33; x <= 44; x += 5.5)
      for (let z = -13; z <= 13; z += 5.2) {
        const store = r() > 0.55;
        const h = store ? 2.2 + r() * 1.2 : 1.8 + r() * 0.8;
        list.push({
          p: [x + (r() - 0.5), h / 2, z + (r() - 0.5)],
          s: [store ? 3.6 : 2.8, h, store ? 3.4 : 2.8],
          c: palette.house[Math.floor(r() * palette.house.length)],
          store,
        });
      }
    return list;
  }, [palette]);

  const towers = useMemo(() => {
    const r = rng(99);
    return Array.from({ length: 14 }, (_, i) => {
      const h = 6 + r() * 16;
      return { p: [50 + (i % 3) * 5 + r() * 2, h / 2, -24 + Math.floor(i / 3) * 10 + r() * 3] as [number, number, number], h };
    });
  }, []);

  const trees = useMemo(() => {
    const r = rng(5);
    return Array.from({ length: 26 }, () => [30.5 + r() * 16, 0, -18 + r() * 36] as [number, number, number]);
  }, []);

  return (
    <group>
      {blocks.map((b, i) => (
        <group key={i} position={b.p}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={b.s} />
            <meshStandardMaterial color={b.c} roughness={0.85} />
          </mesh>
          {b.store ? (
            <mesh position={[-b.s[0] / 2 - 0.25, -b.s[1] / 2 + 1.3, 0]}>
              <boxGeometry args={[0.5, 0.12, b.s[2] * 0.85]} />
              <meshStandardMaterial color={CONTAINER_COLORS[i % CONTAINER_COLORS.length]} />
            </mesh>
          ) : (
            <mesh position={[0, b.s[1] / 2 + 0.6, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
              <coneGeometry args={[2.2, 1.2, 4]} />
              <meshStandardMaterial color={palette.roofHouse} roughness={0.8} />
            </mesh>
          )}
          <mesh position={[-b.s[0] / 2 - 0.01, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[b.s[2] * 0.6, b.s[1] * 0.35]} />
            <meshStandardMaterial
              color={palette.window}
              emissive={palette.window}
              emissiveIntensity={palette.windowEmissive}
            />
          </mesh>
        </group>
      ))}
      {towers.map((t, i) => (
        <group key={`t${i}`} position={t.p}>
          <mesh castShadow>
            <boxGeometry args={[3.4, t.h, 3.4]} />
            <meshStandardMaterial color={palette.tower} roughness={0.7} />
          </mesh>
          {Array.from({ length: Math.floor(t.h / 2.2) }, (_, k) => (
            <mesh key={k} position={[-1.71, -t.h / 2 + 1.4 + k * 2.2, 0]} rotation={[0, -Math.PI / 2, 0]}>
              <planeGeometry args={[2.6, 0.45]} />
              <meshStandardMaterial
                color={palette.window}
                emissive={palette.window}
                emissiveIntensity={palette.windowEmissive * (k % 3 === 0 ? 0.3 : 1)}
              />
            </mesh>
          ))}
        </group>
      ))}
      <Instances limit={trees.length} castShadow>
        <coneGeometry args={[0.7, 1.8, 7]} />
        <meshStandardMaterial color={palette.tree} roughness={0.9} />
        {trees.map((p, i) => (
          <Instance key={i} position={[p[0], 1.1, p[2]]} />
        ))}
      </Instances>
      <Tag position={[38.5, 6, 0]} tone="bg-teal-400">
        Last mile · deliveries live
      </Tag>
    </group>
  );
};

/* ================================================================== */
/* Security layer                                                       */
/* ================================================================== */

const shieldVertex = /* glsl */ `
  varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vY;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vY = wp.y;
    vec4 mv = viewMatrix * wp;
    vV = normalize(-mv.xyz);
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;
const shieldFragment = /* glsl */ `
  uniform float uTime; uniform float uIntensity; uniform float uRadius;
  uniform vec3 uA; uniform vec3 uB; uniform vec3 uScan;
  varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vY;
  void main() {
    float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
    float scanY = mod(uTime * 3.0, uRadius + 6.0) - 3.0;
    float band = 1.0 - smoothstep(0.0, 0.9, abs(vY - scanY));
    float gx = abs(fract(vUv.x * 48.0) - 0.5);
    float gy = abs(fract(vUv.y * 12.0) - 0.5);
    float grid = max(smoothstep(0.46, 0.5, gx), smoothstep(0.44, 0.5, gy));
    vec3 col = mix(uA, uB, clamp(vY / uRadius, 0.0, 1.0));
    col = mix(col, uScan, band);
    float a = (fres * 0.5 + band * 0.32 + grid * 0.1) * uIntensity;
    gl_FragColor = vec4(col, a);
  }
`;

const ShieldDome: React.FC<{ boost: boolean }> = ({ boost }) => {
  const R = 19;
  const mat = useRef<THREE.ShaderMaterial>(null);
  const ring = useRef<THREE.MeshBasicMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uRadius: { value: R },
      uA: { value: new THREE.Color("#147b72") },
      uB: { value: new THREE.Color("#397b9a") },
      uScan: { value: new THREE.Color("#3b82f6") },
    }),
    [],
  );
  useFrame(({ clock }, dt) => {
    if (mat.current) {
      mat.current.uniforms.uTime.value = clock.elapsedTime;
      const u = mat.current.uniforms.uIntensity;
      u.value = THREE.MathUtils.damp(u.value, boost ? 1.9 : 0.9, 3, dt);
    }
    if (ring.current) ring.current.opacity = 0.35 + Math.sin(clock.elapsedTime * 2) * 0.2;
  });
  return (
    <group position={[6, 0, 0]}>
      <mesh>
        <sphereGeometry args={[R, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <shaderMaterial
          ref={mat}
          vertexShader={shieldVertex}
          fragmentShader={shieldFragment}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
        <ringGeometry args={[R - 0.25, R + 0.25, 128]} />
        <meshBasicMaterial ref={ring} color="#147b72" transparent opacity={0.4} />
      </mesh>
      <Tag position={[0, R + 1.5, 0]} tone="bg-teal-300">
        Secure zone · AES‑256 · tenant‑isolated
      </Tag>
    </group>
  );
};

const ScanGate: React.FC<{
  gate: (typeof GATES)[number];
  positions: React.MutableRefObject<THREE.Vector3[]>;
  onEvent: React.MutableRefObject<(e: Omit<SimEvent, "id">) => void>;
}> = ({ gate, positions, onEvent }) => {
  const laser = useRef<THREE.MeshBasicMaterial>(null);
  const beam = useRef<THREE.Mesh>(null);
  const inside = useRef<Set<number>>(new Set());
  const flash = useRef(0);
  const green = useMemo(() => new THREE.Color("#22c55e"), []);
  const idle = useMemo(() => new THREE.Color("#147b72"), []);

  useFrame(({ clock }, dt) => {
    positions.current.forEach((p, i) => {
      const near = p.distanceTo(gate.pos) < 2.4;
      if (near && !inside.current.has(i)) {
        inside.current.add(i);
        flash.current = 1;
        onEvent.current({ kind: "gate", text: `TRK‑0${i + 1} verified`, meta: `Gate ${gate.id} · RFID + plate match` });
      } else if (!near) inside.current.delete(i);
    });
    flash.current = Math.max(0, flash.current - dt * 1.2);
    if (laser.current) {
      laser.current.color.copy(idle).lerp(green, flash.current);
      laser.current.opacity = 0.18 + flash.current * 0.4 + Math.sin(clock.elapsedTime * 6) * 0.04;
    }
    if (beam.current) beam.current.position.y = 0.4 + ((clock.elapsedTime * 1.5) % 1) * 3;
  });

  return (
    <group position={gate.pos} rotation={[0, gate.rot, 0]}>
      {[-2.3, 2.3].map((x) => (
        <mesh key={x} position={[x, 2, 0]} castShadow>
          <boxGeometry args={[0.35, 4, 0.35]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
      ))}
      <mesh position={[0, 4.1, 0]} castShadow>
        <boxGeometry args={[5, 0.4, 0.5]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[0, 4.1, 0.26]}>
        <boxGeometry args={[3, 0.18, 0.02]} />
        <meshStandardMaterial color="#147b72" emissive="#147b72" emissiveIntensity={1.2} />
      </mesh>
      <mesh position={[0, 2, 0]}>
        <planeGeometry args={[4.3, 3.9]} />
        <meshBasicMaterial ref={laser} color="#147b72" transparent opacity={0.2} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh ref={beam}>
        <boxGeometry args={[4.3, 0.05, 0.05]} />
        <meshBasicMaterial color="#96d2c0" />
      </mesh>
      <Tag position={[0, 5.4, 0]} tone="bg-emerald-400">
        Gate {gate.id} · scan verified
      </Tag>
    </group>
  );
};

const SecurityCam: React.FC<{ position: [number, number, number]; phase: number }> = ({ position, phase }) => {
  const head = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (head.current) head.current.rotation.y = phase + Math.sin(clock.elapsedTime * 0.5 + phase) * 0.9;
  });
  return (
    <group position={position}>
      <mesh position={[0, 2.5, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.1, 5, 8]} />
        <meshStandardMaterial color="#475569" />
      </mesh>
      <group ref={head} position={[0, 5, 0]}>
        <mesh>
          <boxGeometry args={[0.35, 0.35, 0.7]} />
          <meshStandardMaterial color="#e2e8f0" />
        </mesh>
        <mesh position={[0, 0, 0.36]}>
          <boxGeometry args={[0.12, 0.12, 0.02]} />
          <meshStandardMaterial color="#397b9a" emissive="#397b9a" emissiveIntensity={2} />
        </mesh>
        <mesh position={[0, -2.2, 3.2]} rotation={[-Math.PI / 2 + 0.6, 0, 0]}>
          <coneGeometry args={[2.2, 6, 24, 1, true]} />
          <meshBasicMaterial color="#147b72" transparent opacity={0.07} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
};

const PatrolDrone: React.FC = () => {
  const ref = useRef<THREE.Group>(null);
  const light = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.35;
    if (ref.current) {
      ref.current.position.set(6 + Math.cos(t) * 15, 13 + Math.sin(t * 3) * 0.6, Math.sin(t) * 15);
      ref.current.rotation.y = -t;
    }
    if (light.current) light.current.emissiveIntensity = Math.sin(clock.elapsedTime * 8) > 0 ? 3 : 0.2;
  });
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.7, 0.2, 0.7]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      {[
        [0.55, 0.55],
        [-0.55, 0.55],
        [0.55, -0.55],
        [-0.55, -0.55],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.12, z]}>
          <cylinderGeometry args={[0.3, 0.3, 0.02, 12]} />
          <meshStandardMaterial color="#94a3b8" transparent opacity={0.6} />
        </mesh>
      ))}
      <mesh position={[0, -0.15, 0]}>
        <sphereGeometry args={[0.1, 8, 8]} />
        <meshStandardMaterial ref={light} color="#397b9a" emissive="#397b9a" />
      </mesh>
    </group>
  );
};

/* ================================================================== */
/* Ground, roads, camera                                                */
/* ================================================================== */

const Ground: React.FC<{ palette: Palette }> = ({ palette }) => {
  const road = useMemo(() => ribbonGeometry(ROAD, 3.6, 400), []);
  const lanes = useMemo(() => {
    const out: { p: [number, number, number]; r: number }[] = [];
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const n = Math.floor(ROAD_LEN / 2.2);
    for (let i = 0; i < n; i++) {
      ROAD.getPointAt(i / n, p);
      ROAD.getTangentAt(i / n, t);
      out.push({ p: [p.x, 0.035, p.z], r: Math.atan2(t.x, t.z) });
    }
    return out;
  }, []);

  return (
    <group>
      <mesh position={[20, -0.5, 0]} receiveShadow>
        <boxGeometry args={[80, 1, 140]} />
        <meshStandardMaterial color={palette.ground} roughness={0.95} />
      </mesh>
      {/* port yard slab */}
      <mesh position={[-15.5, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[9, 34]} />
        <meshStandardMaterial color={palette.apron} roughness={0.9} />
      </mesh>
      {/* forklift aprons */}
      <mesh position={[20, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10, 20]} />
        <meshStandardMaterial color={palette.apron} roughness={0.9} />
      </mesh>
      <mesh geometry={road} receiveShadow>
        <meshStandardMaterial color={palette.road} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      {/* spur road to customers */}
      <mesh position={[38.5, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[19, 1.6]} />
        <meshStandardMaterial color={palette.road} roughness={0.85} />
      </mesh>
      <Instances limit={lanes.length}>
        <boxGeometry args={[0.12, 0.02, 0.9]} />
        <meshBasicMaterial color={palette.lane} />
        {lanes.map((l, i) => (
          <Instance key={i} position={l.p} rotation={[0, l.r, 0]} />
        ))}
      </Instances>
    </group>
  );
};

const CameraRig: React.FC<{ view: ViewKey }> = ({ view }) => {
  const look = useRef(new THREE.Vector3(...VIEWS.overview.target));
  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const tmpTgt = useMemo(() => new THREE.Vector3(), []);
  useFrame((state, dt) => {
    const v = VIEWS[view];
    const t = state.clock.elapsedTime;
    const drift = view === "overview" ? 4 : 1.2;
    tmpPos.set(
      v.pos[0] + Math.sin(t * 0.12) * drift + state.pointer.x * 3,
      v.pos[1] + state.pointer.y * 2,
      v.pos[2] + Math.cos(t * 0.12) * drift,
    );
    const k = 1 - Math.exp(-1.8 * Math.min(dt, 0.05));
    state.camera.position.lerp(tmpPos, k);
    look.current.lerp(tmpTgt.set(...v.target), k);
    state.camera.lookAt(look.current);
  });
  return null;
};

/* ================================================================== */
/* Scene                                                                */
/* ================================================================== */

const World: React.FC<{
  view: ViewKey;
  dark: boolean;
  onEvent: React.MutableRefObject<(e: Omit<SimEvent, "id">) => void>;
}> = ({ view, dark, onEvent }) => {
  const palette = useMemo(() => makePalette(dark), [dark]);
  const truckPositions = useRef<THREE.Vector3[]>([]);

  return (
    <>
      <color attach="background" args={[palette.bg]} />
      <fog attach="fog" args={[palette.bg, 70, 150]} />
      <hemisphereLight args={["#ffffff", palette.ground, palette.hemi]} />
      <directionalLight
        position={[30, 45, 25]}
        intensity={palette.sun}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-camera-far={150}
        shadow-bias={-0.0004}
      />
      {dark && <pointLight position={[6, 10, 0]} intensity={60} distance={40} color="#36a591" />}

      <CameraRig view={view} />
      <Ground palette={palette} />
      <Port palette={palette} />
      <Tag position={[-27, 7.5, 8]} tone="bg-amber-400">
        Berth 2 · discharging
      </Tag>

      <Warehouse palette={palette} position={[6, 0, 4.5]} facing={1} label="DC‑South · inbound" />
      <Warehouse palette={palette} position={[6, 0, -4]} facing={-1} label="DC‑North · outbound" />

      {/* trucks parked at DC‑North docks */}
      {[-6, 2].map((x, i) => (
        <Truck
          key={x}
          palette={palette}
          color={CAB_COLORS[(i + 3) % CAB_COLORS.length]}
          containerColor={CONTAINER_COLORS[i + 4]}
          position={[6 + x, 0, -10.1]}
          rotation={[0, Math.PI, 0]}
        />
      ))}
      {/* flatbeds on the forklift aprons */}
      <Truck palette={palette} color="#10b981" crates position={[23.5, 0, 5]} />
      <Truck palette={palette} color="#397b9a" crates position={[23.5, 0, -5]} rotation={[0, Math.PI, 0]} />
      {[
        [16.5, 3.5],
        [16.5, 6.5],
        [16.5, -3.5],
        [16.5, -6.5],
      ].map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          {[0, 1].map((l) => (
            <mesh key={l} position={[0, 0.35 + l * 0.65, 0]} castShadow>
              <boxGeometry args={[0.85, 0.6, 0.85]} />
              <meshStandardMaterial color="#c08a52" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
      <Forklift from={[17.6, 0, 3.5]} to={[21.9, 0, 4.2]} offset={0} />
      <Forklift from={[17.6, 0, 6.5]} to={[21.9, 0, 6]} offset={3.4} />
      <Forklift from={[17.6, 0, -5]} to={[21.9, 0, -5]} offset={1.7} />

      <TruckFleet palette={palette} positions={truckPositions} onEvent={onEvent} />
      <Customers palette={palette} />

      {/* security layer */}
      <ShieldDome boost={view === "security"} />
      {GATES.map((g) => (
        <ScanGate key={g.id} gate={g} positions={truckPositions} onEvent={onEvent} />
      ))}
      <SecurityCam position={[-8.5, 0, -12]} phase={0.6} />
      <SecurityCam position={[24.5, 0, 12]} phase={3.6} />
      <SecurityCam position={[24.5, 0, -12]} phase={2.4} />
      <PatrolDrone />
    </>
  );
};

/* ================================================================== */
/* Stage: canvas + HUD                                                  */
/* ================================================================== */

class GLBoundary extends Component<{ fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const hasWebGL = () => {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
};

const VIEW_TABS: { key: ViewKey; label: string; icon: React.ElementType }[] = [
  { key: "overview", label: "Overview", icon: Eye },
  { key: "port", label: "Port", icon: Anchor },
  { key: "warehouse", label: "Warehouses", icon: WarehouseIcon },
  { key: "lastmile", label: "Last mile", icon: Building2 },
  { key: "security", label: "Security", icon: ShieldCheck },
];

const EVENT_ICON = { load: PackageCheck, unload: PackageOpen, gate: ScanLine } as const;
const EVENT_TONE = { load: "text-sky-400", unload: "text-teal-400", gate: "text-emerald-400" } as const;

const LogisticsStage: React.FC = () => {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [view, setView] = useState<ViewKey>("overview");
  const [auto, setAuto] = useState(true);
  const [events, setEvents] = useState<SimEvent[]>([]);
  const [scans, setScans] = useState(1284);
  const [deliveries, setDeliveries] = useState(312);
  const [supported] = useState(hasWebGL);
  const reduced = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  const idRef = useRef(0);
  const onEvent = useRef<(e: Omit<SimEvent, "id">) => void>(() => {});
  onEvent.current = (e) => {
    idRef.current += 1;
    const id = idRef.current;
    setEvents((prev) => [{ ...e, id }, ...prev].slice(0, 3));
    if (e.kind === "gate") setScans((s) => s + 1);
    if (e.kind === "unload") setDeliveries((d) => d + 1);
  };

  // pause rendering when the stage is off-screen
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // auto-tour the camera until the user picks a view
  useEffect(() => {
    if (!auto || reduced) return;
    const order: ViewKey[] = ["overview", "port", "warehouse", "lastmile", "security"];
    const t = setInterval(() => setView((v) => order[(order.indexOf(v) + 1) % order.length]), 7000);
    return () => clearInterval(t);
  }, [auto, reduced]);

  const fallback = (
    <div className="flex h-full items-center justify-center p-8">
      <SupplyNetwork />
    </div>
  );

  return (
    <div ref={wrap} className="relative h-full w-full">
      {supported ? (
        <GLBoundary fallback={fallback}>
          <Canvas
            shadows
            dpr={[1, 1.75]}
            frameloop={!visible ? "never" : reduced ? "demand" : "always"}
            camera={{ position: VIEWS.overview.pos, fov: 35, near: 0.5, far: 400 }}
            gl={{ antialias: true, powerPreference: "high-performance" }}
          >
            <World view={view} dark={dark} onEvent={onEvent} />
          </Canvas>
        </GLBoundary>
      ) : (
        fallback
      )}

      {/* vignette */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse at center, transparent 55%, ${dark ? "rgba(10,10,12,0.75)" : "rgba(238,243,250,0.7)"} 100%)`,
        }}
      />

      {/* HUD — view switcher */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-wrap items-start justify-between gap-3 p-3 sm:p-5">
        <div className="pointer-events-auto flex max-w-full gap-1 overflow-x-auto rounded-full border border-white/10 bg-slate-950/60 p-1 backdrop-blur-xl">
          {VIEW_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setAuto(false);
                setView(t.key);
              }}
              className={cn(
                "relative flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                view === t.key ? "text-white" : "text-white/60 hover:text-white",
              )}
            >
              {view === t.key && (
                <motion.span
                  layoutId="view-pill"
                  className="absolute inset-0 rounded-full bg-gradient-to-r from-[hsl(172_68%_24%)] to-[hsl(160_48%_32%)]"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              )}
              <t.icon className="relative h-3.5 w-3.5" />
              <span className="relative">{t.label}</span>
            </button>
          ))}
        </div>
        <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-slate-950/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-white/80 backdrop-blur-xl sm:flex">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </span>
          Live digital twin
        </div>
      </div>

      {/* HUD — event feed */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-30 hidden w-[270px] flex-col gap-2 sm:bottom-5 sm:left-5 md:flex">
        <AnimatePresence initial={false}>
          {events.map((e) => {
            const Icon = EVENT_ICON[e.kind];
            return (
              <motion.div
                key={e.id}
                layout
                initial={{ opacity: 0, x: -20, filter: "blur(6px)" }}
                animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, x: -10, filter: "blur(6px)" }}
                transition={{ duration: 0.35 }}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/65 p-2.5 text-white shadow-xl backdrop-blur-xl"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10">
                  <Icon className={cn("h-4 w-4", EVENT_TONE[e.kind])} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{e.text}</p>
                  <p className="truncate font-mono text-[10px] text-white/60">{e.meta}</p>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* HUD — security + throughput */}
      <div className="pointer-events-none absolute bottom-3 right-3 z-30 hidden w-[230px] rounded-2xl border border-white/10 bg-slate-950/65 p-4 text-white shadow-xl backdrop-blur-xl sm:bottom-5 sm:right-5 sm:block">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-teal-700 to-emerald-700">
            <ShieldCheck className="h-4 w-4 text-white" />
          </div>
          <div>
            <p className="text-xs font-semibold">Security layer</p>
            <p className="font-mono text-[10px] text-emerald-400">● all zones protected</p>
          </div>
        </div>
        <dl className="mt-3 space-y-1.5 font-mono text-[11px]">
          <div className="flex justify-between">
            <dt className="flex items-center gap-1.5 text-white/60">
              <ScanLine className="h-3 w-3" /> Gate scans
            </dt>
            <dd className="tabular-nums">{scans.toLocaleString()}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="flex items-center gap-1.5 text-white/60">
              <TruckIcon className="h-3 w-3" /> Deliveries
            </dt>
            <dd className="tabular-nums">{deliveries.toLocaleString()}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="flex items-center gap-1.5 text-white/60">
              <Lock className="h-3 w-3" /> Encryption
            </dt>
            <dd>AES‑256</dd>
          </div>
        </dl>
      </div>
    </div>
  );
};

export default LogisticsStage;
