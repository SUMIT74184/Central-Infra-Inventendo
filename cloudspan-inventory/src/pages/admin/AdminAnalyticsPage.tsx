import React, { useMemo, useState } from "react";
import { useEdition } from "@/hooks/usePlatform";
import { Link } from "react-router-dom";
import {
  BarChart3, TrendingUp, Package, ShoppingCart, DollarSign, Activity, AlertTriangle,
  CheckCircle2, XCircle, Lock, RefreshCw, Loader2, Warehouse as WarehouseIcon,
} from "lucide-react";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ComposedChart,
} from "recharts";
import { addDays, format, isWithinInterval, startOfDay, subDays } from "date-fns";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import apiClient from "@/api/client";
import { useAuthStore } from "@/stores/authStore";
import { useOrders, Order } from "@/hooks/useOrders";
import { useInventory, useLowStockInventory } from "@/hooks/useInventory";
import { useWarehouses } from "@/hooks/useWarehouses";
import { Plan } from "@/hooks/useBilling";
import {
  CHART, ChartCard, EmptyChart, Kpi, KpiCard, Period, PERIOD_DAYS, PERIOD_LABEL, PeriodSelect,
  direction, money, pctChange,
} from "@/components/analytics/AnalyticsParts";

const FULFILLED = ["SHIPPED", "DELIVERED"];
const FAILED = ["CANCELLED", "FAILED"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const orderDate = (o: Order) => new Date(o.createdAt);
const isFailed = (o: Order) => FAILED.includes(o.status?.toUpperCase());
const isFulfilled = (o: Order) => FULFILLED.includes(o.status?.toUpperCase());
const revenueOf = (orders: Order[]) => orders.filter((o) => !isFailed(o)).reduce((sum, o) => sum + (o.totalAmount || 0), 0);
const rate = (part: number, whole: number) => (whole === 0 ? 0 : (part / whole) * 100);

/** Tenant analytics, computed from the tenant's own orders, inventory and warehouses. */
const AdminAnalyticsPage: React.FC = () => {
  const { isCloud } = useEdition();
  const [period, setPeriod] = useState<Period>("30d");
  const tenantId = useAuthStore((s) => s.tenantId);

  const tenantQuery = useQuery({
    queryKey: ["tenant-details", tenantId],
    queryFn: async () => (await apiClient.get(`/api/v1/tenants/${tenantId}`)).data,
    enabled: !!tenantId,
  });
  const ordersQuery = useOrders();
  const inventoryQuery = useInventory(0, 500);
  const lowStockQuery = useLowStockInventory();
  const warehousesQuery = useWarehouses();

  const plan: Plan | undefined = tenantQuery.data?.plan;
  const advanced = plan?.advancedAnalytics ?? false;
  const orders = ordersQuery.data ?? [];
  const warehouses = warehousesQuery.data ?? [];
  const inventory = inventoryQuery.data;
  const lowStock = lowStockQuery.data ?? [];

  const isLoading = tenantQuery.isLoading || ordersQuery.isLoading || inventoryQuery.isLoading || warehousesQuery.isLoading;

  const refresh = () => {
    tenantQuery.refetch();
    ordersQuery.refetch();
    inventoryQuery.refetch();
    lowStockQuery.refetch();
    warehousesQuery.refetch();
  };

  const stats = useMemo(() => {
    const days = PERIOD_DAYS[period];
    const now = new Date();
    const current = { start: subDays(now, days), end: now };
    const previous = { start: subDays(now, days * 2), end: current.start };

    const inCurrent = orders.filter((o) => o.createdAt && isWithinInterval(orderDate(o), current));
    const inPrevious = orders.filter((o) => o.createdAt && isWithinInterval(orderDate(o), previous));

    const revenue = revenueOf(inCurrent);
    const prevRevenue = revenueOf(inPrevious);
    const validCount = inCurrent.filter((o) => !isFailed(o)).length;
    const prevValidCount = inPrevious.filter((o) => !isFailed(o)).length;
    const aov = validCount ? revenue / validCount : 0;
    const prevAov = prevValidCount ? prevRevenue / prevValidCount : 0;
    const fulfillment = rate(inCurrent.filter(isFulfilled).length, validCount);
    const prevFulfillment = rate(inPrevious.filter(isFulfilled).length, prevValidCount);
    const cancellation = rate(inCurrent.filter(isFailed).length, inCurrent.length);
    const prevCancellation = rate(inPrevious.filter(isFailed).length, inPrevious.length);
    const stockValue = (inventory?.content ?? []).reduce((sum, i) => sum + (i.quantity || 0) * (i.unitPrice || 0), 0);

    const kpis: Kpi[] = [
      { label: "Revenue", value: money(revenue), change: pctChange(prevRevenue, revenue), direction: direction(revenue - prevRevenue), good: revenue >= prevRevenue, icon: DollarSign },
      { label: "Orders", value: inCurrent.length.toLocaleString(), change: pctChange(inPrevious.length, inCurrent.length), direction: direction(inCurrent.length - inPrevious.length), good: inCurrent.length >= inPrevious.length, icon: ShoppingCart },
      { label: "Avg Order Value", value: money(aov), change: pctChange(prevAov, aov), direction: direction(aov - prevAov), good: aov >= prevAov, icon: TrendingUp },
      { label: "Fulfillment Rate", value: `${fulfillment.toFixed(1)}%`, change: `${(fulfillment - prevFulfillment) >= 0 ? "+" : ""}${(fulfillment - prevFulfillment).toFixed(1)} pp`, direction: direction(fulfillment - prevFulfillment), good: fulfillment >= prevFulfillment, icon: CheckCircle2 },
      { label: "Cancellation Rate", value: `${cancellation.toFixed(1)}%`, change: `${(cancellation - prevCancellation) >= 0 ? "+" : ""}${(cancellation - prevCancellation).toFixed(1)} pp`, direction: direction(cancellation - prevCancellation), good: cancellation <= prevCancellation, icon: XCircle },
      { label: "Low-Stock SKUs", value: `${lowStock.length} / ${(inventory?.totalElements ?? 0).toLocaleString()}`, change: `${money(stockValue)} in stock`, direction: "flat", good: true, icon: AlertTriangle },
    ];

    // Trend buckets: daily up to a month, weekly up to a quarter, monthly beyond
    const step = days <= 31 ? 1 : days <= 120 ? 7 : 30;
    const labelFmt = step === 30 ? "MMM yy" : "MMM d";
    const trend: { label: string; revenue: number; orders: number }[] = [];
    for (let start = startOfDay(current.start); start < now; start = addDays(start, step)) {
      const end = addDays(start, step);
      const bucket = inCurrent.filter((o) => orderDate(o) >= start && orderDate(o) < end);
      trend.push({ label: format(start, labelFmt), revenue: Math.round(revenueOf(bucket)), orders: bucket.length });
    }

    const statusCounts = new Map<string, number>();
    inCurrent.forEach((o) => {
      const s = o.status?.toUpperCase() || "UNKNOWN";
      statusCounts.set(s, (statusCounts.get(s) ?? 0) + 1);
    });
    const statusBreakdown = [...statusCounts.entries()].map(([name, value]) => ({ name, value }));

    const weekday = WEEKDAYS.map((day) => ({ day, orders: 0, fulfilled: 0 }));
    inCurrent.forEach((o) => {
      const idx = (orderDate(o).getDay() + 6) % 7; // Monday first
      weekday[idx].orders += 1;
      if (isFulfilled(o)) weekday[idx].fulfilled += 1;
    });

    const products = new Map<string, { name: string; sku: string; units: number; revenue: number }>();
    inCurrent.filter((o) => !isFailed(o)).forEach((o) =>
      (o.items ?? []).forEach((item) => {
        const key = item.sku || String(item.productId);
        const row = products.get(key) ?? { name: item.productName || key, sku: item.sku || "—", units: 0, revenue: 0 };
        row.units += item.quantity || 0;
        row.revenue += item.totalPrice || (item.unitPrice || 0) * (item.quantity || 0);
        products.set(key, row);
      })
    );
    const topProducts = [...products.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6);

    return { kpis, trend, statusBreakdown, weekday, topProducts, orderCount: inCurrent.length };
  }, [orders, inventory, lowStock, period]);

  const warehouseUtilization = warehouses.map((w) => ({
    name: w.name || w.warehouseCode || "Unnamed",
    utilization: Math.round(w.currentUtilization || 0),
  }));

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] py-12 space-y-3">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground font-medium">Loading analytics…</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-primary" /> Analytics
          </h1>
          <p className="text-sm text-muted-foreground">
            {tenantQuery.data?.tenantName ?? tenantId} · {PERIOD_LABEL[period]} compared with the period before
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PeriodSelect value={period} onChange={setPeriod} />
          <Button variant="outline" size="sm" onClick={refresh}><RefreshCw className="h-4 w-4 mr-1" /> Refresh</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {stats.kpis.map((k) => <KpiCard key={k.label} kpi={k} />)}
      </div>

      {!advanced ? (
        <div className="bg-card rounded-lg border shadow-card p-8 text-center space-y-3">
          <Lock className="h-10 w-10 mx-auto text-muted-foreground" />
          <h3 className="font-semibold text-lg">Advanced analytics is part of the Business plan</h3>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            You're on the {plan?.name ?? "Free"} plan. Upgrade to unlock revenue trends, order status and weekday breakdowns,
            warehouse utilization and top products.
          </p>
          {isCloud && <Button asChild><Link to="/admin/billing">View plans</Link></Button>}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <ChartCard title="Revenue & Orders" icon={TrendingUp} className="lg:col-span-2">
              {stats.orderCount === 0 ? <EmptyChart message="No orders in this period" height={280} /> : (
                <ResponsiveContainer width="100%" height={280}>
                  <ComposedChart data={stats.trend}>
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={CHART.primary} stopOpacity={0.3} />
                        <stop offset="95%" stopColor={CHART.primary} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                    <XAxis dataKey="label" tick={CHART.tick} />
                    <YAxis yAxisId="revenue" tick={CHART.tick} />
                    <YAxis yAxisId="orders" orientation="right" allowDecimals={false} tick={CHART.tick} />
                    <Tooltip contentStyle={CHART.tooltip} formatter={(v: number, name: string) => name === "Revenue" ? money(v) : v} />
                    <Legend />
                    <Area yAxisId="revenue" type="monotone" dataKey="revenue" name="Revenue" stroke={CHART.primary} fill="url(#revGrad)" strokeWidth={2} />
                    <Line yAxisId="orders" type="monotone" dataKey="orders" name="Orders" stroke={CHART.success} strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </ChartCard>

            <ChartCard title="Order Status" icon={Activity}>
              {stats.statusBreakdown.length === 0 ? <EmptyChart message="No orders in this period" height={280} /> : (
                <>
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie data={stats.statusBreakdown} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={4} dataKey="value">
                        {stats.statusBreakdown.map((_, i) => <Cell key={i} fill={CHART.series[i % CHART.series.length]} />)}
                      </Pie>
                      <Tooltip contentStyle={CHART.tooltip} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    {stats.statusBreakdown.map((s, i) => (
                      <div key={s.name} className="flex items-center gap-2 text-xs">
                        <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CHART.series[i % CHART.series.length] }} />
                        <span className="text-muted-foreground">{s.name}</span>
                        <span className="font-medium text-foreground ml-auto">{s.value}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartCard title="Orders by Weekday" icon={ShoppingCart}>
              {stats.orderCount === 0 ? <EmptyChart message="No orders in this period" /> : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={stats.weekday}>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                    <XAxis dataKey="day" tick={CHART.tick} />
                    <YAxis allowDecimals={false} tick={CHART.tick} />
                    <Tooltip contentStyle={CHART.tooltip} />
                    <Legend />
                    <Bar dataKey="orders" fill={CHART.primary} radius={[4, 4, 0, 0]} name="Orders" />
                    <Bar dataKey="fulfilled" fill={CHART.success} radius={[4, 4, 0, 0]} name="Shipped / Delivered" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartCard>

            <ChartCard title="Warehouse Utilization" icon={WarehouseIcon}>
              {warehouseUtilization.length === 0 ? <EmptyChart message="No warehouses yet" /> : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={warehouseUtilization} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                    <XAxis type="number" domain={[0, 100]} tick={CHART.tick} />
                    <YAxis dataKey="name" type="category" tick={{ ...CHART.tick, fontSize: 11 }} width={100} />
                    <Tooltip contentStyle={CHART.tooltip} formatter={(v: number) => `${v}%`} />
                    <Bar dataKey="utilization" name="Utilization" radius={[0, 4, 4, 0]}>
                      {warehouseUtilization.map((w, i) => (
                        <Cell key={i} fill={w.utilization > 85 ? CHART.warning : CHART.primary} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartCard>
          </div>

          <ChartCard title="Top Products by Revenue" icon={Package}>
            {stats.topProducts.length === 0 ? <EmptyChart message="No product sales in this period" height={120} /> : (
              <table className="data-table">
                <thead>
                  <tr><th>Product</th><th>SKU</th><th className="text-right">Units</th><th className="text-right">Revenue</th></tr>
                </thead>
                <tbody>
                  {stats.topProducts.map((p) => (
                    <tr key={p.sku + p.name}>
                      <td className="font-medium">{p.name}</td>
                      <td className="font-mono text-xs text-muted-foreground">{p.sku}</td>
                      <td className="text-right">{p.units.toLocaleString()}</td>
                      <td className="text-right font-medium">{money(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </ChartCard>
        </>
      )}
    </div>
  );
};

export default AdminAnalyticsPage;
