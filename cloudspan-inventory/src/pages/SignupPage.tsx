import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { User, Mail, Building2, ArrowRight, Loader2, Info, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/contexts/AuthContext";
import AuthShell from "@/components/auth/AuthShell";
import PasswordInput from "@/components/auth/PasswordInput";
import PasswordHint from "@/components/auth/PasswordHint";
import ProviderButtons from "@/components/auth/ProviderButtons";
import { authErrorMessage, homeFor, passwordProblems, resendVerification, useAuthOptions } from "@/hooks/useAccount";
import { useEdition, usePublicSettings } from "@/hooks/usePlatform";

/**
 * Sign-up always creates a new organization with this person as its admin.
 * People join an existing organization through an invitation from one of its admins.
 */
const SignupPage: React.FC = () => {
  const { register, isLoading } = useAuth();
  const navigate = useNavigate();
  const { data: settings } = usePublicSettings();
  const { data: options } = useAuthOptions();
  const { isCloud } = useEdition();
  // Self-hosted installs accept only the first sign-up (the owner) unless ALLOW_SIGNUPS=true.
  const signupsClosed = settings?.allowSignups === false;

  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", organizationName: "", password: "" });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState("");
  const [checkInbox, setCheckInbox] = useState<string | null>(null);

  const set = (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [e.target.name]: e.target.value });
  const problems = passwordProblems(form.password, options);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (problems.length) {
      setError(`Your password needs ${problems.join(", ")}.`);
      return;
    }
    if (isCloud && !acceptedTerms) {
      setError("Please accept the terms to continue.");
      return;
    }
    try {
      const res = await register({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim() || undefined,
        email: form.email.trim(),
        password: form.password,
        organizationName: form.organizationName.trim(),
      });
      if (res.verificationRequired) {
        setCheckInbox(form.email.trim());
        return;
      }
      toast.success(options?.emailEnabled
        ? "Welcome! We've sent you a link to confirm your email."
        : "Welcome to InventoryOS!");
      navigate(homeFor("admin"), { replace: true });
    } catch (err) {
      setError(authErrorMessage(err, "Sign-up failed. Please try again."));
    }
  };

  if (checkInbox) {
    return (
      <AuthShell title="Check your inbox" subtitle={<>We sent a confirmation link to <strong>{checkInbox}</strong>.</>}
        footer={<>Already confirmed? <Link to="/login" state={{ email: checkInbox }} className="text-primary hover:underline font-medium">Sign in</Link></>}>
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <MailCheck className="h-12 w-12 text-primary" />
          <p className="text-sm text-muted-foreground">Open the link to confirm your address, then sign in. It works for 48 hours.</p>
          <Button variant="outline" size="sm" onClick={async () => {
            await resendVerification(checkInbox).catch(() => undefined);
            toast.success("A new link is on its way.");
          }}>Send it again</Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your workspace"
      subtitle="Sign up your business. You'll be its admin and can invite your team afterwards."
      footer={<>Already have an account? <Link to="/login" className="text-primary hover:underline font-medium">Sign in</Link></>}
    >
      {signupsClosed && (
        <div className="flex gap-2 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm text-foreground">
          <Info className="h-4 w-4 mt-0.5 shrink-0 text-warning" />
          <p>Sign-ups are closed on this installation. Ask your organization's admin to invite you, then sign in.</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <fieldset disabled={signupsClosed || isLoading} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="firstName">First name</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input id="firstName" name="firstName" autoComplete="given-name" required maxLength={100}
                  value={form.firstName} onChange={set} placeholder="Priya" className="pl-9" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="lastName">Last name <span className="text-muted-foreground font-normal">(optional)</span></Label>
              <Input id="lastName" name="lastName" autoComplete="family-name" maxLength={100}
                value={form.lastName} onChange={set} placeholder="Shah" />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Work email</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="email" name="email" type="email" autoComplete="email" required
                value={form.email} onChange={set} placeholder="you@company.com" className="pl-9" />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="organizationName">Company name</Label>
            <div className="relative">
              <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="organizationName" name="organizationName" autoComplete="organization" required maxLength={120}
                value={form.organizationName} onChange={set} placeholder="e.g. Mumbai Logistics" className="pl-9" />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <PasswordInput id="password" name="password" autoComplete="new-password" required
              value={form.password} onChange={set} placeholder="Choose a password" />
            <PasswordHint password={form.password} options={options} />
          </div>

          {isCloud && (
            <label className="flex items-start gap-2 text-sm text-muted-foreground">
              <Checkbox checked={acceptedTerms} onCheckedChange={(v) => setAcceptedTerms(v === true)} className="mt-0.5" />
              <span>I agree to the Terms of Service and Privacy Policy.</span>
            </label>
          )}

          {error && <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2" role="alert">{error}</p>}

          <Button type="submit" className="w-full h-11"
            disabled={!form.firstName || !form.email || !form.organizationName || !form.password}>
            {isLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ArrowRight className="h-4 w-4 mr-2" />}
            {isLoading ? "Creating your workspace…" : "Create workspace"}
          </Button>
        </fieldset>
      </form>

      <ProviderButtons label="Or sign up with" disabled={signupsClosed || isLoading} />
    </AuthShell>
  );
};

export default SignupPage;
