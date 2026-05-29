import React, { useEffect, useState } from "react";
import {
  Shield, Building2, Users, Package, ShoppingCart, Server, Activity, TrendingUp,
  AlertTriangle, Globe, Cpu, HardDrive, Wifi, Database, ArrowUpRight, ArrowDownRight,
  Loader2, RefreshCw
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import apiClient from "@/api/client";

// Icon registry for dynamic component resolution
const iconMap: Record<string, React.ComponentType<any>> = {
  Building2: Building2,
  Users: Users,
  Package: Package,
  ShoppingCart: ShoppingCart,
  Server: Server,
  Activity: Activity,
  Shield: Shield,
  HardDrive: HardDrive,
  Database: Database,
  Cpu: Cpu,
  Wifi: Wifi,
  TrendingUp: TrendingUp
};

const severityStyle: Record<string, string> = {
  warning: "bg-warning/10 text-warning border-warning/20",
  error: "bg-destructive/10 text-destructive border-destructive/20",
  info: "bg-info/10 text-info border-info/20",
};

const statusStyle: Record<string, string> = {
  healthy: "bg-success",
  degraded: "bg-warning",
  down: "bg-destructive",
};

interface MetricItem {
  label: string;
  value: string;
  change: string;
  trend: "up" | "down" | "neutral";
  period: string;
  icon: string;
}

interface ServiceHealthItem {
  name: string;
  status: "healthy" | "degraded" | "down";
  latency: string;
  uptime: string;
  icon: string;
}

interface InfrastructureMetricItem {
  label: string;
  value: string;
  icon: string;
  color: string;
}

interface RevenueItem {
  label: string;
  value: string;
  change: string;
}

interface TopTenantItem {
  name: string;
  users: number;
  skus: number;
  orders: number;
  mrr: string;
  status: string;
  health: number;
}

interface AlertItem {
  message: string;
  severity: "info" | "warning" | "error";
  time: string;
}

interface DashboardPayload {
  systemMetrics: MetricItem[];
  serviceHealth: ServiceHealthItem[];
  infrastructureMetrics: InfrastructureMetricItem[];
  revenueData: RevenueItem[];
  topTenants: TopTenantItem[];
  recentAlerts: AlertItem[];
}

const AdminDashboard: React.FC = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DashboardPayload | null>(null);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/api/v1/tenants/dashboard");
      setData(res.data);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Error loading system telemetry",
        description: err.response?.data?.message || err.message || "Failed to load dashboard metrics.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] py-12 space-y-3">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground font-medium font-sans">Querying service metrics and microservice health checkpoints...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="text-center py-16 border rounded-lg bg-card/30 m-6 font-sans">
        <Shield className="h-14 w-14 mx-auto text-muted-foreground opacity-40 mb-3" />
        <h3 className="font-semibold text-lg">No system analytics available</h3>
        <p className="text-sm text-muted-foreground mt-1 mb-4">An error occurred while compiling system metrics.</p>
        <Button onClick={fetchDashboardData} variant="outline">Try Again</Button>
      </div>
    );
  }

  const isDegraded = data.serviceHealth.some(svc => svc.status !== "healthy");

  return (
    <div className="p-6 space-y-6 animate-fade-in font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Shield className="h-6 w-6 text-primary" /> System Administration
          </h1>
          <p className="text-sm text-muted-foreground">Platform-wide monitoring, tenant management, and infrastructure health</p>
        </div>
        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 ${isDegraded ? "bg-warning/10 border-warning/20 text-warning" : "bg-success/10 border-success/20 text-success"}`}>
            <div className={`h-2 w-2 rounded-full animate-pulse ${isDegraded ? "bg-warning" : "bg-success"}`} />
            <span className="text-xs font-semibold">
              {isDegraded ? "Systems Degraded" : "All Systems Operational"}
            </span>
          </div>
          <Button variant="outline" size="sm" onClick={fetchDashboardData}>
            <RefreshCw className="h-4 w-4 mr-1.5" /> Refresh
          </Button>
        </div>
      </div>

      {/* System Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {data.systemMetrics.map((m) => {
          const IconComponent = iconMap[m.icon] || Shield;
          return (
            <div key={m.label} className="metric-card">
              <div className="flex items-center justify-between mb-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent">
                  <IconComponent className="h-4 w-4 text-accent-foreground" />
                </div>
                {m.trend !== "neutral" && (
                  <span className={`flex items-center gap-0.5 text-xs font-medium ${m.trend === "up" ? "text-success" : "text-destructive"}`}>
                    {m.trend === "up" ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                    {m.change}
                  </span>
                )}
              </div>
              <div className="text-xl font-bold text-foreground">{m.value}</div>
              <div className="text-xs text-muted-foreground">{m.label}</div>
              <div className="text-[10px] text-muted-foreground/60 mt-0.5">{m.period}</div>
            </div>
          );
        })}
      </div>

      {/* Service Health + Infrastructure */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Service Health */}
        <div className="lg:col-span-2 bg-card rounded-lg border shadow-card">
          <div className="flex items-center justify-between px-5 py-4 border-b">
            <h2 className="section-title flex items-center gap-2">
              <Globe className="h-5 w-5 text-muted-foreground" /> Microservice Health
            </h2>
            <span className="text-xs text-muted-foreground">Dynamic service monitoring</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4">
            {data.serviceHealth.map((svc) => {
              const IconComponent = iconMap[svc.icon] || Server;
              return (
                <div key={svc.name} className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted/30 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary">
                      <IconComponent className="h-4 w-4 text-foreground" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{svc.name}</p>
                      <p className="text-xs text-muted-foreground">Latency: {svc.latency} · Uptime: {svc.uptime}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className={`h-2.5 w-2.5 rounded-full ${statusStyle[svc.status]}`} />
                    <span className={`text-xs font-semibold capitalize ${svc.status === "healthy" ? "text-success" : svc.status === "degraded" ? "text-warning" : "text-destructive"}`}>
                      {svc.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Infrastructure */}
        <div className="space-y-4">
          <div className="bg-card rounded-lg border shadow-card p-5">
            <h3 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
              <Cpu className="h-4 w-4 text-muted-foreground" /> Infrastructure Status
            </h3>
            <div className="space-y-4">
              {data.infrastructureMetrics.map((inf) => {
                const IconComponent = iconMap[inf.icon] || Server;
                return (
                  <div key={inf.label}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <IconComponent className={`h-3.5 w-3.5 ${inf.color}`} />
                        {inf.label}
                      </span>
                      <span className="text-xs font-medium text-foreground">{inf.value}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-secondary">
                      <div
                        className={`h-full rounded-full ${inf.label === "Memory" ? "bg-warning" : "bg-primary"}`}
                        style={{ width: inf.value.includes("%") ? (inf.value.includes("/") ? "42%" : inf.value) : "42%" }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Revenue */}
          <div className="bg-card rounded-lg border shadow-card p-5">
            <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-muted-foreground" /> Platform Revenue
            </h3>
            <div className="space-y-3">
              {data.revenueData.map((r) => (
                <div key={r.label} className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{r.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{r.value}</span>
                    <span className="text-xs font-semibold text-success">{r.change}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Top Tenants + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Tenants */}
        <div className="lg:col-span-2 bg-card rounded-lg border shadow-card">
          <div className="flex items-center justify-between px-5 py-4 border-b">
            <h2 className="section-title flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-muted-foreground" /> Top Tenants by Seats
            </h2>
            <a href="/admin/tenants" className="text-sm text-primary hover:underline">View all tenants</a>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tenant</th>
                  <th>Seats</th>
                  <th>SKUs Limit</th>
                  <th>Est. Orders</th>
                  <th>Plan Tier</th>
                  <th>MRR</th>
                  <th>Health Score</th>
                </tr>
              </thead>
              <tbody>
                {data.topTenants.map((t) => (
                  <tr key={t.name}>
                    <td className="font-medium">{t.name}</td>
                    <td>{t.users.toLocaleString()}</td>
                    <td>{t.skus.toLocaleString()}</td>
                    <td>{t.orders.toLocaleString()}</td>
                    <td>
                      <span className="status-badge bg-primary/10 text-primary uppercase text-[10px]">
                        {t.status}
                      </span>
                    </td>
                    <td className="font-medium text-foreground">{t.mrr}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-12 rounded-full bg-secondary">
                          <div
                            className={`h-full rounded-full ${t.health >= 95 ? "bg-success" : t.health >= 90 ? "bg-warning" : "bg-destructive"}`}
                            style={{ width: `${t.health}%` }}
                          />
                        </div>
                        <span className="text-xs text-muted-foreground">{t.health}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
                {data.topTenants.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-6 text-muted-foreground">No tenant systems configured.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* System Alerts */}
        <div className="bg-card rounded-lg border shadow-card">
          <div className="flex items-center justify-between px-5 py-4 border-b">
            <h2 className="section-title flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-warning" /> Live Telemetry Alerts
            </h2>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-warning text-[10px] font-bold text-warning-foreground animate-pulse">
              {data.recentAlerts.length}
            </span>
          </div>
          <div className="divide-y max-h-[400px] overflow-y-auto">
            {data.recentAlerts.map((alert, i) => (
              <div key={i} className="px-4 py-3 hover:bg-muted/50 transition-colors">
                <div className="flex items-start gap-2">
                  <span className={`mt-0.5 inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${severityStyle[alert.severity]}`}>
                    {alert.severity}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground leading-snug">{alert.message}</p>
                    <p className="text-xs text-muted-foreground mt-1">{alert.time}</p>
                  </div>
                </div>
              </div>
            ))}
            {data.recentAlerts.length === 0 && (
              <div className="text-center py-8 text-muted-foreground text-sm">No telemetry alerts active.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
