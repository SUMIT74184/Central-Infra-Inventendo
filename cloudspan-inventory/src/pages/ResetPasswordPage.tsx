import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import AuthShell from "@/components/auth/AuthShell";
import PasswordInput from "@/components/auth/PasswordInput";
import PasswordHint from "@/components/auth/PasswordHint";
import { authErrorMessage, passwordProblems, resetPassword, tokenFromUrl, useAuthOptions } from "@/hooks/useAccount";

const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { data: options } = useAuthOptions();
  const [token] = useState(tokenFromUrl);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problems = passwordProblems(password, options);
    if (problems.length) {
      setError(`Your password needs ${problems.join(", ")}.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await resetPassword(token, password);
      window.history.replaceState(null, "", window.location.pathname);
      navigate("/login", { replace: true, state: { notice: "Your password has been changed. Sign in with the new one." } });
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const footer = <Link to="/forgot-password" className="text-primary hover:underline font-medium">Need a new link?</Link>;

  if (!token) {
    return (
      <AuthShell title="This link is incomplete" subtitle="Open the link from the email again, or ask for a new one." footer={footer}>
        <span />
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" subtitle="This signs you out on every device." footer={footer}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="password">New password</Label>
          <PasswordInput id="password" autoComplete="new-password" autoFocus required value={password}
            onChange={(e) => setPassword(e.target.value)} placeholder="Choose a password" />
          <PasswordHint password={password} options={options} />
        </div>
        {error && <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2" role="alert">{error}</p>}
        <Button type="submit" className="w-full h-11" disabled={busy || !password}>
          {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Change password
        </Button>
      </form>
    </AuthShell>
  );
};

export default ResetPasswordPage;
