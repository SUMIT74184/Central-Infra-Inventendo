import { create } from "zustand";
import { persist } from "zustand/middleware";
import apiClient from "../api/client";

export type UserRole = "super_admin" | "admin" | "tenant";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  tenantId?: string;
  tenantName?: string;
  /** false until the person confirms their email (only tracked when the server can send email). */
  emailVerified?: boolean;
}

/** What /login, /register and /invitations/accept return. */
export interface AuthResponseData {
  accessToken?: string;
  userId: string;
  email: string;
  tenantId?: string;
  roles?: string[];
  firstName?: string;
  lastName?: string;
  emailVerified?: boolean;
  verificationRequired?: boolean;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  tenantId: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  /** Signs up; signs in straight away unless the email must be confirmed first. */
  register: (payload: RegisterPayload) => Promise<AuthResponseData>;
  /** Stores the session from a login-style response. */
  signIn: (data: AuthResponseData) => void;
  markEmailVerified: () => void;
  logout: () => Promise<void>;
  setUser: (user: AuthUser, token: string) => void;
  setTenantId: (tenantId: string | null) => void;
}

/** Public sign-up: creates a new organization with this person as its admin. */
export interface RegisterPayload {
  firstName: string;
  lastName?: string;
  email: string;
  password: string;
  organizationName: string;
}

/** Map backend roles array to a single frontend UserRole */
const mapRole = (roles: string[]): UserRole => {
  if (roles.includes("SUPER_ADMIN") || roles.includes("ROLE_SUPER_ADMIN")) return "super_admin";
  if (roles.includes("TENANT_ADMIN") || roles.includes("ROLE_ADMIN")) return "admin";
  return "tenant";
};

const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      tenantId: null,
      isAuthenticated: false,
      isLoading: false,

      signIn: (data: AuthResponseData) => {
        if (!data.accessToken) return;
        const user: AuthUser = {
          id: data.userId,
          email: data.email,
          name: `${data.firstName ?? ""} ${data.lastName ?? ""}`.trim() || data.email.split("@")[0],
          role: mapRole(data.roles ?? []),
          tenantId: data.tenantId,
          emailVerified: data.emailVerified ?? true,
        };
        // Stored for the request interceptor
        localStorage.setItem("inv_access_token", data.accessToken);
        set({ user, accessToken: data.accessToken, tenantId: data.tenantId ?? null, isAuthenticated: true });
      },

      markEmailVerified: () => {
        const user = get().user;
        if (user) set({ user: { ...user, emailVerified: true } });
      },

      login: async (email: string, password: string) => {
        set({ isLoading: true });
        try {
          const res = await apiClient.post("/api/auth/login", { email, password });
          get().signIn(res.data);
          set({ isLoading: false });
        } catch (err) {
          set({ isLoading: false });
          throw err;
        }
      },

      register: async (payload: RegisterPayload) => {
        set({ isLoading: true });
        try {
          const res = await apiClient.post("/api/auth/register", payload);
          get().signIn(res.data);
          set({ isLoading: false });
          return res.data as AuthResponseData;
        } catch (err) {
          set({ isLoading: false });
          throw err;
        }
      },

      logout: async () => {
        const token = get().accessToken;
        if (token) {
          try {
            await apiClient.post("/api/auth/logout", null, {
              headers: { Authorization: `Bearer ${token}` },
            });
          } catch {
            // ignore — still clear local state
          }
        }
        localStorage.removeItem("inv_access_token");
        set({ user: null, accessToken: null, tenantId: null, isAuthenticated: false });
      },

      setUser: (user: AuthUser, token: string) => {
        localStorage.setItem("inv_access_token", token);
        set({ user, accessToken: token, tenantId: user.tenantId ?? null, isAuthenticated: true });
      },

      setTenantId: (tenantId: string | null) => {
        set({ tenantId });
      },
    }),
    {
      name: "inv-auth-store",
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        tenantId: state.tenantId,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

export default useAuthStore;

// Named export for backwards compatibility with existing code using `useAuthStore`
export { useAuthStore };
