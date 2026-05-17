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

  const usersQuery = useQuery({
    queryKey: ['tenant-users', tenantId],
    queryFn: async () => {
      const response = await apiClient.get(`/api/auth/users`);
      return response.data;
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
    mutationFn: async (tier: 'BASIC' | 'STANDARD' | 'PREMIUM' | 'ENTERPRISE') => {
      const response = await apiClient.patch(`/api/v1/tenants/${tenantId}/subscription?tier=${tier}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant-details', tenantId] });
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
