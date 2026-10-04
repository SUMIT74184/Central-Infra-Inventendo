import React, { useMemo, useState } from "react";
import {
  DollarSign, TrendingUp, Users, Activity, Building2, Wallet, Layers, Receipt, RefreshCw, Loader2, Search,
} from "lucide-react";
import { AreaChart, Area, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePaymentLedger, usePlatformAnalytics, useSubscriptions } from "@/hooks/usePlatform";
import {
  CHART, ChartCard, EmptyChart, Kpi, KpiCard, Period, PERIOD_DAYS, PERIOD_LABEL, PeriodSelect, money,
} from "@/components/analytics/AnalyticsParts";

const KPI_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "Monthly Recurring Revenue": DollarSign,
  "ARPU (per org)": TrendingUp,
  "Paying Organizations": Users,
  "Churn Rate": Activity,
};

const paymentStatusStyle: Record<string, string> = {
  SUCCESS: "bg-success/10 text-success",
  REFUNDED: "bg-info/10 text-info",
  FAILED: "bg-destructive/10 text-destructive",
  CANCELLED: "bg-destructive/10 text-destructive",
};

/** Platform revenue for super admins: subscriptions (MRR) and the payment ledger. */
const PlatformRevenuePage: React.FC = () => {
  const [period, setPeriod] = useState<Period>("90d");
  const [search, setSearch] = useState("");
  const analytics = usePlatformAnalytics(PERIOD_DAYS[period]);
  const subscriptions = useSubscriptions();
  const ledger = usePaymentLedger();

  const subs = subscriptions.data ?? [];
  const mrr = subs.reduce((sum, s) => sum + s.mrr, 0);

  const kpis: Kpi[] = useMemo(() => {
    const fromAnalytics: Kpi[] = (analytics.data?.kpis ?? [])
      .filter((k: any) => KPI_ICONS[k.label])
      .map((k: any) => ({ ...k, icon: KPI_ICONS[k.label] }));
    return [
      ...fromAnalytics,
      { label: "ARR (run-rate)", value: money(mrr * 12), change: `${subs.filter((s) => s.mrr > 0).length} paying orgs`, direction: "flat", good: true, icon: Building2 },
      { label: "Collected (all time)", value: ledger.data ? money(Number(ledger.data.collected)) : "—", change: ledger.data ? `${money(Number(ledger.data.pending))} pending` : "", direction: "flat", good: true, icon: Wallet },
    ];
  }, [analytics.data, ledger.data, mrr, subs]);

  const filteredSubs = subs.filter((s) =>
    [s.name, s.orgCode, s.contactEmail, s.plan].some((v) => v?.toLowerCase().includes(search.toLowerCase())));

  const refresh = () => {
    analytics.refetch();
    subscriptions.refetch();
    ledger.refetch();
  };

  if (analytics.isLoading && subscriptions.isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] py-12 space-y-3">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground font-medium">Loading revenue…</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <DollarSign className="h-6 w-6 text-primary" /> Revenue
          </h1>
          <p className="text-sm text-muted-foreground">Subscription revenue and payments across the platform · {PERIOD_LABEL[period]}</p>
        </div>
        <div className="flex items-center gap-2">
          <PeriodSelect value={period} onChange={setPeriod} />
          <Button variant="outline" size="sm" onClick={refresh}><RefreshCw className="h-4 w-4 mr-1" /> Refresh</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpis.map((k) => <KpiCard key={k.label} kpi={k} />)}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ChartCard title="MRR Trend" icon={TrendingUp} className="lg:col-span-2">
          {!analytics.data ? <EmptyChart message="Revenue data unavailable" height={260} /> : (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={analytics.data.revenueTrend}>
                <defs>
                  <linearGradient id="revMrrGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={CHART.primary} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={CHART.primary} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                <XAxis dataKey="label" tick={CHART.tick} />
                <YAxis tick={CHART.tick} />
                <Tooltip contentStyle={CHART.tooltip} formatter={(v: number) => money(v)} />
                <Area type="monotone" dataKey="revenue" name="MRR" stroke={CHART.primary} fill="url(#revMrrGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="MRR by Plan" icon={Layers}>
          {!analytics.data ? <EmptyChart message="Unavailable" height={260} /> : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={analytics.data.planDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                <XAxis dataKey="name" tick={CHART.tick} />
                <YAxis tick={CHART.tick} />
                <Tooltip contentStyle={CHART.tooltip} formatter={(v: number) => money(v)} />
                <Bar dataKey="mrr" name="MRR" radius={[4, 4, 0, 0]}>
                  {analytics.data.planDistribution.map((_: unknown, i: number) => <Cell key={i} fill={CHART.series[i % CHART.series.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      <ChartCard title={`Subscriptions (${subs.length} organizations)`} icon={Building2}>
        <div className="relative mb-3 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search organization, email or plan" className="pl-9" />
        </div>
        {filteredSubs.length === 0 ? <EmptyChart message="No organizations" height={100} /> : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr><th>Organization</th><th>Contact</th><th>Plan</th><th className="text-right">MRR</th><th className="text-right">Tenants</th><th>Status</th><th>Plan since</th></tr>
              </thead>
              <tbody>
                {filteredSubs.map((s) => (
                  <tr key={s.orgCode}>
                    <td><div className="font-medium">{s.name}</div><div className="font-mono text-xs text-muted-foreground">{s.orgCode}</div></td>
                    <td className="text-xs text-muted-foreground">{s.contactEmail}</td>
                    <td>
                      {s.plan}
                      {s.trial && <span className="ml-2 status-badge bg-info/10 text-info text-xs">Trial{s.trialEndsAt && ` · ends ${format(new Date(s.trialEndsAt), "MMM d")}`}</span>}
                    </td>
                    <td className="text-right font-medium">{money(s.mrr)}</td>
                    <td className="text-right">{s.activeTenants}/{s.tenants}</td>
                    <td><span className={`status-badge text-xs ${s.status === "ACTIVE" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{s.status}</span></td>
                    <td className="text-xs text-muted-foreground">{s.since ? format(new Date(s.since), "MMM d, yyyy") : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ChartCard title="Collected by Month" icon={Wallet}>
          {ledger.isError ? <EmptyChart message="Billing service unavailable" height={240} /> : (ledger.data?.collectedByMonth ?? []).length === 0 ? (
            <EmptyChart message="No successful payments yet" height={240} />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={ledger.data.collectedByMonth.map((m: any) => ({ ...m, amount: Number(m.amount) }))}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                <XAxis dataKey="month" tick={CHART.tick} />
                <YAxis tick={CHART.tick} />
                <Tooltip contentStyle={CHART.tooltip} formatter={(v: number) => money(v)} />
                <Bar dataKey="amount" name="Collected" fill={CHART.success} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title={`Payment Ledger (${ledger.data?.totalPayments ?? 0})`} icon={Receipt} className="lg:col-span-2">
          {ledger.isError ? <EmptyChart message="Billing service unavailable" height={120} /> : (ledger.data?.payments ?? []).length === 0 ? (
            <EmptyChart message="No payments recorded" height={120} />
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="data-table">
                <thead><tr><th>Date</th><th>Tenant</th><th>Type</th><th>Gateway</th><th className="text-right">Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {ledger.data.payments.map((p: any) => (
                    <tr key={p.id}>
                      <td className="text-xs text-muted-foreground">{p.createdAt ? format(new Date(p.createdAt), "MMM d, yyyy HH:mm") : "—"}</td>
                      <td className="font-mono text-xs">{p.tenantId ?? "—"}</td>
                      <td className="text-xs">{p.type === "SUBSCRIPTION" ? "Subscription" : "Order"}</td>
                      <td className="text-xs">{p.gateway}</td>
                      <td className="text-right font-medium">{Number(p.amount).toFixed(2)} {p.currency}</td>
                      <td><span className={`status-badge text-xs ${paymentStatusStyle[p.status] ?? "bg-warning/10 text-warning"}`}>{p.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ChartCard>
      </div>
    </div>
  );
};

export default PlatformRevenuePage;
