import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import AuthShell from "@/components/auth/AuthShell";
import useAuthStore from "@/stores/authStore";
import { authErrorMessage, homeFor, tokenFromUrl, verifyEmail } from "@/hooks/useAccount";

const VerifyEmailPage: React.FC = () => {
  const { user, isAuthenticated, markEmailVerified } = useAuthStore();
  const [state, setState] = useState<"working" | "done" | "failed">("working");
  const [error, setError] = useState("");
  const started = useRef(false); // the link works once; don't send it twice (React StrictMode)

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = tokenFromUrl();
    window.history.replaceState(null, "", window.location.pathname);
    if (!token) {
      setError("This link is incomplete. Open it from the email again.");
      setState("failed");
      return;
    }
    verifyEmail(token)
      .then(() => { markEmailVerified(); setState("done"); })
      .catch((err) => { setError(authErrorMessage(err)); setState("failed"); });
  }, [markEmailVerified]);

  const next = isAuthenticated
    ? <Link to={homeFor(user?.role)} className="text-primary hover:underline font-medium">Go to your workspace</Link>
    : <Link to="/login" className="text-primary hover:underline font-medium">Sign in</Link>;

  return (
    <AuthShell title={state === "done" ? "Email confirmed" : state === "failed" ? "We couldn't confirm your email" : "Confirming your email…"} footer={state !== "working" && next}>
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        {state === "working" && <Loader2 className="h-10 w-10 animate-spin text-primary" />}
        {state === "done" && <><CheckCircle2 className="h-12 w-12 text-success" /><p className="text-sm text-muted-foreground">Thanks, your address is confirmed.</p></>}
        {state === "failed" && <><XCircle className="h-12 w-12 text-destructive" /><p className="text-sm text-muted-foreground">{error}</p></>}
      </div>
    </AuthShell>
  );
};

export default VerifyEmailPage;
