import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Mail, Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AuthShell from "@/components/auth/AuthShell";
import { authErrorMessage, requestPasswordReset, useAuthOptions } from "@/hooks/useAccount";

const ForgotPasswordPage: React.FC = () => {
  const location = useLocation();
  const { data: options } = useAuthOptions();
  const [email, setEmail] = useState(((location.state ?? {}) as { email?: string }).email ?? "");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const back = <Link to="/login" className="text-primary hover:underline font-medium">Back to sign in</Link>;

  if (sent) {
    return (
      <AuthShell title="Check your inbox" footer={back}>
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <MailCheck className="h-12 w-12 text-primary" />
          <p className="text-sm text-muted-foreground">
            If <strong>{email}</strong> has an account, we've sent a link to choose a new password. It works for 1 hour.
          </p>
          {options && !options.emailEnabled && (
            <p className="text-xs text-muted-foreground">
              Email isn't set up on this installation, so the link was written to the server log instead.
              Ask the person who runs InventoryOS for it.
            </p>
          )}
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Forgot your password?" subtitle="Enter your email and we'll send you a link to choose a new one." footer={back}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input id="email" type="email" autoComplete="email" autoFocus required value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="pl-9" />
          </div>
        </div>
        {error && <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2" role="alert">{error}</p>}
        <Button type="submit" className="w-full h-11" disabled={busy || !email}>
          {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Send reset link
        </Button>
      </form>
    </AuthShell>
  );
};

export default ForgotPasswordPage;
