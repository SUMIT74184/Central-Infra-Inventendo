import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Truck, Plus, Search, Edit, Ban, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  apiError, useDeactivateSupplier, useSaveSupplier, useSuppliers,
  type Supplier, type SupplierPayload,
} from "@/hooks/useProcurement";

const emptyForm = {
  code: "", name: "", contactName: "", email: "", phone: "", address: "",
  taxId: "", paymentTermsDays: "", leadTimeDays: "", notes: "",
};

type Form = typeof emptyForm;

const toForm = (s: Supplier): Form => ({
  code: s.code, name: s.name, contactName: s.contactName ?? "", email: s.email ?? "", phone: s.phone ?? "",
  address: s.address ?? "", taxId: s.taxId ?? "",
  paymentTermsDays: s.paymentTermsDays?.toString() ?? "", leadTimeDays: s.leadTimeDays?.toString() ?? "",
  notes: s.notes ?? "",
});

const toPayload = (f: Form): SupplierPayload => ({
  code: f.code.trim(),
  name: f.name.trim(),
  contactName: f.contactName || undefined,
  email: f.email || undefined,
  phone: f.phone || undefined,
  address: f.address || undefined,
  taxId: f.taxId || undefined,
  paymentTermsDays: f.paymentTermsDays ? Number(f.paymentTermsDays) : undefined,
  leadTimeDays: f.leadTimeDays ? Number(f.leadTimeDays) : undefined,
  notes: f.notes || undefined,
});

const SupplierDialog: React.FC<{ open: boolean; onOpenChange: (o: boolean) => void; supplier: Supplier | null }> = ({
  open, onOpenChange, supplier,
}) => {
  const [form, setForm] = useState<Form>(emptyForm);
  const save = useSaveSupplier();

  React.useEffect(() => {
    if (open) setForm(supplier ? toForm(supplier) : emptyForm);
  }, [open, supplier]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await save.mutateAsync({ id: supplier?.id, payload: { ...toPayload(form), active: supplier ? supplier.active : true } });
      toast.success(supplier ? "Supplier updated" : `Supplier "${form.name}" added`);
      onOpenChange(false);
    } catch (err) {
      toast.error(apiError(err, "Could not save supplier"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{supplier ? "Edit supplier" : "Add supplier"}</DialogTitle>
          <DialogDescription>Suppliers you buy stock from. Used on purchase orders.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor="s-code">Code *</Label>
              <Input id="s-code" required maxLength={50} placeholder="SUP-ACME" value={form.code} onChange={set("code")} />
            </div>
            <div className="space-y-1 col-span-2">
              <Label htmlFor="s-name">Name *</Label>
              <Input id="s-name" required value={form.name} onChange={set("name")} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor="s-contact">Contact person</Label>
              <Input id="s-contact" value={form.contactName} onChange={set("contactName")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="s-email">Email</Label>
              <Input id="s-email" type="email" value={form.email} onChange={set("email")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="s-phone">Phone</Label>
              <Input id="s-phone" value={form.phone} onChange={set("phone")} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="s-address">Address</Label>
            <Input id="s-address" value={form.address} onChange={set("address")} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor="s-tax">GSTIN / Tax ID</Label>
              <Input id="s-tax" value={form.taxId} onChange={set("taxId")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="s-terms">Payment terms (days)</Label>
              <Input id="s-terms" type="number" min={0} value={form.paymentTermsDays} onChange={set("paymentTermsDays")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="s-lead">Lead time (days)</Label>
              <Input id="s-lead" type="number" min={0} value={form.leadTimeDays} onChange={set("leadTimeDays")} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="s-notes">Notes</Label>
            <Textarea id="s-notes" rows={2} value={form.notes} onChange={set("notes")} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              {supplier ? "Save" : "Add supplier"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

const SuppliersPage: React.FC = () => {
  const [showInactive, setShowInactive] = useState(false);
  const { data: suppliers = [], isLoading, isError, refetch } = useSuppliers(showInactive);
  const deactivate = useDeactivateSupplier();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);

  const q = search.toLowerCase();
  const filtered = suppliers.filter((s) =>
    [s.code, s.name, s.contactName, s.email, s.phone].some((v) => v?.toLowerCase().includes(q)));

  const onDeactivate = async (s: Supplier) => {
    try {
      await deactivate.mutateAsync(s.id);
      toast.success(`${s.name} deactivated`);
    } catch (err) {
      toast.error(apiError(err, "Could not deactivate supplier"));
    }
  };

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Truck className="h-6 w-6" /> Suppliers
          </h1>
          <p className="text-sm text-muted-foreground">{suppliers.length} {showInactive ? "suppliers" : "active suppliers"}</p>
        </div>
        <Button size="sm" onClick={() => { setEditing(null); setDialogOpen(true); }}>
          <Plus className="h-4 w-4 mr-1" /> Add Supplier
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search suppliers..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 bg-card" />
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Switch checked={showInactive} onCheckedChange={setShowInactive} /> Show inactive
        </label>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center h-48"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center h-48 gap-3">
          <p className="text-destructive font-medium">Failed to load suppliers</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}><RefreshCw className="h-4 w-4 mr-1" />Retry</Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-card rounded-lg border p-10 text-center text-muted-foreground">
          {suppliers.length === 0 ? "No suppliers yet. Add the companies you buy stock from." : "No suppliers match your search."}
        </div>
      ) : (
        <div className="bg-card rounded-lg border shadow-card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr><th>Code</th><th>Name</th><th>Contact</th><th>Phone</th><th>Terms</th><th>Lead time</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono text-xs">{s.code}</td>
                  <td className="font-medium">{s.name}</td>
                  <td className="text-muted-foreground">{s.contactName || "—"}{s.email && <div className="text-xs">{s.email}</div>}</td>
                  <td className="text-muted-foreground">{s.phone || "—"}</td>
                  <td className="text-muted-foreground">{s.paymentTermsDays != null ? `${s.paymentTermsDays} days` : "—"}</td>
                  <td className="text-muted-foreground">{s.leadTimeDays != null ? `${s.leadTimeDays} days` : "—"}</td>
                  <td>
                    <span className={`status-badge ${s.active ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
                      {s.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <Button variant="ghost" size="sm" onClick={() => { setEditing(s); setDialogOpen(true); }} aria-label={`Edit ${s.name}`}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    {s.active && (
                      <Button variant="ghost" size="sm" onClick={() => onDeactivate(s)} aria-label={`Deactivate ${s.name}`}>
                        <Ban className="h-4 w-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SupplierDialog open={dialogOpen} onOpenChange={setDialogOpen} supplier={editing} />
    </div>
  );
};

export default SuppliersPage;
