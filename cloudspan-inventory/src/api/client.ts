import axios from 'axios';
import { useAuthStore } from '../stores/authStore';
import { useApiQuotaStore } from '../stores/apiQuotaStore';

const apiClient = axios.create({
  baseURL: 'http://localhost:8000',
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('inv_access_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    // Inject X-Tenant-Id for downstream microservices that require it (e.g. Warehouse, Alert)
    try {
      const authStore = localStorage.getItem('inv-auth-store');
      if (authStore && config.headers) {
        const state = JSON.parse(authStore).state;
        if (state && state.tenantId) {
          config.headers['X-Tenant-Id'] = state.tenantId;
        }
      }
    } catch (e) {
      // ignore JSON parse errors
    }
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Track the tenant's daily API quota reported by the gateway on every metered response
const recordQuota = (headers: any) => {
  const used = headers?.['x-ratelimit-used'];
  const limit = headers?.['x-ratelimit-limit'];
  if (used !== undefined && limit !== undefined) {
    useApiQuotaStore.getState().setQuota(Number(used), Number(limit));
  }
};

apiClient.interceptors.response.use(
  (response) => {
    recordQuota(response.headers);
    return response;
  },
  (error) => {
    recordQuota(error.response?.headers);
    return Promise.reject(error);
  }
);

export default apiClient;
