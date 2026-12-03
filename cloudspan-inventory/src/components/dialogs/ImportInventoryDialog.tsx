import React, { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Download, FileUp, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { apiError, downloadInventoryCsv, importInventoryCsv, type ImportResult } from "@/hooks/useProcurement";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Bulk add/update products and stock from CSV. "Check file" runs a dry run first, so the user sees
 * what would be created/updated and which rows are wrong before anything is saved.
 */
const ImportInventoryDialog: React.FC<Props> = ({ open, onOpenChange }) => {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState<"check" | "import" | "export" | null>(null);

  React.useEffect(() => {
    if (open) { setFile(null); setResult(null); }
  }, [open]);

  const run = async (dryRun: boolean) => {
    if (!file) return;
    setBusy(dryRun ? "check" : "import");
    try {
      const r = await importInventoryCsv(file, dryRun);
      setResult(r);
      if (!dryRun) {
        qc.invalidateQueries({ queryKey: ["inventory"] });
        toast.success(`Imported: ${r.created} created, ${r.updated} updated${r.failed ? `, ${r.failed} skipped` : ""}`);
        if (r.failed === 0) onOpenChange(false);
      }
    } catch (err) {
      toast.error(apiError(err, "Import failed"));
    } finally {
      setBusy(null);
    }
  };

  const exportAll = async () => {
    setBusy("export");
    try {
      await downloadInventoryCsv();
    } catch (err) {
      toast.error(apiError(err, "Export failed"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FileUp className="h-5 w-5 text-primary" /> Import / export CSV</DialogTitle>
          <DialogDescription>
            Download all products as CSV, edit them in Excel or Google Sheets, and upload the file to add or update
            products in bulk. Rows are matched by SKU.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Button variant="outline" size="sm" onClick={exportAll} disabled={busy !== null}>
            {busy === "export" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Download className="h-4 w-4 mr-1" />}
            Download all products (CSV)
          </Button>

          <div className="space-y-1">
            <Input type="file" accept=".csv,text/csv" aria-label="CSV file to import"
              onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); }} />
            <p className="text-xs text-muted-foreground">
              New SKUs need: sku, productName, quantity, reorderLevel, maxStockLevel, unitPrice, warehouseId.
              For existing SKUs, only filled-in columns are changed. Up to 5,000 rows.
            </p>
          </div>

          {result && (
            <div className={`rounded-lg border p-3 text-sm ${result.failed ? "border-warning/40 bg-warning/5" : "border-success/40 bg-success/5"}`}>
              <p className="flex items-center gap-2 font-medium text-foreground">
                {result.failed ? <AlertTriangle className="h-4 w-4 text-warning" /> : <CheckCircle2 className="h-4 w-4 text-success" />}
                {result.dryRun ? "Check: " : "Imported: "}
                {result.created} new, {result.updated} updated, {result.failed} with errors ({result.totalRows} rows)
              </p>
              {result.errors.length > 0 && (
                <ul className="mt-2 max-h-40 overflow-y-auto space-y-1 text-muted-foreground">
                  {result.errors.map((e) => (
                    <li key={`${e.row}-${e.sku}`}>Row {e.row}{e.sku ? ` (${e.sku})` : ""}: {e.message}</li>
                  ))}
                </ul>
              )}
              {result.dryRun && <p className="mt-2 text-xs text-muted-foreground">Nothing has been saved yet.</p>}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button variant="outline" disabled={!file || busy !== null} onClick={() => run(true)}>
            {busy === "check" && <Loader2 className="h-4 w-4 mr-1 animate-spin" />} Check file
          </Button>
          <Button disabled={!file || busy !== null} onClick={() => run(false)}>
            {busy === "import" && <Loader2 className="h-4 w-4 mr-1 animate-spin" />} Import
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ImportInventoryDialog;
