import { ModeToggle } from "@/components/ModeToggle";
import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Package, User, Mail, Lock, Building2, ArrowRight, Loader2, CheckCircle2, Shield } from "lucide-react";
import useAuthStore, { RegisterPayload } from "@/stores/authStore";
import apiClient from "@/api/client";
import { toast } from "sonner";
import { API_BASE_URL } from '@/api/client';

const SignupPage: React.FC = () => {
  const { register, isLoading } = useAuthStore();
  const navigate = useNavigate();

  const handleProviderLogin = (provider: "google" | "facebook") => {
    document.cookie = `oauth_role=${roleToggle}; path=/; max-age=300; SameSite=Lax`;
    window.location.href = `${API_BASE_URL}/oauth2/authorization/${provider}`;
  };

  const [roleToggle, setRoleToggle] = useState<"tenant" | "admin">("tenant");
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirmPassword: "",
    tenantId: "",
  });
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }

    try {
      let tenantCode = form.tenantId;
      let orgCode = "";

      if (roleToggle === "admin") {
        // 1. First register Organization & default Tenant in tenant-db
        const orgRes = await apiClient.post("/api/v1/tenants/organization/register", {
          name: form.tenantId, // Treated as Company Name
          contactEmail: form.email,
        });
        orgCode = orgRes.data.orgCode;
        tenantCode = orgRes.data.tenantCode;
      } else {
        // 2. Resolve parent orgCode from tenant ID for standard staff
        orgCode = form.tenantId.includes("-")
          ? form.tenantId.slice(0, form.tenantId.lastIndexOf("-"))
          : "";
      }

      const payload: RegisterPayload = {
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        password: form.password,
        tenantId: tenantCode,
        orgId: orgCode,
        roles: [roleToggle === "admin" ? "TENANT_ADMIN" : "STAFF"],
      };

      await register(payload);
      setDone(true);
      toast.success("Account created! Please sign in.");
      setTimeout(() => navigate("/login"), 2000);
    } catch (err: unknown) {
      const msg =
         (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        "Registration failed. Please try again.";
      setError(msg);
    }
  };

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <CheckCircle2 className="h-16 w-16 text-success mx-auto animate-bounce" />
          <h2 className="text-3xl font-medium text-foreground">Account Created!</h2>
          <p className="text-muted-foreground">Redirecting you to login…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex">
      {/* Left Panel */}
      <div className="auth-panel">
        <div className="flex items-center gap-3">
          <Package className="h-8 w-8" />
          <span className="text-xl font-bold">InventoryOS</span>
        </div>
        <div className="space-y-4">
          <h1 className="text-5xl font-medium tracking-tight leading-tight">
            Set up your <span className="text-primary">workspace.</span>
          </h1>
          <p className="text-muted-foreground text-lg">
            Create your account and connect your warehouse operations to a powerful multi-tenant inventory platform.
          </p>
        </div>
        <p className="text-muted-foreground text-sm">© 2026 InventoryOS</p>
      </div>

      {/* Right Panel — Form */}
      <div className="flex-1 flex items-center justify-center px-4 py-8 sm:p-8">
        <div className="w-full max-w-lg rounded-xl border bg-card p-5 sm:p-8 space-y-6">
          <div className="flex justify-end"><ModeToggle /></div>
          <div className="space-y-2">
            <div className="lg:hidden flex justify-center mb-4">
              <Package className="h-10 w-10 text-primary" />
            </div>
            <h2 className="text-3xl font-medium text-foreground">Create your account</h2>
            <p className="text-muted-foreground">Fill in your details to get started</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label className="text-foreground">Register As</Label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-secondary rounded-lg border">
                <button
                  type="button"
                  onClick={() => setRoleToggle("tenant")}
                  className={`py-2 text-xs font-semibold rounded-md transition-all flex items-center justify-center gap-1.5 ${
                    roleToggle === "tenant"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Package className="h-3.5 w-3.5" /> Standard Tenant
                </button>
                <button
                  type="button"
                  onClick={() => setRoleToggle("admin")}
                  className={`py-2 text-xs font-semibold rounded-md transition-all flex items-center justify-center gap-1.5 ${
                    roleToggle === "admin"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" /> Company Admin
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="firstName">First Name</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="firstName"
                    name="firstName"
                    value={form.firstName}
                    onChange={handleChange}
                    placeholder="John"
                    className="pl-9"
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last Name</Label>
                <Input
                  id="lastName"
                  name="lastName"
                  value={form.lastName}
                  onChange={handleChange}
                  placeholder="Doe"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="john@company.com"
                  className="pl-9"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="tenantId">
                {roleToggle === "admin" ? "Company / Organization Name" : "Tenant ID"}
              </Label>
              <div className="relative">
                <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="tenantId"
                  name="tenantId"
                  value={form.tenantId}
                  onChange={handleChange}
                  placeholder={roleToggle === "admin" ? "e.g. Mumbai Logistics" : "your-company-id"}
                  className="pl-9"
                  required
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {roleToggle === "admin"
                  ? "This will register your organization on the platform."
                  : "Contact your admin for the Tenant ID."}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  name="password"
                  type="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Min. 8 characters"
                  className="pl-9"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  placeholder="Repeat your password"
                  className="pl-9"
                  required
                />
              </div>
            </div>

            {error && (
              <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2">{error}</p>
            )}

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4 mr-2" />
              )}
              {isLoading ? "Creating Account…" : "Create Account"}
            </Button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">Or sign up with</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              onClick={() => handleProviderLogin("google")}
              disabled={isLoading}
              className="h-11"
            >
              <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
              </svg>
              Google
            </Button>
            <Button
              variant="outline"
              onClick={() => handleProviderLogin("facebook")}
              disabled={isLoading}
              className="h-11"
            >
              <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" fill="#1877F2">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
              </svg>
              Facebook
            </Button>
          </div>

          <p className="text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link to="/login" className="text-primary hover:underline font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default SignupPage;
