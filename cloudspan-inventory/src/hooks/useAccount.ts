import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import apiClient from "@/api/client";

// ---------------------------------------------------------------- types

export interface AuthOptions {
  /** Social sign-in providers that are actually configured on this installation. */
  providers: ("google" | "facebook")[];
  /** Whether the server can send email (SMTP configured). */
  emailEnabled: boolean;
  emailVerificationRequired: boolean;
  passwordMinLength: number;
  passwordRequireComplexity: boolean;
}

export type InviteRole = "TENANT_ADMIN" | "MANAGER" | "STAFF" | "VIEWER";

export interface Invitation {
  id: string;
  email: string;
  tenantId: string;
  tenantName?: string;
  role: InviteRole;
  invitedBy: string;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
  inviteUrl?: string;
  emailSent?: boolean;
}

/** Login, sign-up and invitation acceptance all answer with this. */
export interface AuthResponse {
  accessToken?: string;
  refreshToken?: string;
  userId: string;
  email: string;
  tenantId?: string;
  roles: string[];
  firstName?: string;
  lastName?: string;
  emailVerified: boolean;
  verificationRequired?: boolean;
}

/** Where each kind of user lands after signing in. */
export const homeFor = (role?: string): string =>
  role === "super_admin" ? "/super-admin" : role === "admin" ? "/admin" : "/dashboard";

// ---------------------------------------------------------------- errors

/** A message a person can act on, from any API error. */
export const authErrorMessage = (err: unknown, fallback = "Something went wrong. Please try again."): string => {
  const e = err as { response?: { status: number; data?: { message?: unknown; error?: unknown } } };
  if (!e?.response) return "Can't reach the server. Check your connection and try again.";
  const { status, data } = e.response;
  const message = typeof data?.message === "string" ? data.message : "";
  if (status === 429) return "Too many attempts. Wait a minute, then try again.";
  if (status === 400 && message === "Invalid credentials") return "That email and password don't match. Check them and try again.";
  if (status === 503 && data?.error === "maintenance") return message || "We're doing maintenance. Please try again shortly.";
  if (status >= 500) return "Something went wrong on our side. Please try again in a moment.";
  return message || fallback;
};

export const errorCode = (err: unknown): string | undefined => {
  const code = (err as { response?: { data?: { error?: unknown } } })?.response?.data?.error;
  return typeof code === "string" ? code : undefined;
};

/** Tokens in links arrive in the URL fragment (#token=...), which browsers never send to servers. */
export const tokenFromUrl = (): string => {
  const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token");
  return fromHash ?? new URLSearchParams(window.location.search).get("token") ?? "";
};

/** Returns problems with a password under the server's policy (empty when fine). */
export const passwordProblems = (password: string, options?: AuthOptions): string[] => {
  const min = options?.passwordMinLength ?? 8;
  const problems: string[] = [];
  if (password.length < min) problems.push(`at least ${min} characters`);
  if (options?.passwordRequireComplexity) {
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password)) problems.push("upper- and lower-case letters");
    if (!/\d/.test(password)) problems.push("a number");
    if (!/[^A-Za-z0-9]/.test(password)) problems.push("a symbol");
  }
  return problems;
};

// ---------------------------------------------------------------- public account endpoints

export const useAuthOptions = () =>
  useQuery<AuthOptions>({
    queryKey: ["auth", "options"],
    queryFn: async () => (await apiClient.get("/api/auth/options")).data,
    staleTime: 5 * 60_000,
    retry: 1,
  });

export const requestPasswordReset = (email: string) => apiClient.post("/api/auth/password/forgot", { email });
export const resetPassword = (token: string, newPassword: string) =>
  apiClient.post("/api/auth/password/reset", { token, newPassword });
export const verifyEmail = (token: string) => apiClient.post("/api/auth/email/verify", { token });
export const resendVerification = (email: string) => apiClient.post("/api/auth/email/resend", { email });

export const previewInvitation = async (token: string): Promise<Invitation> =>
  (await apiClient.get("/api/auth/invitations/preview", { params: { token } })).data;

export const acceptInvitation = async (payload: { token: string; firstName: string; lastName?: string; password: string }): Promise<AuthResponse> =>
  (await apiClient.post("/api/auth/invitations/accept", payload)).data;

// ---------------------------------------------------------------- invitations (admins)

export const usePendingInvitations = () =>
  useQuery<Invitation[]>({
    queryKey: ["invitations"],
    queryFn: async () => (await apiClient.get("/api/auth/invitations")).data,
  });

export const useInviteUser = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { email: string; role: InviteRole; tenantId?: string }): Promise<Invitation> =>
      (await apiClient.post("/api/auth/invitations", payload)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["invitations"] }),
  });
};

export const useRevokeInvitation = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/api/auth/invitations/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["invitations"] }),
  });
};
