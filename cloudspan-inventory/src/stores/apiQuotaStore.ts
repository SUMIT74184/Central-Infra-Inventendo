import { create } from "zustand";

/** Latest daily API quota reported by the gateway (X-RateLimit-* headers). limit -1 = unlimited. */
interface ApiQuotaState {
  used: number | null;
  limit: number | null;
  setQuota: (used: number, limit: number) => void;
}

export const useApiQuotaStore = create<ApiQuotaState>()((set) => ({
  used: null,
  limit: null,
  setQuota: (used, limit) => set({ used, limit }),
}));
