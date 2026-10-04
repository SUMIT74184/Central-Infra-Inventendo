import React, { useState } from "react";
import {
  BarChart3, TrendingUp, Users, Building2, DollarSign, Activity, Globe, RefreshCw, Loader2, Layers,
} from "lucide-react";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { format } from "date-fns";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import apiClient from "@/api/client";
import {
  CHART, ChartCard, EmptyChart, Kpi, KpiCard, Period, PERIOD_DAYS, PERIOD_LABEL, PeriodSelect, money,
} from "@/components/analytics/AnalyticsParts";

const KPI_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  DollarSign, Building2, Globe, Users, TrendingUp, Activity,
};

interface PlatformAnalytics {
  kpis: (Omit<Kpi, "icon"> & { icon: string })[];
  revenueTrend: { label: string; revenue: number; tenants: number; newTenants: number }[];
  planDistribution: { tier: string; name: string; value: number; mrr: number }[];
  statusBreakdown: { status: string; value: number }[];
  topOrganizations: { orgCode: string; name: string; tenants: number; plan: string; mrr: number }[];
  recentSignups: { tenantCode: string; tenantName: string; orgCode: string; plan: string; status: string; createdAt: string }[];
}

/** Platform-wide analytics for super admins, computed by tenant-service from tenant and org records. */
const PlatformAnalyticsPage: React.FC = () => {
  const [period, setPeriod] = useState<Period>("30d");

  const { data, isLoading, isError, refetch, isFetching } = useQuery<PlatformAnalytics>({
    queryKey: ["platform-analytics", period],
    queryFn: async () => (await apiClient.get("/api/v1/tenants/analytics", { params: { days: PERIOD_DAYS[period] } })).data,
  });

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] py-12 space-y-3">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground font-medium">Aggregating platform statistics…</p>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="text-center py-16 border rounded-lg bg-card/30 m-6">
        <BarChart3 className="h-14 w-14 mx-auto text-muted-foreground opacity-40 mb-3" />
        <h3 className="font-semibold text-lg">Couldn't load platform analytics</h3>
        <p className="text-sm text-muted-foreground mt-1 mb-4">Platform analytics are available to super admins only.</p>
        <Button onClick={() => refetch()} variant="outline">Try Again</Button>
      </div>
    );
  }

  const kpis: Kpi[] = data.kpis.map((k) => ({ ...k, icon: KPI_ICONS[k.icon] ?? BarChart3 }));
  const hasTenants = data.planDistribution.some((p) => p.value > 0);

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-primary" /> Platform Analytics
          </h1>
          <p className="text-sm text-muted-foreground">All tenants and organizations · {PERIOD_LABEL[period]}</p>
        </div>
        <div className="flex items-center gap-2">
          <PeriodSelect value={period} onChange={setPeriod} />
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isFetching ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpis.map((k) => <KpiCard key={k.label} kpi={k} />)}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ChartCard title="MRR Trend" icon={TrendingUp} className="lg:col-span-2">
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={data.revenueTrend}>
              <defs>
                <linearGradient id="mrrGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CHART.primary} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={CHART.primary} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
              <XAxis dataKey="label" tick={CHART.tick} />
              <YAxis tick={CHART.tick} />
              <Tooltip contentStyle={CHART.tooltip} formatter={(v: number) => money(v)} />
              <Area type="monotone" dataKey="revenue" name="MRR" stroke={CHART.primary} fill="url(#mrrGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Active Tenants by Plan" icon={Layers}>
          {!hasTenants ? <EmptyChart message="No active tenants" height={280} /> : (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={data.planDistribution} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={4} dataKey="value">
                    {data.planDistribution.map((_, i) => <Cell key={i} fill={CHART.series[i % CHART.series.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={CHART.tooltip} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 mt-2">
                {data.planDistribution.map((p, i) => (
                  <div key={p.tier} className="flex items-center gap-2 text-xs">
                    <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CHART.series[i % CHART.series.length] }} />
                    <span className="text-muted-foreground">{p.name}</span>
                    <span className="font-medium text-foreground ml-auto">{p.value}</span>
                    <span className="text-muted-foreground w-16 text-right">{money(p.mrr)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="Tenant Growth" icon={Building2}>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={data.revenueTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
              <XAxis dataKey="label" tick={CHART.tick} />
              <YAxis allowDecimals={false} tick={CHART.tick} />
              <Tooltip contentStyle={CHART.tooltip} />
              <Legend />
              <Bar dataKey="newTenants" name="New tenants" fill={CHART.success} radius={[4, 4, 0, 0]} />
              <Bar dataKey="tenants" name="Active tenants" fill={CHART.primary} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Tenant Status" icon={Activity}>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={data.statusBreakdown} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
              <XAxis type="number" allowDecimals={false} tick={CHART.tick} />
              <YAxis dataKey="status" type="category" tick={{ ...CHART.tick, fontSize: 11 }} width={140} />
              <Tooltip contentStyle={CHART.tooltip} />
              <Bar dataKey="value" name="Tenants" radius={[0, 4, 4, 0]}>
                {data.statusBreakdown.map((s, i) => (
                  <Cell key={i} fill={s.status === "ACTIVE" ? CHART.success : s.status === "SUSPENDED" ? CHART.danger : CHART.warning} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="Top Organizations by MRR" icon={Globe}>
          {data.topOrganizations.length === 0 ? <EmptyChart message="No active organizations" height={120} /> : (
            <table className="data-table">
              <thead><tr><th>Organization</th><th>Plan</th><th className="text-right">Tenants</th><th className="text-right">MRR</th></tr></thead>
              <tbody>
                {data.topOrganizations.map((o) => (
                  <tr key={o.orgCode}>
                    <td><div className="font-medium">{o.name}</div><div className="font-mono text-xs text-muted-foreground">{o.orgCode}</div></td>
                    <td>{o.plan}</td>
                    <td className="text-right">{o.tenants}</td>
                    <td className="text-right font-medium">{money(o.mrr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </ChartCard>

        <ChartCard title="Recent Tenant Signups" icon={Users}>
          {data.recentSignups.length === 0 ? <EmptyChart message="No tenants yet" height={120} /> : (
            <div className="space-y-3">
              {data.recentSignups.map((t) => (
                <div key={t.tenantCode} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">{t.tenantName}</p>
                    <p className="text-xs text-muted-foreground">{t.orgCode} · {t.plan} · {t.status}</p>
                  </div>
                  <span className="text-xs text-muted-foreground">{format(new Date(t.createdAt), "MMM d, yyyy")}</span>
                </div>
              ))}
            </div>
          )}
        </ChartCard>
      </div>
    </div>
  );
};

export default PlatformAnalyticsPage;
