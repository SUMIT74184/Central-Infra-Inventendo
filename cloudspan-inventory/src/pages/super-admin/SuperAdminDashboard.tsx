import React from "react";
import { Link } from "react-router-dom";
import {
  Crown, Building2, Users, Package, ShoppingCart, Server, Activity, TrendingUp, AlertTriangle,
  Cpu, HardDrive, Database, DollarSign, RefreshCw, Shield, ScrollText, ArrowRight, Wrench,
} from "lucide-react";
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { format, formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import {
  useAuditLog, useInventoryStats, useOrderStats, usePlatformAnalytics, usePublicSettings, useSubscriptions,
  useSystemHealth, useUserStats, useWarehouseStats, formatBytes, formatDuration,
} from "@/hooks/usePlatform";
import { CHART, ChartCard, EmptyChart, Kpi, KpiCard, direction, money, pctChange } from "@/components/analytics/AnalyticsParts";

const statusDot: Record<string, string> = {
  healthy: "bg-success",
  degraded: "bg-warning",
  down: "bg-destructive",
};

const severityStyle: Record<string, string> = {
  warning: "bg-warning/10 text-warning border-warning/20",
  error: "bg-destructive/10 text-destructive border-destructive/20",
  info: "bg-info/10 text-info border-info/20",
};

const toneStyle: Record<string, { box: string; dot: string; text: string }> = {
  success: { box: "bg-success/10", dot: "bg-success", text: "text-success" },
  warning: { box: "bg-warning/10", dot: "bg-warning", text: "text-warning" },
  destructive: { box: "bg-destructive/10", dot: "bg-destructive", text: "text-destructive" },
};

const Unavailable: React.FC<{ what: string }> = ({ what }) => (
  <p className="text-sm text-muted-foreground py-6 text-center">{what} unavailable — the service may be down.</p>
);

const num = (v: unknown) => Number(v ?? 0);

const SuperAdminDashboard: React.FC = () => {
  const health = useSystemHealth();
  const analytics = usePlatformAnalytics(30);
  const users = useUserStats();
  const inventory = useInventoryStats();
  const warehouses = useWarehouseStats();
  const orders = useOrderStats();
  const subscriptions = useSubscriptions();
  const audit = useAuditLog(6);
  const settings = usePublicSettings();

  const refreshAll = () =>
    [health, analytics, users, inventory, warehouses, orders, subscriptions, audit, settings].forEach((q) => q.refetch());

  // ---- overall status
  const services = health.data?.services ?? [];
  const down = services.filter((s) => s.status === "down");
  const degraded = services.filter((s) => s.status === "degraded");
  const overall = health.isError
    ? { label: "Health check failed", tone: "destructive" }
    : down.length > 0
      ? { label: `${down.length} service${down.length > 1 ? "s" : ""} down`, tone: "destructive" }
      : degraded.length > 0
        ? { label: "Degraded performance", tone: "warning" }
        : { label: "All systems operational", tone: "success" };

  // ---- KPIs
  const kpiByLabel = Object.fromEntries((analytics.data?.kpis ?? []).map((k: any) => [k.label, k]));
  const mrrKpi = kpiByLabel["Monthly Recurring Revenue"];
  const o = orders.data;
  const kpis: Kpi[] = [
    mrrKpi
      ? { label: "MRR", value: mrrKpi.value, change: mrrKpi.change, direction: mrrKpi.direction, good: mrrKpi.good, icon: DollarSign }
      : { label: "MRR", value: "—", change: "", direction: "flat", good: true, icon: DollarSign },
    {
      label: "Organizations · Tenants",
      value: subscriptions.data ? `${subscriptions.data.length} · ${subscriptions.data.reduce((s, r) => s + r.tenants, 0)}` : "—",
      change: kpiByLabel["Active Tenants"]?.change ?? "", direction: kpiByLabel["Active Tenants"]?.direction ?? "flat", good: true, icon: Building2,
    },
    {
      label: "Users", value: users.data ? num(users.data.totalUsers).toLocaleString() : "—",
      change: users.data ? `+${users.data.newUsers7d} this week` : "", direction: users.data?.newUsers7d > 0 ? "up" : "flat", good: true, icon: Users,
    },
    {
      label: "SKUs", value: inventory.data ? num(inventory.data.totalSkus).toLocaleString() : "—",
      change: inventory.data ? `${num(inventory.data.totalUnits).toLocaleString()} units` : "", direction: "flat", good: true, icon: Package,
    },
    {
      label: "Orders (30d)", value: o ? num(o.orders30d).toLocaleString() : "—",
      change: o ? pctChange(num(o.previousOrders30d), num(o.orders30d)) : "", direction: o ? direction(num(o.orders30d) - num(o.previousOrders30d)) : "flat",
      good: o ? num(o.orders30d) >= num(o.previousOrders30d) : true, icon: ShoppingCart,
    },
    {
      label: "GMV (30d)", value: o ? money(num(o.gmv30d)) : "—",
      change: o ? pctChange(num(o.previousGmv30d), num(o.gmv30d)) : "", direction: o ? direction(num(o.gmv30d) - num(o.previousGmv30d)) : "flat",
      good: o ? num(o.gmv30d) >= num(o.previousGmv30d) : true, icon: TrendingUp,
    },
  ];

  // ---- activity chart: orders + user signups per day
  const signupsByDate = Object.fromEntries((users.data?.signupsByDay ?? []).map((p: any) => [p.date, p.signups]));
  const activity = (o?.daily ?? []).map((d: any) => ({
    label: format(new Date(d.date), "MMM d"),
    orders: d.orders,
    gmv: Math.round(num(d.gmv)),
    signups: signupsByDate[d.date] ?? 0,
  }));

  // ---- alerts derived from live data
  const alerts: { message: string; severity: "info" | "warning" | "error" }[] = [];
  down.forEach((s) => alerts.push({ message: `${s.name} is not responding (${s.detail})`, severity: "error" }));
  degraded.forEach((s) => alerts.push({ message: `${s.name} is degraded — ${s.latencyMs ?? "?"}ms, ${s.detail}`, severity: "warning" }));
  if (settings.data?.maintenanceMode) alerts.push({ message: "Maintenance mode is ON — tenants cannot use the platform", severity: "warning" });
  (warehouses.data?.mostUtilized ?? []).filter((w: any) => w.utilization > 85)
    .forEach((w: any) => alerts.push({ message: `Warehouse '${w.name}' (${w.tenantId}) is at ${w.utilization}% capacity`, severity: "warning" }));
  if (num(inventory.data?.outOfStock) > 0) alerts.push({ message: `${inventory.data.outOfStock} inventory item(s) are out of stock across tenants`, severity: "warning" });
  const suspended = (analytics.data?.statusBreakdown ?? []).find((s: any) => s.status === "SUSPENDED")?.value ?? 0;
  if (suspended > 0) alerts.push({ message: `${suspended} tenant(s) suspended`, severity: "error" });
  (subscriptions.data ?? []).filter((s) => s.trial && s.trialEndsAt && new Date(s.trialEndsAt).getTime() - Date.now() < 7 * 86400_000)
    .forEach((s) => alerts.push({ message: `Trial for '${s.name}' ends ${formatDistanceToNow(new Date(s.trialEndsAt!), { addSuffix: true })}`, severity: "info" }));
  if (num(o?.pending) > 0) alerts.push({ message: `${o.pending} order(s) pending across the platform`, severity: "info" });

  const db = health.data?.database;
  const host = health.data?.host;
  const memUsed = host?.memoryTotalBytes && host?.memoryFreeBytes !== undefined ? host.memoryTotalBytes - host.memoryFreeBytes : undefined;

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Crown className="h-6 w-6 text-primary" /> Super Admin Command Center
          </h1>
          <p className="text-sm text-muted-foreground">
            Live platform state · refreshes every 30s
            {health.data && ` · checked ${formatDistanceToNow(new Date(health.data.checkedAt), { addSuffix: true })}`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 ${toneStyle[overall.tone].box}`}>
            <div className={`h-2 w-2 rounded-full animate-pulse ${toneStyle[overall.tone].dot}`} />
            <span className={`text-xs font-medium ${toneStyle[overall.tone].text}`}>{overall.label}</span>
          </div>
          <Button variant="outline" size="sm" onClick={refreshAll}><RefreshCw className="h-4 w-4 mr-1" /> Refresh</Button>
        </div>
      </div>

      {settings.data?.maintenanceMode && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm">
          <span className="flex items-center gap-2 text-warning font-medium"><Wrench className="h-4 w-4" /> Maintenance mode is on. Only super admins can use the platform.</span>
          <Button asChild size="sm" variant="outline"><Link to="/super-admin/settings">Manage</Link></Button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpis.map((k) => <KpiCard key={k.label} kpi={k} />)}
      </div>

      {/* Service health + infrastructure */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ChartCard title="Service Health" icon={Server} className="lg:col-span-2">
          {health.isError ? <Unavailable what="Health data" /> : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {services.map((s) => (
                <div key={s.key} className="rounded-lg border p-3" title={s.detail}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-foreground">{s.name}</span>
                    <span className={`h-2.5 w-2.5 rounded-full ${statusDot[s.status]}`} />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="capitalize">{s.status}</span>
                    <span>{s.latencyMs !== null ? `${s.latencyMs} ms` : "—"}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground truncate">{s.detail}</p>
                </div>
              ))}
            </div>
          )}
        </ChartCard>

        <ChartCard title="Infrastructure" icon={Cpu}>
          {health.isError || !host ? <Unavailable what="Infrastructure data" /> : (
            <div className="space-y-3 text-sm">
              <Metric icon={Cpu} label="Host CPU load" value={host.cpuLoad !== undefined ? `${host.cpuLoad}% of ${host.processors} cores` : `${host.processors} cores`} />
              <Metric icon={HardDrive} label="Host memory" value={memUsed !== undefined ? `${formatBytes(memUsed)} / ${formatBytes(host.memoryTotalBytes)}` : "—"} />
              <Metric icon={Database} label="Postgres connections" value={db?.connections !== undefined ? `${db.connections} / ${db.maxConnections}` : "—"} />
              <Metric icon={Activity} label="Control-plane uptime" value={formatDuration(host.uptimeSeconds)} />
              <div className="pt-2 border-t">
                <p className="text-xs font-medium text-muted-foreground mb-2">Database size {db?.version && `· PostgreSQL ${db.version.split(" ")[0]}`}</p>
                <div className="space-y-1">
                  {(db?.databases ?? []).map((d) => (
                    <div key={d.name} className="flex justify-between text-xs">
                      <span className="font-mono text-muted-foreground">{d.name}</span>
                      <span className="text-foreground">{formatBytes(d.bytes)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </ChartCard>
      </div>

      {/* Activity + revenue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ChartCard title="Platform Activity (30 days)" icon={Activity} className="lg:col-span-2">
          {orders.isError ? <Unavailable what="Order data" /> : activity.length === 0 ? <EmptyChart message="No activity yet" /> : (
            <ResponsiveContainer width="100%" height={260}>
              <ComposedChart data={activity}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                <XAxis dataKey="label" tick={CHART.tick} interval="preserveStartEnd" />
                <YAxis allowDecimals={false} tick={CHART.tick} />
                <Tooltip contentStyle={CHART.tooltip} />
                <Legend />
                <Bar dataKey="orders" name="Orders" fill={CHART.primary} radius={[4, 4, 0, 0]} />
                <Line type="monotone" dataKey="signups" name="New users" stroke={CHART.success} strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Revenue Snapshot" icon={DollarSign}>
          {analytics.isError ? <Unavailable what="Revenue data" /> : (
            <div className="space-y-3">
              {["Monthly Recurring Revenue", "ARPU (per org)", "Paying Organizations", "Churn Rate"].map((label) => {
                const k = kpiByLabel[label];
                return (
                  <div key={label} className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">{label}</span>
                    <div className="text-right">
                      <span className="text-sm font-bold text-foreground">{k?.value ?? "—"}</span>
                      {k?.change && <span className={`ml-2 text-xs ${k.good ? "text-success" : "text-destructive"}`}>{k.change}</span>}
                    </div>
                  </div>
                );
              })}
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">ARR (run-rate)</span>
                <span className="text-sm font-bold text-foreground">
                  {money((subscriptions.data ?? []).reduce((s, r) => s + r.mrr, 0) * 12)}
                </span>
              </div>
              <Button asChild variant="outline" size="sm" className="w-full mt-2">
                <Link to="/super-admin/revenue">Open Revenue <ArrowRight className="h-4 w-4 ml-1" /></Link>
              </Button>
            </div>
          )}
        </ChartCard>
      </div>

      {/* Alerts + organizations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title={`Platform Alerts (${alerts.length})`} icon={AlertTriangle}>
          {alerts.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No issues detected.</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {alerts.map((a, i) => (
                <div key={i} className={`rounded-lg border px-3 py-2 text-sm ${severityStyle[a.severity]}`}>{a.message}</div>
              ))}
            </div>
          )}
        </ChartCard>

        <ChartCard title="Top Organizations" icon={Building2}>
          {analytics.isError ? <Unavailable what="Organization data" /> : (analytics.data?.topOrganizations ?? []).length === 0 ? (
            <EmptyChart message="No active organizations" height={120} />
          ) : (
            <table className="data-table">
              <thead><tr><th>Organization</th><th>Plan</th><th className="text-right">Tenants</th><th className="text-right">MRR</th></tr></thead>
              <tbody>
                {analytics.data.topOrganizations.map((org: any) => (
                  <tr key={org.orgCode}>
                    <td><div className="font-medium">{org.name}</div><div className="font-mono text-xs text-muted-foreground">{org.orgCode}</div></td>
                    <td>{org.plan}</td>
                    <td className="text-right">{org.tenants}</td>
                    <td className="text-right font-medium">{money(org.mrr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </ChartCard>
      </div>

      {/* Admins + audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title={`Administrators (${users.data?.admins?.length ?? 0})`} icon={Shield}>
          {users.isError ? <Unavailable what="User data" /> : (
            <div className="space-y-2">
              {(users.data?.admins ?? []).slice(0, 6).map((a: any) => (
                <div key={a.email} className="flex items-center justify-between rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{a.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{a.email} · {a.orgId ?? a.tenantId}</p>
                  </div>
                  <span className={`status-badge text-xs ${a.role === "SUPER_ADMIN" ? "bg-primary/10 text-primary" : "bg-info/10 text-info"}`}>
                    {a.role === "SUPER_ADMIN" ? "Super Admin" : "Org Admin"}
                  </span>
                </div>
              ))}
              <Button asChild variant="ghost" size="sm" className="w-full">
                <Link to="/super-admin/users">All users ({num(users.data?.totalUsers)})</Link>
              </Button>
            </div>
          )}
        </ChartCard>

        <ChartCard title="Recent Admin Activity" icon={ScrollText}>
          {audit.isError ? <Unavailable what="Audit log" /> : (audit.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No audited changes yet.</p>
          ) : (
            <div className="space-y-2">
              {audit.data!.map((e) => (
                <div key={e.id} className="rounded-lg border p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">{e.action.replace(/_/g, " ").toLowerCase()}</span>
                    <span className="text-muted-foreground">{formatDistanceToNow(new Date(e.createdAt), { addSuffix: true })}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 truncate" title={e.details}>{e.actor} · {e.target} · {e.details}</p>
                </div>
              ))}
              <Button asChild variant="ghost" size="sm" className="w-full">
                <Link to="/super-admin/settings?tab=audit">Full audit log</Link>
              </Button>
            </div>
          )}
        </ChartCard>
      </div>
    </div>
  );
};

const Metric: React.FC<{ icon: React.ComponentType<{ className?: string }>; label: string; value: string }> = ({ icon: Icon, label, value }) => (
  <div className="flex items-center justify-between">
    <span className="flex items-center gap-2 text-muted-foreground"><Icon className="h-4 w-4" /> {label}</span>
    <span className="font-medium text-foreground">{value}</span>
  </div>
);

export default SuperAdminDashboard;
