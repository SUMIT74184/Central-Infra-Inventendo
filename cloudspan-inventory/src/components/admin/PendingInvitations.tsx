import React from "react";
import { Clock, MailQuestion, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { authErrorMessage, usePendingInvitations, useRevokeInvitation } from "@/hooks/useAccount";

const roleLabel: Record<string, string> = { TENANT_ADMIN: "Admin", MANAGER: "Manager", STAFF: "Staff", VIEWER: "Viewer" };

/** Invitations that haven't been accepted yet, with the option to cancel them. Hidden when there are none. */
const PendingInvitations: React.FC = () => {
  const { data: invitations = [] } = usePendingInvitations();
  const revoke = useRevokeInvitation();
  if (invitations.length === 0) return null;

  const cancel = async (id: string, email: string) => {
    try {
      await revoke.mutateAsync(id);
      toast.success(`Invitation for ${email} cancelled`);
    } catch (err) {
      toast.error(authErrorMessage(err));
    }
  };

  return (
    <div className="bg-card rounded-lg border shadow-card">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <MailQuestion className="h-4 w-4 text-primary" />
        <h2 className="font-medium text-foreground">Pending invitations</h2>
        <Badge variant="secondary">{invitations.length}</Badge>
      </div>
      <ul className="divide-y">
        {invitations.map((inv) => (
          <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <div className="min-w-0">
              <p className="font-medium text-foreground truncate">{inv.email}</p>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                {roleLabel[inv.role] ?? inv.role} · {inv.tenantId} · invited by {inv.invitedBy} ·
                <Clock className="h-3 w-3" />
                {inv.expired ? <span className="text-destructive">expired</span> : `expires ${new Date(inv.expiresAt).toLocaleDateString()}`}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => cancel(inv.id, inv.email)} disabled={revoke.isPending}>
              <X className="h-4 w-4 mr-1" /> Cancel
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default PendingInvitations;
