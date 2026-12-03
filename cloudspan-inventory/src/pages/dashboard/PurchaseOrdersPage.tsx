import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ClipboardList, Plus, Trash2, Loader2, RefreshCw, Send, PackageCheck, XCircle, Eye } from "lucide-react";
import { toast } from "sonner";
import { useInventory } from "@/hooks/useInventory";
import { useWarehouses } from "@/hooks/useWarehouses";
import {
  apiError, newReceiptKey, useCancelPurchaseOrder, useDeletePurchaseOrder, usePurchaseOrderReceipts,
  usePurchaseOrders, useReceivePurchaseOrder, useSavePurchaseOrder, useSubmitPurchaseOrder, useSuppliers,
  type PurchaseOrder, type PurchaseOrderStatus,
} from "@/hooks/useProcurement";

const statusStyle: Record<PurchaseOrderStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  ORDERED: "bg-info/10 text-info",
  PARTIALLY_RECEIVED: "bg-warning/10 text-warning",
  RECEIVED: "bg-success/10 text-success",
  CANCELLED: "bg-destructive/10 text-destructive",
};

const statusLabel: Record<PurchaseOrderStatus, string> = {
  DRAFT: "Draft",
  ORDERED: "Ordered",
  PARTIALLY_RECEIVED: "Partly received",
  RECEIVED: "Received",
  CANCELLED: "Cancelled",
};

const money = (n: number, currency = "INR") =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(n) || 0);

const date = (s?: string) => (s ? new Date(s).toLocaleDateString() : "—");

// ---------------------------------------------------------------- create

type LineForm = { sku: string; quantity: string; unitCost: string };

const CreatePurchaseOrderDialog: React.FC<{ open: boolean; onOpenChange: (o: boolean) => void }> = ({ open, onOpenChange }) => {
  const { data: suppliers = [] } = useSuppliers();
  const { data: warehouses = [] } = useWarehouses();
  const { data: inventoryPage } = useInventory(0, 500);
  const products = inventoryPage?.content ?? [];
  const save = useSavePurchaseOrder();

  const [supplierId, setSupplierId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineForm[]>([{ sku: "", quantity: "", unitCost: "" }]);

  React.useEffect(() => {
    if (open) {
      setSupplierId(""); setWarehouseId(""); setExpectedDate(""); setNotes("");
      setLines([{ sku: "", quantity: "", unitCost: "" }]);
    }
  }, [open]);

  const setLine = (i: number, patch: Partial<LineForm>) =>
    setLines(lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  const total = lines.reduce((sum, l) => {
    const cost = l.unitCost !== "" ? Number(l.unitCost) : Number(products.find((p) => p.sku === l.sku)?.unitPrice ?? 0);
    return sum + cost * (Number(l.quantity) || 0);
  }, 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const filled = lines.filter((l) => l.sku && Number(l.quantity) > 0);
    if (!supplierId || !warehouseId || filled.length === 0) {
      toast.error("Choose a supplier, a warehouse and at least one product with a quantity");
      return;
    }
    try {
      await save.mutateAsync({
        payload: {
          supplierId: Number(supplierId),
          warehouseId,
          expectedDate: expectedDate || undefined,
          notes: notes || undefined,
          lines: filled.map((l) => ({
            sku: l.sku,
            quantity: Number(l.quantity),
            unitCost: l.unitCost !== "" ? Number(l.unitCost) : undefined,
          })),
        },
      });
      toast.success("Purchase order saved as draft");
      onOpenChange(false);
    } catch (err) {
      toast.error(apiError(err, "Could not create purchase order"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle>New purchase order</DialogTitle>
          <DialogDescription>Saved as a draft. Submit it once it has been sent to the supplier.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Supplier *</Label>
              <Select value={supplierId} onValueChange={setSupplierId}>
                <SelectTrigger><SelectValue placeholder={suppliers.length ? "Choose" : "Add a supplier first"} /></SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Deliver to *</Label>
              <Select value={warehouseId} onValueChange={setWarehouseId}>
                <SelectTrigger><SelectValue placeholder="Warehouse" /></SelectTrigger>
                <SelectContent>
                  {warehouses.map((w) => <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="po-date">Expected on</Label>
              <Input id="po-date" type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Lines</Label>
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-6">
                  <Select value={l.sku} onValueChange={(v) => setLine(i, { sku: v })}>
                    <SelectTrigger aria-label={`Product for line ${i + 1}`}><SelectValue placeholder="Product" /></SelectTrigger>
                    <SelectContent>
                      {products.map((p) => (
                        <SelectItem key={p.sku} value={p.sku}>{p.sku} — {p.productName}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Input className="col-span-2" type="number" min={1} placeholder="Qty" aria-label={`Quantity for line ${i + 1}`}
                  value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} />
                <Input className="col-span-3" type="number" min={0} step="0.01" aria-label={`Unit cost for line ${i + 1}`}
                  placeholder={l.sku ? `Cost (${products.find((p) => p.sku === l.sku)?.unitPrice ?? ""})` : "Unit cost"}
                  value={l.unitCost} onChange={(e) => setLine(i, { unitCost: e.target.value })} />
                <Button type="button" variant="ghost" size="sm" className="col-span-1" aria-label={`Remove line ${i + 1}`}
                  disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, idx) => idx !== i))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => setLines([...lines, { sku: "", quantity: "", unitCost: "" }])}>
              <Plus className="h-4 w-4 mr-1" /> Add line
            </Button>
            <p className="text-xs text-muted-foreground">Leave cost empty to use the product's unit price.</p>
          </div>

          <div className="space-y-1">
            <Label htmlFor="po-notes">Notes</Label>
            <Textarea id="po-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <DialogFooter className="items-center sm:justify-between">
            <span className="text-sm text-muted-foreground">Total <span className="font-semibold text-foreground">{money(total)}</span></span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />} Save draft
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

// ---------------------------------------------------------------- view / receive

type ReceiveForm = Record<number, { quantity: string; batchNumber: string; expiryDate: string }>;

const PurchaseOrderDialog: React.FC<{ po: PurchaseOrder | null; onOpenChange: (o: boolean) => void }> = ({ po, onOpenChange }) => {
  const receive = useReceivePurchaseOrder();
  const { data: receipts = [] } = usePurchaseOrderReceipts(po?.id);
  const [form, setForm] = useState<ReceiveForm>({});
  // One key per opened form: resubmitting the same form cannot add stock twice.
  const [receiptKey, setReceiptKey] = useState(newReceiptKey());

  React.useEffect(() => {
    if (po) {
      setForm(Object.fromEntries(po.lines.map((l) => [l.id, { quantity: l.quantityOutstanding ? String(l.quantityOutstanding) : "", batchNumber: "", expiryDate: "" }])));
      setReceiptKey(newReceiptKey());
    }
  }, [po]);

  if (!po) return null;
  const canReceive = po.status === "ORDERED" || po.status === "PARTIALLY_RECEIVED";

  const submit = async () => {
    const lines = po.lines
      .map((l) => ({ line: l, f: form[l.id] }))
      .filter(({ f }) => f && Number(f.quantity) > 0)
      .map(({ line, f }) => ({
        lineId: line.id,
        quantity: Number(f.quantity),
        batchNumber: f.batchNumber || undefined,
        expiryDate: f.expiryDate || undefined,
      }));
    if (lines.length === 0) {
      toast.error("Enter a received quantity for at least one line");
      return;
    }
    try {
      await receive.mutateAsync({ id: po.id, payload: { receiptKey, lines } });
      toast.success("Goods received and added to stock");
      onOpenChange(false);
    } catch (err) {
      toast.error(apiError(err, "Could not record the receipt"));
    }
  };

  return (
    <Dialog open={!!po} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[820px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            {po.poNumber}
            <span className={`status-badge ${statusStyle[po.status]}`}>{statusLabel[po.status]}</span>
          </DialogTitle>
          <DialogDescription>
            {po.supplierName} · deliver to warehouse {po.warehouseId} · expected {date(po.expectedDate)} · {money(po.totalAmount, po.currency)}
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>SKU</th><th>Product</th><th>Ordered</th><th>Received</th><th>Unit cost</th>
                {canReceive && <><th>Receive now</th><th>Batch / lot</th><th>Expiry</th></>}
              </tr>
            </thead>
            <tbody>
              {po.lines.map((l) => (
                <tr key={l.id}>
                  <td className="font-mono text-xs">{l.sku}</td>
                  <td>{l.productName}</td>
                  <td>{l.quantityOrdered}</td>
                  <td className={l.quantityOutstanding === 0 ? "text-success" : ""}>{l.quantityReceived}</td>
                  <td>{money(l.unitCost, po.currency)}</td>
                  {canReceive && (
                    <>
                      <td>
                        <Input type="number" min={0} max={l.quantityOutstanding} className="w-24" disabled={l.quantityOutstanding === 0}
                          aria-label={`Quantity to receive for ${l.sku}`}
                          value={form[l.id]?.quantity ?? ""}
                          onChange={(e) => setForm({ ...form, [l.id]: { ...form[l.id], quantity: e.target.value } })} />
                      </td>
                      <td>
                        <Input className="w-28" placeholder="optional" disabled={l.quantityOutstanding === 0}
                          aria-label={`Batch for ${l.sku}`}
                          value={form[l.id]?.batchNumber ?? ""}
                          onChange={(e) => setForm({ ...form, [l.id]: { ...form[l.id], batchNumber: e.target.value } })} />
                      </td>
                      <td>
                        <Input type="date" className="w-40" disabled={l.quantityOutstanding === 0}
                          aria-label={`Expiry date for ${l.sku}`}
                          value={form[l.id]?.expiryDate ?? ""}
                          onChange={(e) => setForm({ ...form, [l.id]: { ...form[l.id], expiryDate: e.target.value } })} />
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {receipts.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-foreground">Receipts</h3>
            <table className="data-table">
              <thead><tr><th>Received</th><th>SKU</th><th>Qty</th><th>Batch</th><th>Expiry</th><th>By</th></tr></thead>
              <tbody>
                {receipts.map((r) => (
                  <tr key={r.id}>
                    <td>{new Date(r.receivedAt).toLocaleString()}</td>
                    <td className="font-mono text-xs">{r.sku}</td>
                    <td>{r.quantity}</td>
                    <td>{r.batchNumber || "—"}</td>
                    <td>{date(r.expiryDate)}</td>
                    <td className="text-muted-foreground">{r.receivedBy || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {po.notes && <p className="text-sm text-muted-foreground">Notes: {po.notes}</p>}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          {canReceive && (
            <Button onClick={submit} disabled={receive.isPending}>
              {receive.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <PackageCheck className="h-4 w-4 mr-1" />}
              Receive goods
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// ---------------------------------------------------------------- page

const filters: { value: string; label: string }[] = [
  { value: "", label: "All" },
  { value: "DRAFT", label: "Drafts" },
  { value: "ORDERED", label: "Ordered" },
  { value: "PARTIALLY_RECEIVED", label: "Partly received" },
  { value: "RECEIVED", label: "Received" },
  { value: "CANCELLED", label: "Cancelled" },
];

const PurchaseOrdersPage: React.FC = () => {
  const [status, setStatus] = useState("");
  const { data: orders = [], isLoading, isError, refetch } = usePurchaseOrders(status || undefined);
  const submitPo = useSubmitPurchaseOrder();
  const cancelPo = useCancelPurchaseOrder();
  const deletePo = useDeletePurchaseOrder();
  const [createOpen, setCreateOpen] = useState(false);
  const [viewId, setViewId] = useState<number | null>(null);
  const viewing = useMemo(() => orders.find((o) => o.id === viewId) ?? null, [orders, viewId]);

  const act = async (fn: () => Promise<unknown>, ok: string, fail: string) => {
    try {
      await fn();
      toast.success(ok);
    } catch (err) {
      toast.error(apiError(err, fail));
    }
  };

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <ClipboardList className="h-6 w-6" /> Purchase Orders
          </h1>
          <p className="text-sm text-muted-foreground">Order stock from suppliers and receive it into your warehouses</p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4 mr-1" /> New Purchase Order
        </Button>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by status">
        {filters.map((f) => (
          <Button key={f.value} role="tab" aria-selected={status === f.value} size="sm"
            variant={status === f.value ? "default" : "outline"} onClick={() => setStatus(f.value)}>
            {f.label}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center h-48"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center h-48 gap-3">
          <p className="text-destructive font-medium">Failed to load purchase orders</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}><RefreshCw className="h-4 w-4 mr-1" />Retry</Button>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-card rounded-lg border p-10 text-center text-muted-foreground">
          No purchase orders{status ? " with this status" : " yet"}.
        </div>
      ) : (
        <div className="bg-card rounded-lg border shadow-card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr><th>PO number</th><th>Supplier</th><th>Warehouse</th><th>Lines</th><th>Total</th><th>Expected</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {orders.map((po) => {
                const received = po.lines.reduce((s, l) => s + l.quantityReceived, 0);
                const ordered = po.lines.reduce((s, l) => s + l.quantityOrdered, 0);
                return (
                  <tr key={po.id}>
                    <td className="font-mono text-xs">{po.poNumber}</td>
                    <td className="font-medium">{po.supplierName}</td>
                    <td className="text-muted-foreground">{po.warehouseId}</td>
                    <td className="text-muted-foreground">{po.lines.length} · {received}/{ordered} units</td>
                    <td>{money(po.totalAmount, po.currency)}</td>
                    <td className="text-muted-foreground">{date(po.expectedDate)}</td>
                    <td><span className={`status-badge ${statusStyle[po.status]}`}>{statusLabel[po.status]}</span></td>
                    <td className="text-right whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => setViewId(po.id)} aria-label={`Open ${po.poNumber}`}>
                        {po.status === "ORDERED" || po.status === "PARTIALLY_RECEIVED"
                          ? <><PackageCheck className="h-4 w-4 mr-1" />Receive</>
                          : <Eye className="h-4 w-4" />}
                      </Button>
                      {po.status === "DRAFT" && (
                        <>
                          <Button variant="ghost" size="sm" aria-label={`Submit ${po.poNumber}`}
                            onClick={() => act(() => submitPo.mutateAsync(po.id), `${po.poNumber} marked as ordered`, "Could not submit")}>
                            <Send className="h-4 w-4 mr-1" />Submit
                          </Button>
                          <Button variant="ghost" size="sm" aria-label={`Delete ${po.poNumber}`}
                            onClick={() => act(() => deletePo.mutateAsync(po.id), "Draft deleted", "Could not delete")}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                      {(po.status === "ORDERED" || po.status === "PARTIALLY_RECEIVED") && (
                        <Button variant="ghost" size="sm" aria-label={`Cancel ${po.poNumber}`}
                          onClick={() => act(() => cancelPo.mutateAsync(po.id), `${po.poNumber} cancelled`, "Could not cancel")}>
                          <XCircle className="h-4 w-4" />
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <CreatePurchaseOrderDialog open={createOpen} onOpenChange={setCreateOpen} />
      <PurchaseOrderDialog po={viewing} onOpenChange={(o) => !o && setViewId(null)} />
    </div>
  );
};

export default PurchaseOrdersPage;
