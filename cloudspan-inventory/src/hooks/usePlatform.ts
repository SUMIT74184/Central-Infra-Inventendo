import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import apiClient from "@/api/client";
import { Plan, SubscriptionTier } from "@/hooks/useBilling";

/** Super-admin data: every endpoint here is platform-wide and requires SUPER_ADMIN. */

export interface PublicSettings {
  platformName: string;
  supportEmail: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  announcementEnabled: boolean;
  announcementMessage: string | null;
  announcementLevel: "info" | "warning" | "critical";
  allowSignups: boolean;
  /** "self-hosted" (no billing, no super-admin) or "cloud". */
  edition: "self-hosted" | "cloud";
  billingEnabled: boolean;
  passwordMinLength: number;
  passwordRequireComplexity: boolean;
  aiAssistantEnabled: boolean;
}

export interface PlatformSettings extends PublicSettings {
  id: number;
  defaultTier: SubscriptionTier;
  trialDays: number;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface AuditEvent {
  id: number;
  actor: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

export interface ServiceHealth {
  key: string;
  name: string;
  status: "healthy" | "degraded" | "down";
  latencyMs: number | null;
  detail: string;
}

export interface SystemHealth {
  checkedAt: string;
  services: ServiceHealth[];
  database: { connections?: number; maxConnections?: number; version?: string; databases?: { name: string; bytes: number }[]; error?: string };
  host: { processors: number; loadAverage: number; cpuLoad?: number; memoryTotalBytes?: number; memoryFreeBytes?: number; jvmHeapUsedBytes: number; jvmHeapMaxBytes: number; uptimeSeconds: number };
}

export interface Subscription {
  orgCode: string;
  name: string;
  contactEmail: string;
  tier: SubscriptionTier;
  plan: string;
  mrr: number;
  tenants: number;
  activeTenants: number;
  status: string;
  trial: boolean;
  trialEndsAt: string | null;
  since: string | null;
  createdAt: string | null;
}

const get = async <T,>(url: string, params?: Record<string, unknown>): Promise<T> => (await apiClient.get(url, { params })).data;

/** Background refresh for live dashboards. */
const LIVE = { refetchInterval: 30_000 };

/** Which edition the server runs. Until it is known, assume self-hosted (hides billing rather than flashing it). */
export const useEdition = () => {
  const { data, isError } = usePublicSettings();
  const edition = data?.edition ?? "self-hosted";
  return { edition, isCloud: edition === "cloud", billingEnabled: data?.billingEnabled ?? false, loaded: !!data || isError };
};

export const usePublicSettings = () =>
  useQuery<PublicSettings>({
    queryKey: ["platform", "public-settings"],
    queryFn: () => get("/api/v1/tenants/platform/public-settings"),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

export const usePlatformSettings = () =>
  useQuery<PlatformSettings>({ queryKey: ["platform", "settings"], queryFn: () => get("/api/v1/tenants/platform/settings") });

export const useSystemHealth = () =>
  useQuery<SystemHealth>({ queryKey: ["platform", "health"], queryFn: () => get("/api/v1/tenants/platform/health"), ...LIVE });

export const usePlatformAnalytics = (days: number) =>
  useQuery<any>({ queryKey: ["platform-analytics", days], queryFn: () => get("/api/v1/tenants/analytics", { days }), ...LIVE });

export const useSubscriptions = () =>
  useQuery<Subscription[]>({ queryKey: ["platform", "subscriptions"], queryFn: () => get("/api/v1/tenants/platform/subscriptions") });

export const useAuditLog = (limit = 100) =>
  useQuery<AuditEvent[]>({ queryKey: ["platform", "audit", limit], queryFn: () => get("/api/v1/tenants/platform/audit", { limit }) });

export const useUserStats = () =>
  useQuery<any>({ queryKey: ["platform", "user-stats"], queryFn: () => get("/api/auth/admin/stats"), ...LIVE });

export const useInventoryStats = () =>
  useQuery<any>({ queryKey: ["platform", "inventory-stats"], queryFn: () => get("/api/v1/inventory/admin/stats"), ...LIVE });

export const useWarehouseStats = () =>
  useQuery<any>({ queryKey: ["platform", "warehouse-stats"], queryFn: () => get("/api/v1/warehouses/admin/stats"), ...LIVE });

export const useOrderStats = () =>
  useQuery<any>({ queryKey: ["platform", "order-stats"], queryFn: () => get("/api/orders/admin/stats"), ...LIVE });

export const usePaymentLedger = () =>
  useQuery<any>({ queryKey: ["platform", "payments"], queryFn: () => get("/api/billing/admin/payments") });

export const useAllTenants = (enabled = true) =>
  useQuery<any[]>({ queryKey: ["platform", "tenants"], queryFn: () => get("/api/v1/tenants"), enabled });

const errorMessage = (e: any, fallback: string) => e?.response?.data?.message || fallback;

export const useUpdateSettings = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (settings: PlatformSettings) => (await apiClient.put("/api/v1/tenants/platform/settings", settings)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform"] });
      toast.success("Settings saved");
    },
    onError: (e) => toast.error(errorMessage(e, "Failed to save settings")),
  });
};

export const useUpdatePlan = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (plan: Plan) => (await apiClient.put(`/api/v1/tenants/platform/plans/${plan.tier}`, plan)).data,
    onSuccess: (plan: Plan) => {
      qc.invalidateQueries({ queryKey: ["subscription-plans"] });
      qc.invalidateQueries({ queryKey: ["platform"] });
      qc.invalidateQueries({ queryKey: ["tenant-details"] });
      toast.success(`${plan.name} plan saved and applied to its tenants`);
    },
    onError: (e) => toast.error(errorMessage(e, "Failed to save plan")),
  });
};

export const useResetPlan = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (tier: SubscriptionTier) => (await apiClient.post(`/api/v1/tenants/platform/plans/${tier}/reset`)).data,
    onSuccess: (plan: Plan) => {
      qc.invalidateQueries({ queryKey: ["subscription-plans"] });
      qc.invalidateQueries({ queryKey: ["platform"] });
      toast.success(`${plan.name} plan reset to defaults`);
    },
    onError: (e) => toast.error(errorMessage(e, "Failed to reset plan")),
  });
};

export const formatBytes = (bytes?: number | null) => {
  if (bytes === undefined || bytes === null) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(value >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
};

export const formatDuration = (seconds: number) => {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
};
