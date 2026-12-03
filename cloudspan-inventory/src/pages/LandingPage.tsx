import { ModeToggle } from "@/components/ModeToggle";
import React, { Suspense, lazy, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  MotionConfig,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { Button } from "@/components/ui/button";
import {
  Package,
  Warehouse,
  Shield,
  Globe,
  BarChart3,
  CheckCircle2,
  ArrowRight,
  Server,
  Lock,
  Layers,
  CreditCard,
  Brain,
  Truck,
  Smartphone,
  ScanLine,
  Boxes,
  Route,
  Bot,
  Database,
} from "lucide-react";
import AIChatWidget from "@/components/AIChatWidget";
import {
  CountUp,
  Eyebrow,
  Magnetic,
  Reveal,
  SplitWords,
  SpotlightCard,
  staggerChild,
  staggerParent,
} from "@/components/landing/motion-kit";
import { cn } from "@/lib/utils";

/* ================================================================== */
/* Data                                                                 */
/* ================================================================== */

const marqueeItems = [
  { icon: Bot, label: "Agentic Service" },
  { icon: Package, label: "Inventory" },
  { icon: Boxes, label: "Orders" },
  { icon: Warehouse, label: "Warehouses" },
  { icon: Route, label: "Movements" },
  { icon: Layers, label: "Multi‑Tenant" },
  { icon: CreditCard, label: "SaaS Billing" },
  { icon: Brain, label: "Demand Forecasting" },
  { icon: Truck, label: "Live Tracking" },
  { icon: ScanLine, label: "Barcode & QR" },
];

const stats = [
  { to: 100, suffix: "M+", label: "Users supported" },
  { to: 99.99, decimals: 2, suffix: "%", label: "Uptime SLA" },
  { to: 50, prefix: "<", suffix: "ms", label: "Avg response" },
  { to: 12, suffix: "M+", label: "SKUs managed" },
];

const steps = [
  { icon: ScanLine, title: "Receive", desc: "Scan inbound goods against purchase orders. Batches, lots and expiry are captured automatically." },
  { icon: Warehouse, title: "Store", desc: "Put away by zone, rack and bin, with FIFO/FEFO rules and live capacity tracking." },
  { icon: Boxes, title: "Fulfil", desc: "Orders route to the best warehouse. Pick, pack and dispatch with a full audit trail." },
  { icon: Truck, title: "Deliver", desc: "Track shipments on a live map, with ETAs and proof of delivery." },
  { icon: Brain, title: "Predict", desc: "AI agents forecast demand, flag anomalies and recommend reorders. You approve, they act." },
];

const useCases = [
  { icon: Globe, title: "E‑Commerce", desc: "Sync inventory across storefronts and marketplaces in real time." },
  { icon: Layers, title: "Manufacturing", desc: "Raw-material tracking, BOMs and production-order integration." },
  { icon: Server, title: "3PL & Logistics", desc: "Multi-client warehousing with tenant-isolated operations and billing." },
  { icon: BarChart3, title: "Retail Chains", desc: "Cross-store visibility, inter-store transfers and demand forecasting." },
];

const currencyRates: Record<string, { symbol: string; rate: number; label: string }> = {
  USD: { symbol: "$", rate: 1, label: "USD ($)" },
  EUR: { symbol: "€", rate: 0.92, label: "EUR (€)" },
  GBP: { symbol: "£", rate: 0.79, label: "GBP (£)" },
  INR: { symbol: "₹", rate: 83.5, label: "INR (₹)" },
  JPY: { symbol: "¥", rate: 149.5, label: "JPY (¥)" },
  AUD: { symbol: "A$", rate: 1.53, label: "AUD (A$)" },
  CAD: { symbol: "C$", rate: 1.36, label: "CAD (C$)" },
  SGD: { symbol: "S$", rate: 1.34, label: "SGD (S$)" },
  AED: { symbol: "د.إ", rate: 3.67, label: "AED (د.إ)" },
  BRL: { symbol: "R$", rate: 4.97, label: "BRL (R$)" },
};

const basePlans = [
  {
    name: "Tenant",
    basePrice: 49,
    desc: "For teams managing inventory operations",
    features: ["Up to 10,000 SKUs", "2 Warehouses", "5 Team Members", "Email Support", "Basic Analytics", "Order Management", "Movement Tracking"],
    cta: "Start Free Trial",
    highlighted: false,
  },
  {
    name: "Admin",
    basePrice: 299,
    desc: "Full admin panel with tenant oversight & analytics",
    features: ["Up to 1M SKUs", "Unlimited Warehouses", "50 Team Members", "Priority Support", "Advanced Analytics Dashboard", "API Access & Integrations", "Multi-Tenant Management", "Alert Service & Rules Engine", "AI Inventory Agents"],
    cta: "Start Free Trial",
    highlighted: true,
  },
  {
    name: "Enterprise",
    basePrice: 0,
    desc: "Super Admin control with platform-wide governance",
    features: ["Unlimited Everything", "Super Admin Dashboard", "Platform Telemetry & Monitoring", "24/7 Dedicated Support", "Custom SLA & Uptime Guarantee", "On-Premise / Private Cloud", "SSO, SAML & RBAC", "Agent Fleet Management", "White-Label Options"],
    cta: "Contact Sales",
    highlighted: false,
  },
];

const formatPrice = (basePrice: number, currency: string): string => {
  if (basePrice === 0) return "Custom";
  const { symbol, rate } = currencyRates[currency];
  return `${symbol}${Math.round(basePrice * rate).toLocaleString()}`;
};

/* ================================================================== */
/* Decorative backgrounds                                               */
/* ================================================================== */

const Aurora: React.FC<{ className?: string }> = ({ className }) => (
  <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
    <div className="absolute -left-[10%] -top-[20%] h-[60vmax] w-[60vmax] rounded-full bg-[hsl(212_100%_55%/0.22)] blur-[120px] dark:bg-[hsl(212_100%_55%/0.1)] animate-aurora" />
    <div className="absolute -right-[15%] top-[5%] h-[50vmax] w-[50vmax] rounded-full bg-[hsl(172_68%_24%/0.18)] blur-[120px] dark:bg-[hsl(172_68%_24%/0.16)] animate-aurora [animation-delay:-6s]" />
    <div className="absolute bottom-[-30%] left-[30%] h-[45vmax] w-[45vmax] rounded-full bg-[hsl(160_48%_32%/0.14)] blur-[120px] animate-aurora [animation-delay:-12s]" />
  </div>
);

const GridMask: React.FC = () => (
  <div
    aria-hidden
    className="pointer-events-none absolute inset-0"
    style={{
      backgroundImage:
        "linear-gradient(hsl(var(--foreground) / 0.05) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--foreground) / 0.05) 1px, transparent 1px)",
      backgroundSize: "64px 64px",
      maskImage: "radial-gradient(ellipse 70% 60% at 50% 30%, black 30%, transparent 75%)",
      WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 30%, black 30%, transparent 75%)",
    }}
  />
);

const accentText =
  "text-primary";

/* ================================================================== */
/* Navigation                                                           */
/* ================================================================== */

const Nav: React.FC = () => {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (v) => setScrolled(v > 24));

  const links = [
    { href: "#platform", label: "Platform" },
    { href: "#how", label: "How it works" },
    { href: "/pricing", label: "Pricing" },
  ];

  return (
    <div className="fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-3">
      <motion.nav
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          "flex w-full items-center justify-between rounded-2xl border px-3 py-2 transition-all duration-500",
          scrolled
            ? "max-w-5xl border-border/60 bg-background/70 shadow-lg shadow-black/5 backdrop-blur-2xl"
            : "max-w-7xl border-transparent bg-transparent",
        )}
      >
        <Link to="/" className="flex items-center gap-2.5 pl-1">
          <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[hsl(172_68%_24%)] to-[hsl(160_48%_32%)] shadow-lg shadow-primary/30">
            <Package className="h-4 w-4 text-white" />
          </div>
          <span className="text-[15px] font-bold tracking-tight text-foreground">InventoryOS</span>
        </Link>

        <div className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {l.label}
            </a>
          ))}
          <Link to="/about" className="rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            About
          </Link>
          <Link to="/contact" className="rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            Contact
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <ModeToggle />
            <Link to="/login" className="hidden sm:block">
            <Button variant="ghost" size="sm" className="rounded-full">Sign in</Button>
          </Link>
          <Link to="/signup">
            <Button size="sm" className="group rounded-full px-4 shadow-lg shadow-primary/25">
              Get started
              <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Button>
          </Link>
        </div>
      </motion.nav>
    </div>
  );
};

/* ================================================================== */
/* Hero                                                                 */
/* ================================================================== */

const LogisticsStage = lazy(() => import("@/components/landing/LogisticsScene"));

const StageSkeleton: React.FC = () => (
  <div className="flex h-full w-full items-center justify-center">
    <div className="flex flex-col items-center gap-3">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
      <span className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Loading logistics map…</span>
    </div>
  </div>
);

const Hero: React.FC = () => {
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const copyY = useTransform(scrollYProgress, [0, 1], [0, 80]);
  const fade = useTransform(scrollYProgress, [0, 0.5], [1, 0]);

  // stage tilts up into place as it scrolls into view
  const { scrollYProgress: stageIn } = useScroll({ target: stageRef, offset: ["start end", "start 35%"] });
  const tilt = useTransform(stageIn, [0, 1], [18, 0]);
  const scale = useTransform(stageIn, [0, 1], [0.9, 1]);

  return (
    <section ref={ref} className="relative overflow-hidden pb-20 pt-32 lg:pb-28 lg:pt-40">
      <GridMask />

      <div className="container relative mx-auto grid gap-10 px-5 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:gap-8 lg:px-8">
        <motion.div style={{ y: copyY, opacity: fade }} className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-primary">Supply chain operations</p>

          <h1 className="mt-5 text-[2.75rem] font-medium leading-[1.02] tracking-[-0.04em] text-foreground sm:text-6xl lg:text-[clamp(3rem,4.7vw,5rem)]">
            <SplitWords text="From port" delay={0.15} />
            <br />
            <SplitWords text="to doorstep." delay={0.4} wordClassName={accentText} />
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 16, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.8, delay: 0.8 }}
            className="mt-6 max-w-md text-lg leading-relaxed text-muted-foreground"
          >
            Track shipments, check warehouse stock and verify gate scans from one live map.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 1 }}
            className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <Magnetic>
              <Link to="/signup">
                <Button
                  size="lg"
                  className="group relative h-12 overflow-hidden rounded-full px-7 text-sm font-semibold shadow-xl shadow-primary/30"
                >
                  <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                  Start free trial
                  <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Button>
              </Link>
            </Magnetic>
            <a href="#how">
              <Button size="lg" variant="ghost" className="h-12 rounded-full px-6 text-sm font-semibold">
                See how it works
              </Button>
            </a>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 1.2 }}
            className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground"
          >
            {["No credit card", "14‑day free trial", "Self‑host or cloud"].map((t) => (
              <span key={t} className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-success" /> {t}
              </span>
            ))}
          </motion.div>
        </motion.div>

        {/* 3D digital twin stage */}
        <div ref={stageRef} className="min-w-0 [perspective:1600px]">
          <motion.div
            style={{ rotateX: tilt, scale }}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.1, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="relative mx-auto max-w-7xl origin-top"
          >
            <div
              aria-hidden
              className="absolute -inset-px rounded-xl bg-gradient-to-b from-primary/50 via-[hsl(172_68%_24%/0.3)] to-transparent"
            />
            <div className="relative h-[520px] overflow-hidden rounded-xl border border-border/60 bg-card shadow-sm sm:h-[600px] lg:h-[560px]">
              <Suspense fallback={<StageSkeleton />}>
                <LogisticsStage />
              </Suspense>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

/* ================================================================== */
/* Marquee                                                              */
/* ================================================================== */

const Marquee: React.FC = () => (
  <section className="relative border-y border-border/50 bg-card/30 py-6 backdrop-blur">
    <div
      className="flex overflow-hidden"
      style={{
        maskImage: "linear-gradient(90deg, transparent, black 12%, black 88%, transparent)",
        WebkitMaskImage: "linear-gradient(90deg, transparent, black 12%, black 88%, transparent)",
      }}
    >
      {[0, 1].map((k) => (
        <div key={k} aria-hidden={k === 1} className="flex shrink-0 animate-marquee items-center gap-10 pr-10">
          {marqueeItems.map((m) => (
            <span key={m.label} className="flex items-center gap-2.5 whitespace-nowrap text-sm font-medium text-muted-foreground">
              <m.icon className="h-4 w-4 text-primary/80" />
              {m.label}
              <span className="ml-8 h-1 w-1 rounded-full bg-border" />
            </span>
          ))}
        </div>
      ))}
    </div>
  </section>
);

/* ================================================================== */
/* Stats                                                                */
/* ================================================================== */

const Stats: React.FC = () => (
  <section className="py-20">
    <div className="container mx-auto px-4 lg:px-8">
      <motion.div
        variants={staggerParent}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-80px" }}
        className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-border/60 bg-border/60 lg:grid-cols-4"
      >
        {stats.map((s) => (
          <motion.div key={s.label} variants={staggerChild} className="bg-background p-8 lg:p-10">
            <div className="text-4xl font-bold tracking-tight text-foreground lg:text-5xl">
              <CountUp to={s.to} decimals={s.decimals} prefix={s.prefix} suffix={s.suffix} />
            </div>
            <p className="mt-2 font-mono text-xs uppercase tracking-wider text-muted-foreground">{s.label}</p>
          </motion.div>
        ))}
      </motion.div>
    </div>
  </section>
);

/* ================================================================== */
/* Platform bento                                                       */
/* ================================================================== */

const ForecastViz: React.FC = () => {
  const bars = [32, 44, 38, 56, 48, 64, 58, 72, 66, 84, 78, 92];
  return (
    <div className="relative mt-8 flex h-36 items-end gap-1.5">
      {bars.map((h, i) => (
        <motion.div
          key={i}
          className={cn(
            "flex-1 rounded-t-md",
            i >= 9 ? "bg-gradient-to-t from-[hsl(172_68%_24%/0.35)] to-[hsl(172_68%_24%)]" : "bg-gradient-to-t from-primary/20 to-primary/70",
          )}
          initial={{ height: 0 }}
          whileInView={{ height: `${h}%` }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
        />
      ))}
      <div className="absolute right-0 top-0 rounded-full border border-[hsl(172_68%_24%/0.4)] bg-[hsl(172_68%_24%/0.1)] px-2.5 py-1 font-mono text-[10px] text-[hsl(172_68%_24%)]">
        forecast →
      </div>
    </div>
  );
};

const RouteViz: React.FC = () => (
  <svg viewBox="0 0 300 110" className="mt-6 h-28 w-full">
    <motion.path
      d="M10 90 C 70 90, 80 20, 150 30 S 240 95, 290 20"
      fill="none"
      stroke="hsl(var(--primary))"
      strokeWidth="2"
      strokeDasharray="4 6"
      initial={{ pathLength: 0 }}
      whileInView={{ pathLength: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 1.8, ease: "easeInOut" }}
    />
    <circle r="5" fill="hsl(160 48% 32%)">
      <animateMotion dur="4s" repeatCount="indefinite" path="M10 90 C 70 90, 80 20, 150 30 S 240 95, 290 20" />
    </circle>
    <circle cx="10" cy="90" r="4" className="fill-foreground" />
    <circle cx="290" cy="20" r="4" className="fill-success" />
  </svg>
);

const StockViz: React.FC = () => (
  <div className="mt-6 space-y-3">
    {[
      { sku: "SKU‑A19", pct: 82, tone: "bg-success" },
      { sku: "SKU‑K07", pct: 18, tone: "bg-warning" },
      { sku: "SKU‑M33", pct: 56, tone: "bg-primary" },
    ].map((r, i) => (
      <div key={r.sku} className="flex items-center gap-3">
        <span className="w-16 font-mono text-[11px] text-muted-foreground">{r.sku}</span>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
          <motion.div
            className={cn("h-full rounded-full", r.tone)}
            initial={{ width: 0 }}
            whileInView={{ width: `${r.pct}%` }}
            viewport={{ once: true }}
            transition={{ duration: 1.2, delay: 0.2 + i * 0.15, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
      </div>
    ))}
  </div>
);

const ModuleHead: React.FC<{ icon: React.ElementType; tag: string; title: string; desc: string; soon?: boolean }> = ({
  icon: Icon,
  tag,
  title,
  desc,
  soon,
}) => (
  <>
    <div className="flex items-center justify-between">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-border/60 bg-background/70 shadow-sm">
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        {soon ? "coming soon" : tag}
      </span>
    </div>
    <h3 className="mt-6 text-xl font-semibold tracking-tight text-foreground">{title}</h3>
    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{desc}</p>
  </>
);

const Platform: React.FC = () => (
  <section id="platform" className="relative py-24 lg:py-32">
    <div className="container mx-auto px-4 lg:px-8">
      <Reveal className="mx-auto max-w-3xl text-center">
        <Eyebrow>The platform</Eyebrow>
        <h2 className="mt-5 text-4xl font-bold tracking-[-0.03em] text-foreground lg:text-6xl">
          One platform. <span className={accentText}>Every link in the chain.</span>
        </h2>
        <p className="mt-5 text-lg text-muted-foreground">
          Use one module or all of them. They run on the same event backbone, so every
          stock movement, order and shipment shows up everywhere in real time.
        </p>
      </Reveal>

      <motion.div
        variants={staggerParent}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-60px" }}
        className="mt-16 grid grid-cols-1 gap-4 md:grid-cols-6"
      >
        <motion.div variants={staggerChild} className="md:col-span-4">
          <SpotlightCard className="h-full p-8">
            <ModuleHead
              icon={Brain}
              tag="Intelligence"
              title="AI that sees the stockout coming"
              desc="Demand forecasting, anomaly detection and reorder recommendations. Every recommendation explains itself, and nothing changes without your approval."
            />
            <ForecastViz />
          </SpotlightCard>
        </motion.div>

        <motion.div variants={staggerChild} className="md:col-span-2">
          <SpotlightCard className="h-full p-8">
            <ModuleHead
              icon={Package}
              tag="Core"
              title="Inventory, live"
              desc="SKUs, batches, expiry and multi-location stock, with a full audit history."
            />
            <StockViz />
          </SpotlightCard>
        </motion.div>

        <motion.div variants={staggerChild} className="md:col-span-2">
          <SpotlightCard className="h-full p-8">
            <ModuleHead
              icon={Warehouse}
              tag="WMS"
              title="Warehouses that run themselves"
              desc="Zones, racks and bins. Receiving, putaway, pick‑pack and cycle counts."
            />
          </SpotlightCard>
        </motion.div>

        <motion.div variants={staggerChild} className="md:col-span-2">
          <SpotlightCard className="h-full p-8">
            <ModuleHead
              icon={Truck}
              tag="Logistics"
              title="Every shipment on the map"
              desc="Dispatch, live tracking and delivery ETAs."
            />
            <RouteViz />
          </SpotlightCard>
        </motion.div>

        <motion.div variants={staggerChild} className="md:col-span-2">
          <SpotlightCard className="h-full p-8">
            <ModuleHead
              icon={Smartphone}
              tag="Mobile"
              soon
              title="Scan from the floor"
              desc="A mobile-first app for warehouse staff: barcode scanning, receiving and stock counts."
            />
          </SpotlightCard>
        </motion.div>

        <motion.div variants={staggerChild} className="md:col-span-3">
          <SpotlightCard className="h-full p-8">
            <ModuleHead
              icon={Layers}
              tag="Tenancy"
              title="Built multi-tenant from day one"
              desc="Strict tenant isolation, role-based access and an org-wide admin panel, from a single store up to a 3PL network."
            />
          </SpotlightCard>
        </motion.div>

        <motion.div variants={staggerChild} className="md:col-span-3">
          <SpotlightCard className="h-full p-8">
            <ModuleHead
              icon={CreditCard}
              tag="Billing"
              title="Usage-based billing, built in"
              desc="Subscription tiers, invoicing and revenue analytics, with no extra billing tools to wire up."
            />
          </SpotlightCard>
        </motion.div>
      </motion.div>
    </div>
  </section>
);

/* ================================================================== */
/* How it works — line draws as you scroll                              */
/* ================================================================== */

const HowItWorks: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 75%", "end 55%"] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });

  return (
    <section id="how" className="relative overflow-hidden bg-muted/30 py-24 lg:py-32">
      <GridMask />
      <div className="container relative mx-auto px-4 lg:px-8">
        <Reveal className="mx-auto max-w-3xl text-center">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-5 text-4xl font-bold tracking-[-0.03em] text-foreground lg:text-6xl">
            From dock to doorstep, one continuous flow.
          </h2>
        </Reveal>

        <div ref={ref} className="relative mx-auto mt-20 max-w-3xl">
          {/* track */}
          <div className="absolute bottom-0 left-[27px] top-0 w-px bg-border" />
          <motion.div
            className="absolute left-[27px] top-0 w-px origin-top bg-gradient-to-b from-[hsl(212_100%_55%)] via-[hsl(172_68%_24%)] to-[hsl(160_48%_32%)]"
            style={{ scaleY: progress, height: "100%" }}
          />

          <div className="space-y-14">
            {steps.map((s, i) => (
              <Reveal key={s.title} delay={0.05} className="relative flex gap-8">
                <div className="relative z-10 flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-border/70 bg-background shadow-lg">
                  <s.icon className="h-6 w-6 text-primary" />
                </div>
                <div className="pt-1">
                  <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
                  <h3 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">{s.title}</h3>
                  <p className="mt-2 max-w-lg leading-relaxed text-muted-foreground">{s.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

/* ================================================================== */
/* Use cases + security                                                 */
/* ================================================================== */

const UseCases: React.FC = () => (
  <section className="py-24 lg:py-32">
    <div className="container mx-auto px-4 lg:px-8">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
        <Reveal className="lg:col-span-4">
          <Eyebrow>Use cases</Eyebrow>
          <h2 className="mt-5 text-4xl font-bold tracking-[-0.03em] text-foreground lg:text-5xl">
            Built for the way you move goods.
          </h2>
          <p className="mt-4 text-muted-foreground">
            Whether you run one warehouse or a hundred, the platform fits your operation.
          </p>
        </Reveal>
        <motion.div
          variants={staggerParent}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-60px" }}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8"
        >
          {useCases.map((uc) => (
            <motion.div key={uc.title} variants={staggerChild} whileHover={{ y: -4 }}>
              <SpotlightCard className="h-full p-7">
                <uc.icon className="h-6 w-6 text-primary" />
                <h3 className="mt-5 text-lg font-semibold text-foreground">{uc.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{uc.desc}</p>
              </SpotlightCard>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </div>
  </section>
);

const Security: React.FC = () => (
  <section id="security" className="relative overflow-hidden py-24 lg:py-32">
    <Aurora className="opacity-50" />
    <div className="container relative mx-auto px-4 lg:px-8">
      <Reveal className="mx-auto max-w-3xl text-center">
        <Eyebrow>Security & sovereignty</Eyebrow>
        <h2 className="mt-5 text-4xl font-bold tracking-[-0.03em] text-foreground lg:text-6xl">
          Your data. <span className={accentText}>Your infrastructure.</span>
        </h2>
        <p className="mt-5 text-lg text-muted-foreground">
          Encrypted, tenant-isolated and auditable. Run it in our cloud or on your own servers.
        </p>
      </Reveal>

      <motion.div
        variants={staggerParent}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-60px" }}
        className="mx-auto mt-16 grid max-w-6xl grid-cols-1 gap-4 md:grid-cols-4"
      >
        {[
          { icon: Lock, title: "AES‑256 + TLS 1.3", desc: "Encrypted at rest and in transit, with row-level tenant isolation." },
          { icon: Database, title: "Self‑hostable", desc: "Deploy with Docker on your own infrastructure. You keep full control." },
          { icon: Shield, title: "RBAC & SSO", desc: "Granular roles, SAML/SSO, and AI agents that respect permissions." },
          { icon: Server, title: "99.99% uptime", desc: "Event-driven, fault-tolerant services with multi-region failover." },
        ].map((c) => (
          <motion.div key={c.title} variants={staggerChild}>
            <SpotlightCard className="h-full p-7">
              <c.icon className="h-6 w-6 text-primary" />
              <h3 className="mt-5 font-semibold text-foreground">{c.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{c.desc}</p>
            </SpotlightCard>
          </motion.div>
        ))}
      </motion.div>
    </div>
  </section>
);

/* ================================================================== */
/* Pricing                                                              */
/* ================================================================== */

export const Pricing: React.FC<{ standalone?: boolean }> = ({ standalone = false }) => {
  const Heading = standalone ? "h1" : "h2";
  const [currency, setCurrency] = useState("USD");
  return (
    <section id="pricing" className="relative scroll-mt-16 border-y border-border bg-secondary/40 py-16 lg:py-20">
      <div className="container mx-auto px-4 lg:px-8">
        <Reveal className="mx-auto max-w-6xl">
          <Heading className="text-4xl font-medium tracking-tight text-foreground lg:text-6xl">Plans and pricing</Heading>
          <p className="mt-4 text-lg text-muted-foreground">Compare monthly plans by warehouse capacity, team size and reporting needs.</p>
        </Reveal>

        <Reveal delay={0.1} className="mx-auto mb-8 mt-6 flex max-w-6xl">
          <div className="flex items-center gap-2 rounded-full border border-border/60 bg-card/70 py-1 pl-4 pr-1 backdrop-blur">
            <Globe className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">Currency</span>
            <select aria-label="Currency" value={currency} onChange={(event) => setCurrency(event.target.value)} className="rounded-full bg-muted px-3 py-2 text-sm text-foreground">
              {Object.entries(currencyRates).map(([code, { label }]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
          </div>
        </Reveal>

        <motion.div
          variants={staggerParent}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-60px" }}
          className="mx-auto grid max-w-6xl grid-cols-1 items-stretch gap-5 md:grid-cols-3"
        >
          {basePlans.map((plan) => {
            const price = formatPrice(plan.basePrice, currency);
            const card = (
              <div
                className={cn(
                  "relative flex h-full flex-col rounded-xl p-6 lg:p-8",
                  plan.highlighted ? "bg-card" : "border border-border/60 bg-card/60 backdrop-blur-xl",
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">{plan.name}</span>
                  {plan.highlighted && (
                    <span className="rounded-full bg-gradient-to-r from-[hsl(172_68%_24%)] to-[hsl(160_48%_32%)] px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">
                      Most popular
                    </span>
                  )}
                </div>
                <motion.div
                  key={`${plan.name}-${currency}`}
                  initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 0.35 }}
                  className="mt-5 text-5xl font-bold tracking-tight text-foreground"
                >
                  {price}
                  {price !== "Custom" && <span className="text-base font-normal text-muted-foreground">/mo</span>}
                </motion.div>
                <p className="mt-2 text-sm text-muted-foreground">{plan.desc}</p>
                <div className="my-7 h-px bg-border/70" />
                <ul className="flex-1 space-y-3">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2.5 text-sm text-foreground">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link to={plan.basePrice === 0 ? "/contact" : "/signup"} className="mt-8">
                  <Button
                    className={cn("h-11 w-full rounded-full", plan.highlighted && "shadow-lg shadow-primary/30")}
                    variant={plan.highlighted ? "default" : "outline"}
                  >
                    {plan.cta}
                  </Button>
                </Link>
              </div>
            );

            return (
              <motion.div key={plan.name} variants={staggerChild} whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 300, damping: 22 }}>
                {plan.highlighted ? (
                  <div className="relative h-full overflow-hidden rounded-xl p-px shadow-sm">
                    {/* rotating conic border */}
                    <div
                      aria-hidden
                      className="absolute left-1/2 top-1/2 aspect-square w-[200%] -translate-x-1/2 -translate-y-1/2 animate-spin-slow"
                      style={{
                        background:
                          "conic-gradient(from 0deg, hsl(212 100% 55%), hsl(172 68% 24%), hsl(160 48% 32%), hsl(212 100% 55%))",
                      }}
                    />
                    <div className="relative h-full">{card}</div>
                  </div>
                ) : (
                  card
                )}
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
};

/* ================================================================== */
/* CTA + footer                                                         */
/* ================================================================== */

const FinalCTA: React.FC = () => (
  <section className="px-4 py-24 lg:px-8">
    <Reveal>
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[36px] border border-border/60 bg-secondary px-6 py-20 text-center lg:py-28">
        <Aurora />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(hsl(0 0% 100% / 0.05) 1px, transparent 1px), linear-gradient(90deg, hsl(0 0% 100% / 0.05) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage: "radial-gradient(ellipse 60% 70% at 50% 50%, black, transparent 80%)",
            WebkitMaskImage: "radial-gradient(ellipse 60% 70% at 50% 50%, black, transparent 80%)",
          }}
        />
        <div className="relative">
          <h2 className="mx-auto max-w-3xl text-4xl font-bold tracking-[-0.03em] text-foreground lg:text-6xl">
            Stop reacting. <span className={accentText}>Start predicting.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
            Join 2,000+ businesses using InventoryOS to reduce stockouts, automate reordering and scale warehouse operations.
          </p>
          <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
            <Magnetic>
              <Link to="/signup">
                <Button size="lg" className="group h-12 rounded-full bg-primary px-8 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
                  Start free trial
                  <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Button>
              </Link>
            </Magnetic>
            <Link to="/contact">
              <Button size="lg" variant="ghost" className="h-12 rounded-full px-7 text-sm font-semibold text-foreground hover:bg-card">
                Talk to sales
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </Reveal>
  </section>
);

const Footer: React.FC = () => (
  <footer className="border-t border-border/60 py-14">
    <div className="container mx-auto px-4 lg:px-8">
      <div className="grid grid-cols-2 gap-10 md:grid-cols-5">
        <div className="col-span-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[hsl(172_68%_24%)] to-[hsl(160_48%_32%)]">
              <Package className="h-4 w-4 text-white" />
            </div>
            <span className="font-bold text-foreground">InventoryOS</span>
          </div>
          <p className="mt-4 max-w-xs text-sm text-muted-foreground">
            The AI-powered operating system for inventory, warehouses and logistics.
          </p>
        </div>
        {[
          { title: "Product", links: [{ l: "Platform", h: "#platform" }, { l: "Pricing", to: "/pricing" }, { l: "Security", h: "#security" }] },
          { title: "Company", links: [{ l: "About", to: "/about" }, { l: "Contact", to: "/contact" }] },
          { title: "Account", links: [{ l: "Sign in", to: "/login" }, { l: "Create account", to: "/signup" }] },
        ].map((col) => (
          <div key={col.title}>
            <h4 className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">{col.title}</h4>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((x: { l: string; h?: string; to?: string }) => (
                <li key={x.l}>
                  {x.to ? (
                    <Link to={x.to} className="text-sm text-foreground/80 transition-colors hover:text-primary">{x.l}</Link>
                  ) : (
                    <a href={x.h} className="text-sm text-foreground/80 transition-colors hover:text-primary">{x.l}</a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-border/60 pt-8 text-xs text-muted-foreground sm:flex-row">
        <span>© 2026 InventoryOS. All rights reserved.</span>
        <span className="flex items-center gap-1.5 font-mono">
          <span className="h-1.5 w-1.5 rounded-full bg-success" /> All systems operational
        </span>
      </div>
    </div>
  </footer>
);

/* ================================================================== */
/* Page                                                                 */
/* ================================================================== */

const ScrollProgress: React.FC = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30 });
  return (
    <motion.div
      className="fixed inset-x-0 top-0 z-[60] h-[2px] origin-left bg-gradient-to-r from-[hsl(212_100%_55%)] via-[hsl(172_68%_24%)] to-[hsl(160_48%_32%)]"
      style={{ scaleX }}
    />
  );
};

const LandingPage: React.FC = () => (
  <MotionConfig reducedMotion="user">
    <div className="landing-page relative min-h-screen overflow-x-clip bg-background">
      <ScrollProgress />
      <Nav />
      <main>
        <Hero />
        <Marquee />
        <Stats />
        <Platform />
        <HowItWorks />
        <UseCases />
        <Security />
        <Pricing />
        <FinalCTA />
      </main>
      <Footer />
      <AIChatWidget />
    </div>
  </MotionConfig>
);

export default LandingPage;
