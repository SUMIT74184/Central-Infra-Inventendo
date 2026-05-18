import React, { useState } from "react";
import { TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { format } from "date-fns";

const MarketplaceBillingPage: React.FC = () => {
  const [marketServices, setMarketServices] = useState<{name: string, price: number, quantity: number}[]>([]);
  const [taxRate, setTaxRate] = useState(18); // Default 18%
  const [taxName, setTaxName] = useState("GST");
  const [companyName, setCompanyName] = useState("My Company");
  const [logoUrl, setLogoUrl] = useState("");
  const [newServiceName, setNewServiceName] = useState("");
  const [newServicePrice, setNewServicePrice] = useState(0);
  const [newServiceQuantity, setNewServiceQuantity] = useState(1);

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <TrendingUp className="h-6 w-6" /> Marketplace Billing (BaaS)
          </h1>
          <p className="text-sm text-muted-foreground">Add services, calculate taxes, and generate custom invoices for 3rd parties.</p>
        </div>
      </div>

      <div className="bg-card rounded-lg border shadow-card p-6 mb-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Column: Form */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Company Name</label>
                <input type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="w-full bg-secondary rounded-lg px-3 py-2 text-sm" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Logo URL</label>
                <input type="text" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} className="w-full bg-secondary rounded-lg px-3 py-2 text-sm" placeholder="https://..." />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Tax Name</label>
                <input type="text" value={taxName} onChange={(e) => setTaxName(e.target.value)} className="w-full bg-secondary rounded-lg px-3 py-2 text-sm" placeholder="GST/VAT" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Tax Rate (%)</label>
                <input type="number" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} className="w-full bg-secondary rounded-lg px-3 py-2 text-sm" />
              </div>
            </div>

            <div className="border-t pt-4">
              <h4 className="font-semibold mb-2">Add Service/Product</h4>
              <div className="grid grid-cols-3 gap-2">
                <input type="text" value={newServiceName} onChange={(e) => setNewServiceName(e.target.value)} placeholder="Service Name" className="col-span-1 bg-secondary rounded-lg px-3 py-2 text-sm" />
                <input type="number" value={newServicePrice} onChange={(e) => setNewServicePrice(Number(e.target.value))} placeholder="Price" className="bg-secondary rounded-lg px-3 py-2 text-sm" />
                <input type="number" value={newServiceQuantity} onChange={(e) => setNewServiceQuantity(Number(e.target.value))} placeholder="Qty" className="bg-secondary rounded-lg px-3 py-2 text-sm" />
              </div>
              <Button size="sm" className="mt-2 w-full" onClick={() => {
                if (!newServiceName.trim()) return;
                setMarketServices([...marketServices, {name: newServiceName, price: newServicePrice, quantity: newServiceQuantity}]);
                setNewServiceName("");
                setNewServicePrice(0);
                setNewServiceQuantity(1);
              }}>Add Service</Button>
            </div>
          </div>

          {/* Right Column: Summary */}
          <div className="border rounded-lg p-4 bg-secondary/20">
            <h4 className="font-semibold mb-2">Invoice Preview & Summary</h4>
            {logoUrl && <img src={logoUrl} alt="Logo" className="h-8 mb-2" />}
            <div className="text-sm font-bold">{companyName}</div>
            <div className="text-xs text-muted-foreground mb-4">Date: {format(new Date(), 'MMM d, yyyy')}</div>

            <table className="w-full text-sm mb-4">
              <thead>
                <tr className="border-b"><th className="text-left">Service</th><th>Qty</th><th>Price</th><th>Total</th></tr>
              </thead>
              <tbody>
                {marketServices.map((s, idx) => (
                  <tr key={idx} className="border-b">
                    <td>{s.name}</td>
                    <td className="text-center">{s.quantity}</td>
                    <td className="text-right">${s.price.toFixed(2)}</td>
                    <td className="text-right">${(s.price * s.quantity).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Calculations */}
            {(() => {
              const subtotal = marketServices.reduce((sum, s) => sum + s.price * s.quantity, 0);
              const tax = subtotal * (taxRate / 100);
              const total = subtotal + tax;
              return (
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between"><span>Subtotal:</span><span>${subtotal.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>{taxName} ({taxRate}%):</span><span>${tax.toFixed(2)}</span></div>
                  <div className="flex justify-between font-bold text-base border-t pt-1"><span>Total:</span><span>${total.toFixed(2)}</span></div>
                </div>
              );
            })()}

            <Button className="w-full mt-4" onClick={() => {
              toast.success("Invoice generated successfully! (Mock)");
            }}>Generate Final Invoice</Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MarketplaceBillingPage;
