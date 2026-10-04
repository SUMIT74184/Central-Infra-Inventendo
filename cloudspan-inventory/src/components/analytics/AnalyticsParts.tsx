import React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type Period = "7d" | "30d" | "90d" | "1y";

export const PERIOD_DAYS: Record<Period, number> = { "7d": 7, "30d": 30, "90d": 90, "1y": 365 };

export const PERIOD_LABEL: Record<Period, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  "1y": "Last year",
};

export const PeriodSelect: React.FC<{ value: Period; onChange: (p: Period) => void }> = ({ value, onChange }) => (
  <Select value={value} onValueChange={(v) => onChange(v as Period)}>
    <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
    <SelectContent>
      {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
        <SelectItem key={p} value={p}>{PERIOD_LABEL[p]}</SelectItem>
      ))}
    </SelectContent>
  </Select>
);

export interface Kpi {
  label: string;
  value: string;
  change: string;
  direction: "up" | "down" | "flat";
  /** Whether the change is favourable — drives the colour independently of the arrow. */
  good: boolean;
  icon: React.ComponentType<{ className?: string }>;
}

export const KpiCard: React.FC<{ kpi: Kpi }> = ({ kpi }) => {
  const Icon = kpi.icon;
  const Arrow = kpi.direction === "up" ? ArrowUpRight : kpi.direction === "down" ? ArrowDownRight : Minus;
  const tone = kpi.direction === "flat" ? "text-muted-foreground" : kpi.good ? "text-success" : "text-destructive";
  return (
    <div className="metric-card">
      <div className="flex items-center justify-between mb-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent">
          <Icon className="h-4 w-4 text-accent-foreground" />
        </div>
        <span className={`flex items-center gap-0.5 text-xs font-medium ${tone}`}>
          <Arrow className="h-3 w-3" />
          {kpi.change}
        </span>
      </div>
      <div className="text-xl font-bold text-foreground">{kpi.value}</div>
      <div className="text-xs text-muted-foreground">{kpi.label}</div>
    </div>
  );
};

export const ChartCard: React.FC<{ title: string; icon: React.ComponentType<{ className?: string }>; className?: string; children: React.ReactNode }> = ({ title, icon: Icon, className = "", children }) => (
  <div className={`bg-card rounded-lg border shadow-card p-5 ${className}`}>
    <h3 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
      <Icon className="h-4 w-4 text-muted-foreground" /> {title}
    </h3>
    {children}
  </div>
);

export const EmptyChart: React.FC<{ message: string; height?: number }> = ({ message, height = 240 }) => (
  <div className="flex items-center justify-center text-sm text-muted-foreground border border-dashed rounded-lg" style={{ height }}>
    {message}
  </div>
);

// Shared chart styling (matches the existing dashboard charts)
export const CHART = {
  grid: "hsl(215, 20%, 20%)",
  tick: { fontSize: 12, fill: "hsl(215, 15%, 55%)" },
  tooltip: { backgroundColor: "hsl(215, 28%, 14%)", border: "1px solid hsl(215, 20%, 25%)", borderRadius: "8px", color: "#fff" },
  primary: "hsl(212, 100%, 47%)",
  success: "hsl(142, 71%, 45%)",
  warning: "hsl(38, 92%, 50%)",
  danger: "hsl(0, 72%, 51%)",
  series: ["hsl(212, 100%, 47%)", "hsl(142, 71%, 45%)", "hsl(38, 92%, 50%)", "hsl(270, 60%, 60%)", "hsl(0, 72%, 51%)", "hsl(190, 80%, 45%)", "hsl(215, 15%, 55%)"],
};

/** Percentage change as a short label; "new" when there was nothing before. */
export const pctChange = (before: number, after: number) => {
  if (before === 0) return after === 0 ? "0%" : "new";
  const pct = ((after - before) / before) * 100;
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
};

export const direction = (delta: number): Kpi["direction"] => (delta > 0 ? "up" : delta < 0 ? "down" : "flat");

export const money = (n: number) => `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
