import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../api/client';
import { useAuthStore } from '../stores/authStore';
import { toast } from 'sonner';

export interface InvoiceItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  orderId: string;
  tenantId: string;
  customerId: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  currency: string;
  status: 'DRAFT' | 'SENT' | 'PAID' | 'OVERDUE' | 'CANCELLED';
  dueDate: string;
  paymentId: string;
  items: InvoiceItem[];
  createdAt: string;
  updatedAt: string;
}

export type SubscriptionTier = 'BASIC' | 'STANDARD' | 'PREMIUM' | 'ENTERPRISE';

/** Mirrors PlanCatalog.Plan in tenant-service. A limit of -1 means unlimited. */
export interface Plan {
  tier: SubscriptionTier;
  name: string;
  monthlyPrice: number;
  maxUsers: number;
  maxTenants: number;
  maxWarehouses: number;
  maxSkus: number;
  maxStorageGb: number;
  apiCallsPerDay: number;
  apiAccess: boolean;
  advancedAnalytics: boolean;
  prioritySupport: boolean;
  customIntegrations: boolean;
  features: string[];
}

export const UNLIMITED = -1;
export const isUnlimited = (limit: number | null | undefined) => limit === UNLIMITED;
export const TIER_ORDER: SubscriptionTier[] = ['BASIC', 'STANDARD', 'PREMIUM', 'ENTERPRISE'];
export const tierRank = (tier: SubscriptionTier | null | undefined) => TIER_ORDER.indexOf(tier ?? 'BASIC');
export const formatLimit = (limit: number | null | undefined) =>
  limit === null || limit === undefined ? '—' : isUnlimited(limit) ? 'Unlimited' : limit.toLocaleString();

export const useBilling = () => {
  const queryClient = useQueryClient();
  const tenantId = useAuthStore((state) => state.tenantId);

  const getInvoices = async (): Promise<Invoice[]> => {
    if (!tenantId) return [];
    const response = await apiClient.get(`/api/billing/invoices`);
    return response.data;
  };

  const invoicesQuery = useQuery({
    queryKey: ['invoices', tenantId],
    queryFn: getInvoices,
    enabled: !!tenantId,
  });

  const tenantQuery = useQuery({
    queryKey: ['tenant-details', tenantId],
    queryFn: async () => {
      if (!tenantId) return null;
      const response = await apiClient.get(`/api/v1/tenants/${tenantId}`);
      return response.data;
    },
    enabled: !!tenantId,
  });

  const plansQuery = useQuery<Plan[]>({
    queryKey: ['subscription-plans'],
    queryFn: async () => {
      const response = await apiClient.get(`/api/v1/tenants/plans`);
      return response.data;
    },
    staleTime: 10 * 60 * 1000,
  });

  const usersQuery = useQuery({
    queryKey: ['tenant-users', tenantId],
    queryFn: async () => {
      const response = await apiClient.get(`/api/auth/users`);
      // The endpoint returns { tenantId, totalUsers, users }
      return Array.isArray(response.data) ? response.data : (response.data?.users ?? []);
    },
    enabled: !!tenantId,
  });

  const generateStandaloneInvoice = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiClient.post(`/api/billing/invoices/generate`, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Custom invoice generated successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to generate invoice');
    }
  });

  const initiatePaymentMutation = useMutation({
    mutationFn: async (payload: { orderId: string, amount: number, currency: string, gateway: 'STRIPE' | 'RAZORPAY', description: string }) => {
      const response = await apiClient.post(`/api/billing/payments/initiate`, payload);
      return response.data;
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to initiate payment');
    }
  });

  const updateSubscriptionMutation = useMutation({
    mutationFn: async (tier: SubscriptionTier) => {
      const response = await apiClient.patch(`/api/v1/tenants/${tenantId}/subscription?tier=${tier}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant-details'] });
      queryClient.invalidateQueries({ queryKey: ['tenant-plan'] });
      toast.success('Subscription plan updated successfully!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to update subscription');
    }
  });

  return {
    invoices: invoicesQuery.data || [],
    isLoadingInvoices: invoicesQuery.isLoading,
    invoicesError: invoicesQuery.error,
    tenantDetails: tenantQuery.data || null,
    plans: plansQuery.data || [],
    isLoadingPlans: plansQuery.isLoading,
    isLoadingTenant: tenantQuery.isLoading,
    teamMembers: usersQuery.data || [],
    isLoadingTeam: usersQuery.isLoading,
    refreshInvoices: () => queryClient.invalidateQueries({ queryKey: ['invoices'] }),
    generateInvoice: generateStandaloneInvoice.mutateAsync,
    isGeneratingInvoice: generateStandaloneInvoice.isPending,
    initiatePayment: initiatePaymentMutation.mutateAsync,
    isInitiatingPayment: initiatePaymentMutation.isPending,
    updateSubscription: updateSubscriptionMutation.mutateAsync,
    isUpdatingSubscription: updateSubscriptionMutation.isPending
  };
};
