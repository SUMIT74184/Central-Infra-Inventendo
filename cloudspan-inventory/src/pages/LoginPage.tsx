import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Mail, ArrowRight, Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import useAuthStore from "@/stores/authStore";
import AuthShell from "@/components/auth/AuthShell";
import PasswordInput from "@/components/auth/PasswordInput";
import ProviderButtons from "@/components/auth/ProviderButtons";
import { authErrorMessage, errorCode, homeFor, resendVerification } from "@/hooks/useAccount";
import { usePublicSettings } from "@/hooks/usePlatform";

interface LocationState {
  from?: { pathname: string };
  notice?: string;
  email?: string;
}

const LoginPage: React.FC = () => {
  const { login, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as LocationState;
  const { data: settings } = usePublicSettings();

  const [email, setEmail] = useState(state.email ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resending, setResending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNeedsVerification(false);
    try {
      await login(email.trim(), password);
      const role = useAuthStore.getState().user?.role;
      navigate(state.from?.pathname ?? homeFor(role), { replace: true });
    } catch (err) {
      setNeedsVerification(errorCode(err) === "email_not_verified");
      setError(authErrorMessage(err, "Sign-in failed. Please try again."));
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      await resendVerification(email.trim());
      toast.success("If your account still needs confirming, a new link is on its way.");
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  const signupsOpen = settings?.allowSignups !== false;

  return (
    <AuthShell
      title="Sign in"
      subtitle="Welcome back. Sign in to your InventoryOS workspace."
      footer={signupsOpen ? (
        <>New here? <Link to="/signup" className="text-primary hover:underline font-medium">Create an account</Link></>
      ) : (
        <>Need access? Ask your organization's admin to invite you.</>
      )}
    >
      {state.notice && (
        <p className="flex items-start gap-2 rounded-md border border-success/40 bg-success/5 px-3 py-2 text-sm text-foreground">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {state.notice}
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input id="email" type="email" autoComplete="email" autoFocus required value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="pl-9" />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link to="/forgot-password" state={{ email }} className="text-xs text-primary hover:underline">Forgot password?</Link>
          </div>
          <PasswordInput id="password" autoComplete="current-password" required value={password}
            onChange={(e) => setPassword(e.target.value)} placeholder="Your password" />
        </div>

        {error && (
          <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive space-y-2" role="alert">
            <p>{error}</p>
            {needsVerification && (
              <Button type="button" variant="outline" size="sm" onClick={resend} disabled={resending || !email}>
                {resending && <Loader2 className="h-3 w-3 mr-1 animate-spin" />} Send a new confirmation link
              </Button>
            )}
          </div>
        )}

        <Button type="submit" className="w-full h-11" disabled={isLoading || !email || !password}>
          {isLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ArrowRight className="h-4 w-4 mr-2" />}
          {isLoading ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <ProviderButtons label="Or continue with" disabled={isLoading} />
    </AuthShell>
  );
};

export default LoginPage;
