import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useBilling } from "@/hooks/useBilling";
import { Plus, Trash2, FileText, FileSpreadsheet, Globe, CheckCircle2 } from "lucide-react";
import { exportData } from "@/utils/exportUtils";
import apiClient from "@/api/client";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const CURRENCIES = [
  { value: "EUR", label: "Europe (EUR)" },
  { value: "USD", label: "USA (USD)" },
  { value: "CAD", label: "Canada (CAD)" },
  { value: "NZD", label: "New Zealand (NZD)" },
  { value: "GBP", label: "UK (GBP)" },
  { value: "AUD", label: "Australia (AUD)" },
  { value: "JPY", label: "Japan (JPY)" },
  { value: "INR", label: "India (INR)" },
  { value: "CNY", label: "China (CNY)" },
  { value: "RUB", label: "Russia (RUB)" },
  { value: "IDR", label: "Indonesia (IDR)" },
  { value: "SGD", label: "Singapore (SGD)" },
  { value: "KRW", label: "Korea (KRW)" },
];

const GenerateInvoiceDialog: React.FC<Props> = ({ open, onOpenChange }) => {
  const { generateInvoice, isGeneratingInvoice } = useBilling();
  
  const [customerId, setCustomerId] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [items, setItems] = useState([{ productName: "", quantity: 1, unitPrice: 0 }]);
  const [exportPdf, setExportPdf] = useState(false);
  const [exportExcel, setExportExcel] = useState(false);

  const handleAddItem = () => {
    setItems([...items, { productName: "", quantity: 1, unitPrice: 0 }]);
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleItemChange = (index: number, field: string, value: string | number) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  const downloadBackendPdf = async (invoiceId: string, invoiceNumber: string) => {
    try {
      const response = await apiClient.get(`/api/billing/invoices/${invoiceId}/download`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${invoiceNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
    } catch (error) {
      console.error("Failed to download backend PDF", error);
      // Fallback to client side if backend fails
      exportData({ data: items, fileName: invoiceNumber, format: 'pdf' });
    }
  };

  const handleGenerate = async () => {
    if (!customerId || items.length === 0 || items.some(i => !i.productName)) {
      return;
    }
    
    try {
      const generatedInvoice = await generateInvoice({
        customerId,
        currency,
        items: items.map(i => ({
          productName: i.productName,
          quantity: Number(i.quantity),
          unitPrice: Number(i.unitPrice)
        }))
      });
      
      const invoiceNumber = generatedInvoice?.invoiceNumber || `Invoice-${Date.now()}`;
      
      if (exportPdf) {
        if (generatedInvoice?.id && generatedInvoice?.invoiceNumber) {
          await downloadBackendPdf(generatedInvoice.id, generatedInvoice.invoiceNumber);
        } else {
          exportData({ data: items, fileName: invoiceNumber, format: 'pdf' });
        }
      }
      
      if (exportExcel) {
        exportData({ data: items, fileName: invoiceNumber, format: 'xlsx' });
      }
      
      onOpenChange(false);
      // Reset
      setCustomerId("");
      setItems([{ productName: "", quantity: 1, unitPrice: 0 }]);
      setExportPdf(false);
      setExportExcel(false);
    } catch (error) {
      console.error("Failed to generate invoice", error);
    }
  };

  const totalAmount = items.reduce((sum, item) => sum + (Number(item.quantity) * Number(item.unitPrice)), 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[650px] max-h-[90vh] overflow-y-auto overflow-x-hidden p-0 border-0 shadow-2xl rounded-xl">
        <div className="bg-primary/5 p-6 border-b border-primary/10">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold flex items-center gap-2">
              <FileText className="h-6 w-6 text-primary" /> Generate Custom Invoice
            </DialogTitle>
            <DialogDescription className="text-muted-foreground mt-2">
              Create a standalone billing invoice for a customer. Select preferred currency and export options.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label htmlFor="customerId" className="text-sm font-semibold">Customer ID</Label>
              <Input
                id="customerId"
                placeholder="e.g. CUST-001"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="focus-visible:ring-primary/50"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="currency" className="text-sm font-semibold flex items-center gap-1.5">
                <Globe className="h-4 w-4 text-muted-foreground" /> Billing Currency
              </Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger id="currency" className="focus-visible:ring-primary/50">
                  <SelectValue placeholder="Select Currency" />
                </SelectTrigger>
                <SelectContent className="max-h-[280px]">
                  {CURRENCIES.map(curr => (
                    <SelectItem key={curr.value} value={curr.value}>
                      {curr.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between items-center bg-muted/30 p-3 rounded-lg border border-border/50">
              <Label className="text-sm font-semibold">Line Items</Label>
              <Button type="button" variant="outline" size="sm" onClick={handleAddItem} className="h-8 shadow-sm">
                <Plus className="h-4 w-4 mr-1" /> Add Item
              </Button>
            </div>
            
            <div className="space-y-3">
              {items.map((item, index) => (
                <div key={index} className="flex flex-col sm:flex-row gap-3 items-end border p-4 rounded-lg bg-card shadow-sm hover:shadow-md transition-shadow relative group">
                  <div className="space-y-1.5 flex-1 w-full">
                    <Label className="text-xs font-medium text-muted-foreground">Product Name</Label>
                    <Input 
                      placeholder="Service / Product" 
                      value={item.productName} 
                      onChange={(e) => handleItemChange(index, "productName", e.target.value)} 
                      className="h-9 focus-visible:ring-primary/50"
                    />
                  </div>
                  <div className="space-y-1.5 w-full sm:w-24">
                    <Label className="text-xs font-medium text-muted-foreground">Qty</Label>
                    <Input 
                      type="number" 
                      min="1" 
                      value={item.quantity} 
                      onChange={(e) => handleItemChange(index, "quantity", e.target.value)} 
                      className="h-9 focus-visible:ring-primary/50"
                    />
                  </div>
                  <div className="space-y-1.5 w-full sm:w-32">
                    <Label className="text-xs font-medium text-muted-foreground">Price</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">{currency}</span>
                      <Input 
                        type="number" 
                        min="0" 
                        step="0.01" 
                        value={item.unitPrice} 
                        onChange={(e) => handleItemChange(index, "unitPrice", e.target.value)} 
                        className="h-9 pl-12 focus-visible:ring-primary/50"
                      />
                    </div>
                  </div>
                  <Button 
                    type="button" 
                    variant="ghost" 
                    size="icon" 
                    onClick={() => handleRemoveItem(index)} 
                    disabled={items.length === 1}
                    className="h-9 w-9 text-destructive hover:bg-destructive/10 sm:self-end self-center mt-2 sm:mt-0 opacity-100 sm:opacity-50 sm:group-hover:opacity-100 transition-opacity"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
          
          <div className="flex justify-end pt-2">
            <div className="bg-primary/5 px-4 py-3 rounded-lg border border-primary/20 flex items-center gap-3">
              <span className="text-sm font-medium text-muted-foreground">Total:</span>
              <span className="text-xl font-bold text-primary">{totalAmount.toLocaleString()} {currency}</span>
            </div>
          </div>

          <div className="bg-muted/30 p-4 rounded-lg border border-border/50 space-y-3">
            <Label className="text-sm font-semibold block mb-2">Export Options (On Generation)</Label>
            <div className="flex flex-col sm:flex-row gap-6">
              <label className="flex items-center gap-3 cursor-pointer group">
                <Checkbox 
                  checked={exportPdf} 
                  onCheckedChange={(c) => setExportPdf(c as boolean)} 
                  className="data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                />
                <div className="flex items-center gap-2 text-sm group-hover:text-primary transition-colors">
                  <FileText className="h-4 w-4" />
                  <span>Generate PDF Document</span>
                </div>
              </label>
              <label className="flex items-center gap-3 cursor-pointer group">
                <Checkbox 
                  checked={exportExcel} 
                  onCheckedChange={(c) => setExportExcel(c as boolean)}
                  className="data-[state=checked]:bg-success data-[state=checked]:border-success"
                />
                <div className="flex items-center gap-2 text-sm group-hover:text-success transition-colors">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Generate Excel Sheet</span>
                </div>
              </label>
            </div>
          </div>
        </div>

        <DialogFooter className="p-6 pt-0 sm:justify-between border-t border-border mt-auto bg-card rounded-b-xl">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="w-full sm:w-auto">
            Cancel
          </Button>
          <Button 
            onClick={handleGenerate} 
            disabled={isGeneratingInvoice || !customerId || items.some(i => !i.productName)}
            className="w-full sm:w-auto mt-2 sm:mt-0 shadow-md hover:shadow-lg transition-all"
          >
            {isGeneratingInvoice ? (
              <span className="flex items-center gap-2">
                <div className="h-4 w-4 border-2 border-background border-t-transparent rounded-full animate-spin"></div>
                Generating...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                Confirm & Generate
              </span>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default GenerateInvoiceDialog;
