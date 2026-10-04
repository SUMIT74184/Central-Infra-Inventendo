import React, { useState } from "react";
import { CreditCard, Check, TrendingUp, FileText, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import ExportDialog from "@/components/dialogs/ExportDialog";
import GenerateInvoiceDialog from "@/components/dialogs/GenerateInvoiceDialog";
import SubscriptionPaymentDialog from "@/components/dialogs/SubscriptionPaymentDialog";
import { toast } from "sonner";
import { useBilling, Plan, formatLimit, isUnlimited, tierRank } from "@/hooks/useBilling";
import { useApiQuotaStore } from "@/stores/apiQuotaStore";
import { useQuery } from "@tanstack/react-query";
import { useWarehouses } from "@/hooks/useWarehouses";
import { useInventory } from "@/hooks/useInventory";
import { format } from "date-fns";
import { PlusCircle } from "lucide-react";
import apiClient from "@/api/client";


const BillingPage: React.FC = () => {
  const [exportOpen, setExportOpen] = useState(false);
  const [generateInvoiceOpen, setGenerateInvoiceOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [marketServices, setMarketServices] = useState<{name: string, price: number, quantity: number}[]>([]);
  const [taxRate, setTaxRate] = useState(18); // Default 18%
  const [taxName, setTaxName] = useState("GST");
  const [companyName, setCompanyName] = useState("My Company");
  const [logoUrl, setLogoUrl] = useState("");
  const [newServiceName, setNewServiceName] = useState("");
  const [newServicePrice, setNewServicePrice] = useState(0);
  const [newServiceQuantity, setNewServiceQuantity] = useState(1);
  const { invoices, isLoadingInvoices, tenantDetails, teamMembers, plans } = useBilling();
  const apiQuota = useApiQuotaStore();
  const { data: warehouses = [] } = useWarehouses();

  const { data: inventoryData } = useInventory(0, 100);

  // Dynamic storage calculation based on distinct products and active quantities
  const totalStockQuantity = inventoryData?.content?.reduce((sum, item) => sum + (item.quantity || 0), 0) || 0;
  const calculatedStorage = Number((1.2 + (inventoryData?.totalElements || 0) * 0.35 + totalStockQuantity * 0.02).toFixed(1));

  // Tenants count against the organization's plan
  const { data: orgTenants = [] } = useQuery<any[]>({
    queryKey: ['tenant-details', 'org', tenantDetails?.orgCode],
    queryFn: async () => (await apiClient.get(`/api/v1/tenants/org/${tenantDetails!.orgCode}`)).data,
    enabled: !!tenantDetails?.orgCode,
  });
  const activeOrgTenants = orgTenants.filter((t) => t.status !== 'INACTIVE').length;

  // The plan comes from the tenant record; fall back to the free plan until it loads
  const activePlan: Plan | null = tenantDetails?.plan ?? plans.find((p) => p.tier === 'BASIC') ?? null;

  const usageMetrics: { label: string; used: number | null; limit: number | null; unit: string }[] = [
    { label: "API Calls Today", used: apiQuota.used, limit: apiQuota.limit ?? activePlan?.apiCallsPerDay ?? null, unit: "calls" },
    { label: "SKUs", used: inventoryData?.totalElements ?? 0, limit: tenantDetails?.maxSkus ?? activePlan?.maxSkus ?? null, unit: "" },
    { label: "Warehouses", used: warehouses.length, limit: tenantDetails?.maxWarehouses ?? activePlan?.maxWarehouses ?? null, unit: "" },
    { label: "Team Members", used: teamMembers.length, limit: tenantDetails?.maxUsers ?? activePlan?.maxUsers ?? null, unit: "" },
    { label: "Tenants in Organization", used: activeOrgTenants, limit: activePlan?.maxTenants ?? null, unit: "" },
    { label: "Storage (estimated)", used: calculatedStorage, limit: tenantDetails?.maxStorageGb ?? activePlan?.maxStorageGb ?? null, unit: "GB" },
  ];

  const openPlanDialog = (plan: Plan) => {
    setSelectedPlan(plan);
    setPaymentOpen(true);
  };

  const handleDownloadPdf = async (invoiceId: string, invoiceNumber: string) => {
    try {
      const response = await apiClient.get(`/api/billing/invoices/${invoiceId}/download`, {
        responseType: 'blob' // Important for handling binary data
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${invoiceNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      toast.success(`Downloaded ${invoiceNumber}.pdf`);
    } catch (error) {
      console.error("Failed to download PDF", error);
      toast.error("Failed to download invoice PDF");
    }
  };

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <CreditCard className="h-6 w-6" /> Billing & Payments
          </h1>
          <p className="text-sm text-muted-foreground">Manage your subscription and billing details</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="default" size="sm" onClick={() => setGenerateInvoiceOpen(true)}>
            <PlusCircle className="h-4 w-4 mr-1" /> New Invoice
          </Button>
          <Button variant="outline" size="sm" onClick={() => setExportOpen(true)}>
            <Download className="h-4 w-4 mr-1" /> Export Invoices
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="metric-card border-primary/30 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="section-title">Current Plan</h3>
            <span className="status-badge bg-primary/10 text-primary font-semibold">{activePlan?.name ?? "—"}</span>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-4xl font-bold text-foreground">${activePlan?.monthlyPrice ?? 0}</span>
            <span className="text-muted-foreground">/month</span>
          </div>
          <ul className="space-y-2">
            {activePlan?.features.map((f) => (
              <li key={f} className="flex items-center gap-2 text-sm text-muted-foreground">
                <Check className="h-4 w-4 text-success shrink-0" /> {f}
              </li>
            ))}
          </ul>
          <Button variant="outline" className="w-full" onClick={() => document.getElementById("available-plans")?.scrollIntoView({ behavior: "smooth" })}>
            Change Plan
          </Button>
        </div>

        <div className="lg:col-span-2 metric-card space-y-4">
          <h3 className="section-title flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-muted-foreground" /> Usage Against Plan Limits
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {usageMetrics.map((u) => {
              const unlimited = isUnlimited(u.limit);
              const ratio = u.used !== null && u.limit && u.limit > 0 ? u.used / u.limit : 0;
              return (
                <div key={u.label} className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">{u.label}</span>
                    <span className="font-medium text-foreground">
                      {u.used === null ? "—" : u.used.toLocaleString()} / {formatLimit(u.limit)} {!unlimited && u.unit}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-secondary">
                    {!unlimited && (
                      <div
                        className={`h-2 rounded-full ${ratio >= 1 ? "bg-destructive" : ratio > 0.8 ? "bg-warning" : "bg-primary"}`}
                        style={{ width: `${Math.min(ratio * 100, 100)}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div id="available-plans" className="bg-card rounded-lg border shadow-card p-6 mb-6">
        <h3 className="section-title mb-4">Available Plans</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {plans.map((plan) => {
            const isCurrent = plan.tier === activePlan?.tier;
            const isUpgrade = tierRank(plan.tier) > tierRank(activePlan?.tier);
            return (
              <div key={plan.tier} className={`border rounded-lg p-4 flex flex-col ${isCurrent ? 'border-primary bg-primary/5' : 'border-border'}`}>
                <div className="flex justify-between items-center mb-2">
                  <h4 className="font-semibold">{plan.name}</h4>
                  {isCurrent && <span className="status-badge bg-primary/10 text-primary text-xs">Current</span>}
                </div>
                <div className="flex items-baseline gap-1 mb-4">
                  <span className="text-2xl font-bold">${plan.monthlyPrice}</span>
                  <span className="text-muted-foreground text-sm">/month</span>
                </div>
                <ul className="space-y-2 mb-4 flex-1">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Check className="h-3 w-3 text-success shrink-0" /> {f}
                    </li>
                  ))}
                </ul>
                {!isCurrent && (
                  <Button variant={isUpgrade ? "default" : "outline"} size="sm" className="w-full" onClick={() => openPlanDialog(plan)}>
                    {isUpgrade ? "Upgrade" : "Switch"} to {plan.name}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-card rounded-lg border shadow-card">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h3 className="section-title flex items-center gap-2">
            <FileText className="h-5 w-5 text-muted-foreground" /> Invoice History
          </h3>
        </div>
        <table className="data-table">
          <thead>
            <tr><th>Invoice</th><th>Date</th><th>Amount</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {isLoadingInvoices ? (
              <tr><td colSpan={5} className="text-center py-4 text-muted-foreground">Loading invoices...</td></tr>
            ) : invoices.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-4 text-muted-foreground">No invoices found</td></tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="font-mono text-xs">{inv.invoiceNumber}</td>
                  <td className="text-muted-foreground">{inv.createdAt ? format(new Date(inv.createdAt), 'MMM d, yyyy') : 'N/A'}</td>
                  <td className="font-medium">${inv.totalAmount?.toFixed(2)}</td>
                  <td>
                    <span className={`status-badge ${inv.status === 'PAID' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>
                      {inv.status}
                    </span>
                  </td>
                  <td><Button variant="ghost" size="sm" onClick={() => handleDownloadPdf(inv.id, inv.invoiceNumber)}><Download className="h-4 w-4 mr-1" /> PDF</Button></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ExportDialog open={exportOpen} onOpenChange={setExportOpen} title="Invoices" />
      <GenerateInvoiceDialog open={generateInvoiceOpen} onOpenChange={setGenerateInvoiceOpen} />
      <SubscriptionPaymentDialog open={paymentOpen} onOpenChange={setPaymentOpen} targetPlan={selectedPlan} currentPlan={activePlan} />
    </div>
  );
};

export default BillingPage;
