import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBilling } from "@/hooks/useBilling";
import { Plus, Trash2 } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const GenerateInvoiceDialog: React.FC<Props> = ({ open, onOpenChange }) => {
  const { generateInvoice, isGeneratingInvoice } = useBilling();
  
  const [customerId, setCustomerId] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [items, setItems] = useState([{ productName: "", quantity: 1, unitPrice: 0 }]);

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

  const handleGenerate = async () => {
    if (!customerId || items.length === 0 || items.some(i => !i.productName)) {
      return;
    }
    await generateInvoice({
      customerId,
      currency,
      items: items.map(i => ({
        productName: i.productName,
        quantity: Number(i.quantity),
        unitPrice: Number(i.unitPrice)
      }))
    });
    onOpenChange(false);
    // Reset
    setCustomerId("");
    setItems([{ productName: "", quantity: 1, unitPrice: 0 }]);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Generate Custom Invoice</DialogTitle>
          <DialogDescription>
            Create a standalone billing invoice for a customer.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="customerId">Customer ID</Label>
              <Input
                id="customerId"
                placeholder="e.g. CUST-001"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="currency">Currency</Label>
              <Input
                id="currency"
                placeholder="e.g. USD, INR"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2 mt-4">
            <div className="flex justify-between items-center">
              <Label>Line Items</Label>
              <Button type="button" variant="outline" size="sm" onClick={handleAddItem}>
                <Plus className="h-4 w-4 mr-1" /> Add Item
              </Button>
            </div>
            
            <div className="space-y-3">
              {items.map((item, index) => (
                <div key={index} className="flex gap-2 items-end border p-3 rounded-md bg-muted/20">
                  <div className="space-y-1 flex-1">
                    <Label className="text-xs">Product Name</Label>
                    <Input 
                      placeholder="Service / Product" 
                      value={item.productName} 
                      onChange={(e) => handleItemChange(index, "productName", e.target.value)} 
                    />
                  </div>
                  <div className="space-y-1 w-20">
                    <Label className="text-xs">Qty</Label>
                    <Input 
                      type="number" 
                      min="1" 
                      value={item.quantity} 
                      onChange={(e) => handleItemChange(index, "quantity", e.target.value)} 
                    />
                  </div>
                  <div className="space-y-1 w-24">
                    <Label className="text-xs">Price</Label>
                    <Input 
                      type="number" 
                      min="0" 
                      step="0.01" 
                      value={item.unitPrice} 
                      onChange={(e) => handleItemChange(index, "unitPrice", e.target.value)} 
                    />
                  </div>
                  <Button type="button" variant="destructive" size="icon" onClick={() => handleRemoveItem(index)} disabled={items.length === 1}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleGenerate} disabled={isGeneratingInvoice || !customerId || items.some(i => !i.productName)}>
            {isGeneratingInvoice ? "Generating..." : "Generate Invoice"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default GenerateInvoiceDialog;
