import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../api/client';

// ---------------------------------------------------------------- types

export interface Supplier {
  id: number;
  code: string;
  name: string;
  contactName?: string;
  email?: string;
  phone?: string;
  address?: string;
  taxId?: string;
  paymentTermsDays?: number;
  leadTimeDays?: number;
  notes?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SupplierPayload = Omit<Supplier, 'id' | 'active' | 'createdAt' | 'updatedAt'> & { active?: boolean };

export type PurchaseOrderStatus = 'DRAFT' | 'ORDERED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED';

export interface PurchaseOrderLine {
  id: number;
  sku: string;
  productName: string;
  quantityOrdered: number;
  quantityReceived: number;
  quantityOutstanding: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseOrder {
  id: number;
  poNumber: string;
  supplierId: number;
  supplierName: string;
  warehouseId: string;
  status: PurchaseOrderStatus;
  expectedDate?: string;
  notes?: string;
  currency: string;
  totalAmount: number;
  createdBy?: string;
  orderedAt?: string;
  receivedAt?: string;
  createdAt: string;
  updatedAt: string;
  lines: PurchaseOrderLine[];
}

export interface PurchaseOrderPayload {
  supplierId: number;
  warehouseId: string;
  expectedDate?: string;
  notes?: string;
  lines: { sku: string; quantity: number; unitCost?: number }[];
}

export interface ReceivePayload {
  receiptKey: string;
  lines: { lineId: number; quantity: number; batchNumber?: string; expiryDate?: string }[];
}

export interface StockReceipt {
  id: number;
  purchaseOrderId?: number;
  purchaseOrderLineId?: number;
  sku: string;
  warehouseId: string;
  quantity: number;
  unitCost?: number;
  batchNumber?: string;
  expiryDate?: string;
  receivedBy?: string;
  receivedAt: string;
}

export interface ImportResult {
  dryRun: boolean;
  totalRows: number;
  created: number;
  updated: number;
  failed: number;
  errors: { row: number; sku?: string; message: string }[];
}

/** Server error message, falling back to a generic one. */
export const apiError = (err: unknown, fallback: string): string => {
  const message = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return typeof message === 'string' && message ? message : fallback;
};

// ---------------------------------------------------------------- suppliers

export const useSuppliers = (includeInactive = false) =>
  useQuery<Supplier[]>({
    queryKey: ['suppliers', includeInactive],
    queryFn: async () => (await apiClient.get('/api/v1/suppliers', { params: { includeInactive } })).data,
  });

export const useSaveSupplier = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: SupplierPayload }) =>
      id ? apiClient.put(`/api/v1/suppliers/${id}`, payload) : apiClient.post('/api/v1/suppliers', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['suppliers'] }),
  });
};

export const useDeactivateSupplier = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiClient.delete(`/api/v1/suppliers/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['suppliers'] }),
  });
};

// ---------------------------------------------------------------- purchase orders

export const usePurchaseOrders = (status?: string) =>
  useQuery<PurchaseOrder[]>({
    queryKey: ['purchase-orders', status ?? 'all'],
    queryFn: async () =>
      (await apiClient.get('/api/v1/purchase-orders', { params: status ? { status } : {} })).data,
  });

export const usePurchaseOrderReceipts = (id?: number) =>
  useQuery<StockReceipt[]>({
    queryKey: ['purchase-orders', id, 'receipts'],
    queryFn: async () => (await apiClient.get(`/api/v1/purchase-orders/${id}/receipts`)).data,
    enabled: !!id,
  });

const usePoMutation = <T,>(fn: (arg: T) => Promise<unknown>) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['purchase-orders'] });
      // Receiving changes stock levels.
      qc.invalidateQueries({ queryKey: ['inventory'] });
    },
  });
};

export const useSavePurchaseOrder = () =>
  usePoMutation(({ id, payload }: { id?: number; payload: PurchaseOrderPayload }) =>
    id ? apiClient.put(`/api/v1/purchase-orders/${id}`, payload) : apiClient.post('/api/v1/purchase-orders', payload));

export const useSubmitPurchaseOrder = () =>
  usePoMutation((id: number) => apiClient.post(`/api/v1/purchase-orders/${id}/submit`));

export const useCancelPurchaseOrder = () =>
  usePoMutation((id: number) => apiClient.post(`/api/v1/purchase-orders/${id}/cancel`));

export const useDeletePurchaseOrder = () =>
  usePoMutation((id: number) => apiClient.delete(`/api/v1/purchase-orders/${id}`));

export const useReceivePurchaseOrder = () =>
  usePoMutation(({ id, payload }: { id: number; payload: ReceivePayload }) =>
    apiClient.post(`/api/v1/purchase-orders/${id}/receive`, payload));

// ---------------------------------------------------------------- batches / expiry

export const useSkuBatches = (sku?: string) =>
  useQuery<StockReceipt[]>({
    queryKey: ['inventory', sku, 'batches'],
    queryFn: async () => (await apiClient.get(`/api/v1/inventory/${encodeURIComponent(sku!)}/batches`)).data,
    enabled: !!sku,
  });

export const useExpiringBatches = (days = 30) =>
  useQuery<StockReceipt[]>({
    queryKey: ['inventory', 'expiring', days],
    queryFn: async () => (await apiClient.get('/api/v1/inventory/expiring', { params: { days } })).data,
  });

// ---------------------------------------------------------------- CSV

/** Downloads every product and stock level as a CSV that can be edited and imported again. */
export const downloadInventoryCsv = async () => {
  const res = await apiClient.get('/api/v1/inventory/export', { responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = `inventory-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

export const importInventoryCsv = async (file: File, dryRun: boolean): Promise<ImportResult> => {
  const form = new FormData();
  form.append('file', file);
  const res = await apiClient.post('/api/v1/inventory/import', form, {
    params: { dryRun },
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
};

/** A fresh idempotency key per receipt form, so a double click or retry adds stock once. */
export const newReceiptKey = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
