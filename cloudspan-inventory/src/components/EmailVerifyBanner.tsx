import React, { useState } from "react";
import { MailWarning } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import useAuthStore from "@/stores/authStore";
import { resendVerification, useAuthOptions } from "@/hooks/useAccount";

/** Reminds a signed-in user to confirm their email, when this installation can send email. */
const EmailVerifyBanner: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const { data: options } = useAuthOptions();
  const [sent, setSent] = useState(false);
  if (!user || user.emailVerified !== false || !options?.emailEnabled) return null;

  const resend = async () => {
    await resendVerification(user.email).catch(() => undefined);
    setSent(true);
    toast.success(`We've sent a new link to ${user.email}`);
  };

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-warning/40 bg-warning/10 px-4 py-2 text-sm text-foreground">
      <MailWarning className="h-4 w-4 text-warning" />
      <span>Please confirm your email address. We sent a link to <strong>{user.email}</strong>.</span>
      <Button variant="outline" size="sm" className="h-7" onClick={resend} disabled={sent}>
        {sent ? "Link sent" : "Send it again"}
      </Button>
    </div>
  );
};

export default EmailVerifyBanner;
