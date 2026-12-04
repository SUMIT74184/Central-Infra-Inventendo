import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuthStore } from "@/stores/authStore";
import { Loader2, Package, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

// Helper function to decode JWT payload without external library
const decodeJwt = (token: string) => {
  try {
    const base64Url = token.split(".")[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      window.atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch (e) {
    console.error("Failed to decode JWT:", e);
    return null;
  }
};

const mapRole = (roles: string[]): "super_admin" | "admin" | "tenant" => {
  if (roles.includes("SUPER_ADMIN") || roles.includes("ROLE_SUPER_ADMIN")) return "super_admin";
  if (roles.includes("TENANT_ADMIN") || roles.includes("ROLE_ADMIN")) return "admin";
  return "tenant";
};

const AuthCallbackPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const setUser = useAuthStore((state) => state.setUser);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Tokens arrive in the URL fragment (never sent to servers); query parameters are the old format.
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const accessToken = fragment.get("access_token") ?? searchParams.get("access_token");
    const refreshToken = fragment.get("refresh_token") ?? searchParams.get("refresh_token");
    // Remove the tokens from the address bar and browser history.
    window.history.replaceState(null, "", window.location.pathname);

    if (!accessToken) {
      setError("No access token provided. Authentication failed.");
      return;
    }

    const decoded = decodeJwt(accessToken);
    if (!decoded) {
      setError("Failed to decode authentication token.");
      return;
    }

    try {
      // Map token claims to standard user structure
      const user = {
        id: decoded.userId,
        email: decoded.sub,
        name: decoded.firstName || decoded.sub.split("@")[0],
        role: mapRole(decoded.roles || []),
        tenantId: decoded.tenantId,
      };

      // Store credentials in zustand and localStorage
      setUser(user, accessToken);

      // Store refresh token in localStorage for session persistence
      if (refreshToken) {
        localStorage.setItem("inv_refresh_token", refreshToken);
      }

      // Navigate to dashboard based on role
      const targetRoute =
        user.role === "super_admin"
          ? "/super-admin"
          : user.role === "admin"
          ? "/admin"
          : "/dashboard";

      navigate(targetRoute, { replace: true });
    } catch (e) {
      console.error(e);
      setError("An unexpected error occurred during user login setup.");
    }
  }, [searchParams, setUser, navigate]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-md space-y-6 text-center border p-8 rounded-2xl bg-card shadow-lg animate-fade-in">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 mx-auto text-destructive">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-foreground">Authentication Error</h2>
            <p className="text-sm text-muted-foreground">{error}</p>
          </div>
          <Button onClick={() => navigate("/login")} className="w-full h-11" size="lg">
            Return to Login
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background to-muted/30">
      <div className="w-full max-w-md space-y-8 text-center border border-muted/50 p-8 rounded-2xl bg-card/50 backdrop-blur-md shadow-xl animate-fade-in">
        <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary mx-auto shadow-md">
          <Package className="h-8 w-8 text-primary-foreground animate-pulse" />
        </div>
        <div className="space-y-3">
          <h2 className="text-2xl font-bold text-foreground tracking-tight">Completing Sign In</h2>
          <p className="text-sm text-muted-foreground max-w-xs mx-auto">
            Securely authenticating and preparing your InventoryOS workspace...
          </p>
        </div>
        <div className="flex justify-center pt-2">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </div>
    </div>
  );
};

export default AuthCallbackPage;
