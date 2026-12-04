import React, { useEffect, useState } from "react";
import { Copy, Loader2, Mail, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { authErrorMessage, useInviteUser, type Invitation, type InviteRole } from "@/hooks/useAccount";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Tenants of the admin's organization; a picker is shown when there is more than one. */
  tenants?: { tenantCode: string; tenantName: string }[];
}

const roles: { value: InviteRole; label: string; hint: string }[] = [
  { value: "STAFF", label: "Staff", hint: "Day-to-day stock, orders and receiving" },
  { value: "MANAGER", label: "Manager", hint: "Everything staff can do, plus approvals" },
  { value: "VIEWER", label: "Viewer", hint: "Read-only access" },
  { value: "TENANT_ADMIN", label: "Admin", hint: "Manages users, branches and settings" },
];

/** Invite a colleague by email; they choose their own name and password from the link. */
const InviteUserDialog: React.FC<Props> = ({ open, onOpenChange, tenants = [] }) => {
  const invite = useInviteUser();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InviteRole>("STAFF");
  const [tenantId, setTenantId] = useState("");
  const [created, setCreated] = useState<Invitation | null>(null);

  useEffect(() => {
    if (open) {
      setEmail("");
      setRole("STAFF");
      setTenantId(tenants[0]?.tenantCode ?? "");
      setCreated(null);
    }
  }, [open, tenants]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const inv = await invite.mutateAsync({ email: email.trim(), role, tenantId: tenantId || undefined });
      if (inv.emailSent) {
        toast.success(`Invitation sent to ${inv.email}`);
        onOpenChange(false);
      } else {
        setCreated(inv); // no email server: show the link to pass on
      }
    } catch (err) {
      toast.error(authErrorMessage(err, "Could not send the invitation"));
    }
  };

  const copy = async () => {
    if (!created?.inviteUrl) return;
    await navigator.clipboard.writeText(created.inviteUrl);
    toast.success("Invitation link copied");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><MailCheck className="h-5 w-5 text-primary" /> Invitation created</DialogTitle>
              <DialogDescription>
                Email isn't set up on this installation, so send this link to <strong>{created.email}</strong> yourself
                (chat, SMS…). It works once and expires in 7 days.
              </DialogDescription>
            </DialogHeader>
            <div className="flex gap-2">
              <Input readOnly value={created.inviteUrl ?? ""} onFocus={(e) => e.target.select()} aria-label="Invitation link" />
              <Button type="button" variant="outline" onClick={copy}><Copy className="h-4 w-4" /></Button>
            </div>
            <DialogFooter><Button onClick={() => onOpenChange(false)}>Done</Button></DialogFooter>
          </>
        ) : (
          <form onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>Invite a team member</DialogTitle>
              <DialogDescription>They'll get an email with a link to choose their own name and password.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="invite-email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input id="invite-email" type="email" required autoFocus value={email}
                    onChange={(e) => setEmail(e.target.value)} placeholder="colleague@company.com" className="pl-9" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Role</Label>
                <Select value={role} onValueChange={(v) => setRole(v as InviteRole)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {roles.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label} <span className="text-muted-foreground">: {r.hint}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {tenants.length > 1 && (
                <div className="space-y-2">
                  <Label>Branch / warehouse</Label>
                  <Select value={tenantId} onValueChange={setTenantId}>
                    <SelectTrigger><SelectValue placeholder="Choose where they'll work" /></SelectTrigger>
                    <SelectContent>
                      {tenants.map((t) => <SelectItem key={t.tenantCode} value={t.tenantCode}>{t.tenantName}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" disabled={invite.isPending || !email}>
                {invite.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />} Send invitation
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default InviteUserDialog;
