import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Brain, Factory, Store, Truck, Warehouse, ShoppingBag, PackageCheck, AlertTriangle, TrendingUp } from "lucide-react";

/**
 * Animated supply-chain graph: suppliers -> warehouses -> AI core -> channels.
 * Packets travel along each edge using native SVG <animateMotion>.
 */

type NodeDef = { id: string; x: number; y: number; label: string; icon: React.ElementType; core?: boolean };

const nodes: NodeDef[] = [
  { id: "sup", x: 60, y: 90, label: "Suppliers", icon: Factory },
  { id: "wh1", x: 60, y: 250, label: "WH · Mumbai", icon: Warehouse },
  { id: "wh2", x: 60, y: 410, label: "WH · Pune", icon: Warehouse },
  { id: "ai", x: 250, y: 250, label: "Intelligence", icon: Brain, core: true },
  { id: "fleet", x: 440, y: 90, label: "Fleet", icon: Truck },
  { id: "retail", x: 440, y: 250, label: "Retail", icon: Store },
  { id: "ecom", x: 440, y: 410, label: "E‑commerce", icon: ShoppingBag },
];

const edges: [string, string][] = [
  ["sup", "ai"],
  ["wh1", "ai"],
  ["wh2", "ai"],
  ["ai", "fleet"],
  ["ai", "retail"],
  ["ai", "ecom"],
];

const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

const curve = (a: NodeDef, b: NodeDef) => {
  const mx = (a.x + b.x) / 2;
  return `M ${a.x} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
};

const events = [
  { icon: PackageCheck, tone: "text-success", text: "PO‑2841 received", meta: "WH · Mumbai · 1,240 units" },
  { icon: TrendingUp, tone: "text-primary", text: "Demand spike forecast", meta: "SKU‑A19 · +38% next 7d" },
  { icon: AlertTriangle, tone: "text-warning", text: "Low stock predicted", meta: "SKU‑K07 · reorder 600" },
  { icon: Truck, tone: "text-info", text: "Shipment dispatched", meta: "SHP‑9912 · ETA 14:20" },
];

export const SupplyNetwork: React.FC = () => {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 2600);
    return () => clearInterval(t);
  }, []);
  const ev = events[tick % events.length];

  return (
    <div className="relative mx-auto w-full max-w-[520px]">
      {/* glass frame */}
      <div className="relative rounded-[28px] border border-border/60 bg-card/50 p-3 shadow-2xl shadow-primary/10 backdrop-blur-2xl">
        <div className="flex items-center justify-between px-3 pb-2 pt-1">
          <div className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-destructive/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-warning/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
          </div>
          <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success" />
            </span>
            live network
          </span>
        </div>

        <div className="relative overflow-hidden rounded-[20px] border border-border/40 bg-background/60">
          {/* dotted backdrop */}
          <div
            aria-hidden
            className="absolute inset-0 opacity-60"
            style={{
              backgroundImage: "radial-gradient(hsl(var(--muted-foreground) / 0.25) 1px, transparent 1px)",
              backgroundSize: "18px 18px",
            }}
          />
          <svg viewBox="0 0 500 500" className="relative block h-auto w-full">
            <defs>
              <linearGradient id="edge-grad" x1="0" x2="1">
                <stop offset="0%" stopColor="hsl(212 100% 55%)" stopOpacity="0.15" />
                <stop offset="50%" stopColor="hsl(24 95% 53%)" stopOpacity="0.7" />
                <stop offset="100%" stopColor="hsl(4 86% 55%)" stopOpacity="0.15" />
              </linearGradient>
              <radialGradient id="core-glow">
                <stop offset="0%" stopColor="hsl(24 95% 53%)" stopOpacity="0.55" />
                <stop offset="100%" stopColor="hsl(24 95% 53%)" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* core glow */}
            <motion.circle
              cx={250}
              cy={250}
              r={110}
              fill="url(#core-glow)"
              animate={{ scale: [1, 1.15, 1], opacity: [0.6, 1, 0.6] }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "250px 250px" }}
            />
            {/* orbit rings */}
            {[70, 95].map((r, i) => (
              <motion.circle
                key={r}
                cx={250}
                cy={250}
                r={r}
                fill="none"
                stroke="hsl(var(--primary))"
                strokeOpacity={0.25}
                strokeDasharray="2 8"
                animate={{ rotate: i ? -360 : 360 }}
                transition={{ duration: 40 + i * 20, repeat: Infinity, ease: "linear" }}
                style={{ transformOrigin: "250px 250px" }}
              />
            ))}

            {/* edges + packets */}
            {edges.map(([from, to], i) => {
              const d = curve(byId[from], byId[to]);
              return (
                <g key={`${from}-${to}`}>
                  <motion.path
                    d={d}
                    fill="none"
                    stroke="url(#edge-grad)"
                    strokeWidth={1.6}
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 1.4, delay: 0.6 + i * 0.12, ease: "easeInOut" }}
                  />
                  {[0, 1].map((k) => (
                    <circle key={k} r={3} fill={k ? "hsl(4 86% 55%)" : "hsl(27 96% 61%)"}>
                      <animateMotion
                        dur={`${2.6 + (i % 3) * 0.5}s`}
                        begin={`${1.6 + i * 0.25 + k * 1.3}s`}
                        repeatCount="indefinite"
                        path={d}
                      />
                      <animate
                        attributeName="opacity"
                        values="0;1;1;0"
                        dur={`${2.6 + (i % 3) * 0.5}s`}
                        begin={`${1.6 + i * 0.25 + k * 1.3}s`}
                        repeatCount="indefinite"
                      />
                    </circle>
                  ))}
                </g>
              );
            })}

            {/* nodes */}
            {nodes.map((n, i) => {
              const Icon = n.icon;
              const size = n.core ? 64 : 46;
              return (
                <motion.g
                  key={n.id}
                  initial={{ opacity: 0, scale: 0.4 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: "spring", stiffness: 220, damping: 18, delay: 0.2 + i * 0.08 }}
                  style={{ transformOrigin: `${n.x}px ${n.y}px` }}
                >
                  <rect
                    x={n.x - size / 2}
                    y={n.y - size / 2}
                    width={size}
                    height={size}
                    rx={n.core ? 20 : 14}
                    className={n.core ? "fill-primary" : "fill-card stroke-border"}
                    strokeWidth={1}
                  />
                  <foreignObject x={n.x - 12} y={n.y - 12} width={24} height={24}>
                    <Icon
                      className={n.core ? "h-6 w-6 text-primary-foreground" : "h-6 w-6 text-foreground/80"}
                      strokeWidth={1.75}
                    />
                  </foreignObject>
                  <text
                    x={n.x}
                    y={n.y + size / 2 + 16}
                    textAnchor="middle"
                    className="fill-muted-foreground font-mono"
                    style={{ fontSize: 10, letterSpacing: "0.06em" }}
                  >
                    {n.label}
                  </text>
                </motion.g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* floating event toast */}
      <div className="absolute -bottom-6 -left-4 w-[250px] sm:-left-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={tick % events.length}
            initial={{ opacity: 0, y: 14, scale: 0.96, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -10, scale: 0.98, filter: "blur(6px)" }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card/80 p-3 shadow-xl backdrop-blur-xl"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted">
              <ev.icon className={`h-4 w-4 ${ev.tone}`} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{ev.text}</p>
              <p className="truncate font-mono text-[11px] text-muted-foreground">{ev.meta}</p>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* floating KPI chip */}
      <motion.div
        className="absolute -right-3 -top-5 rounded-2xl border border-border/60 bg-card/80 px-4 py-3 shadow-xl backdrop-blur-xl sm:-right-8"
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
      >
        <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Fill rate</p>
        <p className="text-xl font-bold text-foreground">
          98.6<span className="text-sm text-success">%</span>
        </p>
      </motion.div>
    </div>
  );
};

export default SupplyNetwork;
