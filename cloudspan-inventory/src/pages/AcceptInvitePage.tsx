import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, User, Mail, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AuthShell from "@/components/auth/AuthShell";
import PasswordInput from "@/components/auth/PasswordInput";
import PasswordHint from "@/components/auth/PasswordHint";
import useAuthStore from "@/stores/authStore";
import {
  acceptInvitation, authErrorMessage, homeFor, passwordProblems, previewInvitation, tokenFromUrl, useAuthOptions,
  type Invitation,
} from "@/hooks/useAccount";

const roleName: Record<string, string> = {
  TENANT_ADMIN: "an admin", MANAGER: "a manager", STAFF: "a team member", VIEWER: "a viewer",
};

/** Opened from an invitation email: the person chooses their name and password and is signed in. */
const AcceptInvitePage: React.FC = () => {
  const navigate = useNavigate();
  const signIn = useAuthStore((s) => s.signIn);
  const { data: options } = useAuthOptions();
  const [token] = useState(tokenFromUrl);
  const [invite, setInvite] = useState<Invitation | null>(null);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({ firstName: "", lastName: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      setLoadError("This invitation link is incomplete. Open it from the email again.");
      return;
    }
    previewInvitation(token).then(setInvite).catch((err) => setLoadError(authErrorMessage(err)));
  }, [token]);

  const set = (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problems = passwordProblems(form.password, options);
    if (problems.length) {
      setError(`Your password needs ${problems.join(", ")}.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await acceptInvitation({
        token, firstName: form.firstName.trim(), lastName: form.lastName.trim() || undefined, password: form.password,
      });
      window.history.replaceState(null, "", window.location.pathname);
      signIn(res);
      toast.success(`Welcome to ${invite?.tenantName ?? "InventoryOS"}!`);
      navigate(homeFor(useAuthStore.getState().user?.role), { replace: true });
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loadError) {
    return (
      <AuthShell title="Invitation not available" footer={<Link to="/login" className="text-primary hover:underline font-medium">Go to sign in</Link>}>
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <XCircle className="h-12 w-12 text-destructive" />
          <p className="text-sm text-muted-foreground">{loadError}</p>
        </div>
      </AuthShell>
    );
  }
  if (!invite) {
    return (
      <AuthShell title="Opening your invitation…">
        <div className="flex justify-center py-6"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={`Join ${invite.tenantName ?? "your team"}`}
      subtitle={<>{invite.invitedBy} invited you as {roleName[invite.role] ?? "a team member"}. Set up your account to continue.</>}
      footer={<>Already have an account? <Link to="/login" className="text-primary hover:underline font-medium">Sign in</Link></>}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input id="email" value={invite.email} readOnly disabled className="pl-9" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="firstName">First name</Label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="firstName" name="firstName" autoComplete="given-name" autoFocus required maxLength={100}
                value={form.firstName} onChange={set} className="pl-9" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="lastName">Last name <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Input id="lastName" name="lastName" autoComplete="family-name" maxLength={100} value={form.lastName} onChange={set} />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <PasswordInput id="password" name="password" autoComplete="new-password" required
            value={form.password} onChange={set} placeholder="Choose a password" />
          <PasswordHint password={form.password} options={options} />
        </div>
        {error && <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2" role="alert">{error}</p>}
        <Button type="submit" className="w-full h-11" disabled={busy || !form.firstName || !form.password}>
          {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Join and sign in
        </Button>
      </form>
    </AuthShell>
  );
};

export default AcceptInvitePage;
