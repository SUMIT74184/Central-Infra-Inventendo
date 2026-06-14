import React, { useState } from "react";
import { TrendingUp, Globe, FileText, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { format } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { exportData } from "@/utils/exportUtils";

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

const MarketplaceBillingPage: React.FC = () => {
  const [marketServices, setMarketServices] = useState<{name: string, price: number, quantity: number}[]>([]);
  const [taxRate, setTaxRate] = useState(18); // Default 18%
  const [taxName, setTaxName] = useState("GST");
  const [companyName, setCompanyName] = useState("My Company");
  const [logoUrl, setLogoUrl] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [exportPdf, setExportPdf] = useState(false);
  const [exportExcel, setExportExcel] = useState(false);
  
  const [newServiceName, setNewServiceName] = useState("");
  const [newServicePrice, setNewServicePrice] = useState(0);
  const [newServiceQuantity, setNewServiceQuantity] = useState(1);

  const handleGenerateInvoice = () => {
    if (marketServices.length === 0) {
      toast.error("Please add at least one service before generating.");
      return;
    }
    
    const invoiceNumber = `INV-${Date.now()}`;
    
    const exportItems = marketServices.map(s => ({
      ...s,
      currency,
      total: s.price * s.quantity
    }));

    if (exportPdf) {
      exportData({ data: exportItems, fileName: invoiceNumber, format: 'pdf' });
    }
    if (exportExcel) {
      exportData({ data: exportItems, fileName: invoiceNumber, format: 'xlsx' });
    }
    
    toast.success("Invoice generated successfully! (Mock)");
    
    // Optional reset logic here
  };

  return (
    <div className="p-6 space-y-6 animate-fade-in max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-3">
            <TrendingUp className="h-8 w-8 text-primary" /> Marketplace Billing (BaaS)
          </h1>
          <p className="text-muted-foreground mt-1 text-sm sm:text-base">Add services, calculate taxes, and generate custom invoices for 3rd parties.</p>
        </div>
      </div>

      <div className="bg-card rounded-xl border shadow-lg overflow-hidden mb-6">
        <div className="grid grid-cols-1 lg:grid-cols-2">
          {/* Left Column: Form */}
          <div className="p-6 sm:p-8 space-y-6 bg-card">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-foreground">Company Name</label>
                <input type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="w-full bg-secondary/50 border border-border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary/50 outline-none transition-all" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Globe className="h-4 w-4 text-muted-foreground" /> Billing Currency
                </label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger className="w-full bg-secondary/50 border-border h-[42px]">
                    <SelectValue placeholder="Select Currency" />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map(curr => (
                      <SelectItem key={curr.value} value={curr.value}>
                        {curr.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <label className="text-sm font-semibold text-foreground">Logo URL (Optional)</label>
                <input type="text" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} className="w-full bg-secondary/50 border border-border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary/50 outline-none transition-all" placeholder="https://..." />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-5 pt-2 border-t border-border/50">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-foreground">Tax Name</label>
                <input type="text" value={taxName} onChange={(e) => setTaxName(e.target.value)} className="w-full bg-secondary/50 border border-border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary/50 outline-none transition-all" placeholder="GST/VAT" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold text-foreground">Tax Rate (%)</label>
                <input type="number" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} className="w-full bg-secondary/50 border border-border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary/50 outline-none transition-all" />
              </div>
            </div>

            <div className="border-t border-border/50 pt-6">
              <h4 className="font-bold mb-4 text-lg">Add Service/Product</h4>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="space-y-1.5 sm:col-span-5">
                  <label className="text-xs font-medium text-muted-foreground">Name</label>
                  <input type="text" value={newServiceName} onChange={(e) => setNewServiceName(e.target.value)} placeholder="Service Name" className="w-full bg-secondary/50 border border-border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary/50 outline-none transition-all" />
                </div>
                <div className="space-y-1.5 sm:col-span-3">
                  <label className="text-xs font-medium text-muted-foreground">Price</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">{currency}</span>
                    <input type="number" value={newServicePrice} onChange={(e) => setNewServicePrice(Number(e.target.value))} placeholder="Price" className="w-full bg-secondary/50 border border-border rounded-lg pl-10 pr-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/50 outline-none transition-all" />
                  </div>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-medium text-muted-foreground">Qty</label>
                  <input type="number" value={newServiceQuantity} onChange={(e) => setNewServiceQuantity(Number(e.target.value))} placeholder="Qty" className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/50 outline-none transition-all" />
                </div>
                <div className="sm:col-span-2">
                  <Button className="w-full h-[42px]" onClick={() => {
                    if (!newServiceName.trim()) return;
                    setMarketServices([...marketServices, {name: newServiceName, price: newServicePrice, quantity: newServiceQuantity}]);
                    setNewServiceName("");
                    setNewServicePrice(0);
                    setNewServiceQuantity(1);
                  }}>Add</Button>
                </div>
              </div>
            </div>
            
            <div className="bg-muted/30 p-5 rounded-xl border border-border/50 space-y-4 mt-6">
              <label className="text-sm font-bold block">Export Options (On Generation)</label>
              <div className="flex flex-col sm:flex-row gap-6">
                <label className="flex items-center gap-3 cursor-pointer group">
                  <Checkbox 
                    checked={exportPdf} 
                    onCheckedChange={(c) => setExportPdf(c as boolean)} 
                    className="data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                  />
                  <div className="flex items-center gap-2 text-sm font-medium group-hover:text-primary transition-colors">
                    <FileText className="h-4 w-4" />
                    <span>PDF Document</span>
                  </div>
                </label>
                <label className="flex items-center gap-3 cursor-pointer group">
                  <Checkbox 
                    checked={exportExcel} 
                    onCheckedChange={(c) => setExportExcel(c as boolean)}
                    className="data-[state=checked]:bg-success data-[state=checked]:border-success"
                  />
                  <div className="flex items-center gap-2 text-sm font-medium group-hover:text-success transition-colors">
                    <FileSpreadsheet className="h-4 w-4" />
                    <span>Excel Sheet</span>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {/* Right Column: Summary */}
          <div className="bg-secondary/10 p-6 sm:p-8 border-l border-border/50 flex flex-col h-full">
            <h4 className="font-bold mb-6 text-lg border-b pb-4">Invoice Preview & Summary</h4>
            
            <div className="bg-card p-6 rounded-xl border shadow-sm flex-1">
              {logoUrl && <img src={logoUrl} alt="Logo" className="h-10 mb-4 object-contain" />}
              <div className="text-xl font-black text-primary mb-1">{companyName || "Your Company Name"}</div>
              <div className="text-sm text-muted-foreground mb-6 font-medium">Date: {format(new Date(), 'MMM d, yyyy')}</div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm mb-6">
                  <thead>
                    <tr className="border-b-2 border-border text-muted-foreground">
                      <th className="text-left pb-3 font-semibold">Service</th>
                      <th className="text-center pb-3 font-semibold">Qty</th>
                      <th className="text-right pb-3 font-semibold">Price</th>
                      <th className="text-right pb-3 font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {marketServices.length > 0 ? marketServices.map((s, idx) => (
                      <tr key={idx} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 font-medium">{s.name}</td>
                        <td className="py-3 text-center">{s.quantity}</td>
                        <td className="py-3 text-right tabular-nums">{s.price.toFixed(2)} {currency}</td>
                        <td className="py-3 text-right font-semibold tabular-nums">{(s.price * s.quantity).toFixed(2)} {currency}</td>
                      </tr>
                    )) : (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-muted-foreground italic">No services added yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Calculations */}
              {(() => {
                const subtotal = marketServices.reduce((sum, s) => sum + s.price * s.quantity, 0);
                const tax = subtotal * (taxRate / 100);
                const total = subtotal + tax;
                return (
                  <div className="space-y-2 text-sm bg-muted/40 p-4 rounded-lg">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Subtotal:</span>
                      <span className="tabular-nums font-medium">{subtotal.toFixed(2)} {currency}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>{taxName || "Tax"} ({taxRate}%):</span>
                      <span className="tabular-nums font-medium">{tax.toFixed(2)} {currency}</span>
                    </div>
                    <div className="flex justify-between font-bold text-lg border-t border-border/80 pt-2 mt-2 text-foreground">
                      <span>Total:</span>
                      <span className="tabular-nums text-primary">{total.toFixed(2)} {currency}</span>
                    </div>
                  </div>
                );
              })()}
            </div>

            <Button size="lg" className="w-full mt-6 text-base font-bold shadow-md hover:shadow-lg transition-all" onClick={handleGenerateInvoice}>
              Generate Final Invoice
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MarketplaceBillingPage;

