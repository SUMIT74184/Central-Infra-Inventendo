import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CreditCard, ShieldCheck, Sparkles, Loader2, ArrowRight, AlertTriangle, CheckCircle2 } from "lucide-react";
import { useBilling, Plan, formatLimit, tierRank } from "@/hooks/useBilling";
import { useAuthStore } from "@/stores/authStore";

interface SubscriptionPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetPlan: Plan | null;
  currentPlan: Plan | null;
}

type Step = 'plan' | 'payment' | 'success' | 'downgrade_confirm' | 'downgrade_success';

/** Limits shown when comparing two plans. */
const LIMIT_ROWS: { key: keyof Plan; label: string }[] = [
  { key: 'maxWarehouses', label: 'Warehouses' },
  { key: 'maxSkus', label: 'SKUs' },
  { key: 'maxUsers', label: 'Team members per tenant' },
  { key: 'maxTenants', label: 'Tenants in your organization' },
  { key: 'apiCallsPerDay', label: 'API calls per day' },
  { key: 'maxStorageGb', label: 'Storage (GB)' },
];

const SubscriptionPaymentDialog: React.FC<SubscriptionPaymentDialogProps> = ({ open, onOpenChange, targetPlan, currentPlan }) => {
  const { initiatePayment, updateSubscription } = useBilling();
  const tenantId = useAuthStore((state) => state.tenantId);
  const [gateway, setGateway] = useState<'STRIPE' | 'RAZORPAY'>('STRIPE');
  const [step, setStep] = useState<Step>('plan');
  const [loading, setLoading] = useState(false);
  const [paymentIntentId, setPaymentIntentId] = useState<string | null>(null);

  // Card input mock fields
  const [cardNumber, setCardNumber] = useState("4242 4242 4242 4242");
  const [cardExpiry, setCardExpiry] = useState("12/28");
  const [cardCvc, setCardCvc] = useState("424");

  const isDowngrade = !!targetPlan && tierRank(targetPlan.tier) < tierRank(currentPlan?.tier);
  const price = targetPlan?.monthlyPrice ?? 0;

  useEffect(() => {
    if (open && targetPlan) {
      setStep(isDowngrade || price === 0 ? 'downgrade_confirm' : 'plan');
    }
  }, [open, targetPlan, isDowngrade, price]);

  if (!targetPlan) return null;

  const lostLimits = currentPlan
    ? LIMIT_ROWS.filter(({ key }) => currentPlan[key] !== targetPlan[key])
    : [];
  const lostFeatures = currentPlan
    ? currentPlan.features.filter((f) => !targetPlan.features.includes(f))
    : [];

  const handleInitiate = async () => {
    setLoading(true);
    try {
      const orderId = `SUB-${targetPlan.tier}-${tenantId}-${Date.now()}`;
      const response = await initiatePayment({
        orderId,
        amount: price,
        currency: gateway === 'STRIPE' ? 'USD' : 'INR',
        gateway,
        description: `Subscribe ${tenantId} to ${targetPlan.name} plan ($${price}/mo)`
      });
      setPaymentIntentId(response.gatewayOrderId || orderId);
      setStep('payment');
    } catch (e) {
      console.error("Failed to initiate payment", e);
    } finally {
      setLoading(false);
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      // Test-mode checkout: the card form is simulated, then the plan is applied
      await updateSubscription(targetPlan.tier);
      setStep('success');
    } catch (err) {
      console.error("Subscription change failed", err);
    } finally {
      setLoading(false);
    }
  };

  const handleDowngradeSubmit = async () => {
    setLoading(true);
    try {
      await updateSubscription(targetPlan.tier);
      setStep('downgrade_success');
    } catch (e) {
      console.error("Downgrade failed", e);
    } finally {
      setLoading(false);
    }
  };

  const close = () => onOpenChange(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] bg-background/95 backdrop-blur-xl border border-border shadow-2xl rounded-2xl overflow-hidden p-0">

        {/* Decorative Top Banner */}
        <div className="h-2 bg-gradient-to-r from-primary via-purple-500 to-indigo-600" />

        <div className="p-6 space-y-6">

          {/* UPGRADE STEP 1: Plan Summary */}
          {step === 'plan' && (
            <div className="space-y-6">
              <DialogHeader>
                <DialogTitle className="text-xl font-bold flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary animate-pulse" /> Upgrade to {targetPlan.name}
                </DialogTitle>
                <DialogDescription>
                  New limits apply to every tenant in your organization as soon as payment completes.
                </DialogDescription>
              </DialogHeader>

              <div className="bg-primary/5 border border-primary/20 rounded-xl p-5 space-y-3">
                <div className="flex justify-between items-baseline">
                  <span className="text-sm font-medium text-muted-foreground">{targetPlan.name} Plan</span>
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-foreground">${price}</span>
                    <span className="text-sm text-muted-foreground">/month</span>
                  </div>
                </div>
                <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {LIMIT_ROWS.map(({ key, label }) => (
                    <li key={key} className="flex justify-between gap-2">
                      <span>{label}</span>
                      <span className="font-semibold text-foreground">{formatLimit(targetPlan[key] as number)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-foreground">Select Payment Method</h4>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setGateway('STRIPE')}
                    className={`flex flex-col items-center justify-center p-4 border rounded-xl gap-2 transition-all ${gateway === 'STRIPE' ? 'border-primary bg-primary/5 shadow-sm ring-1 ring-primary' : 'border-border bg-card hover:bg-accent'}`}
                  >
                    <CreditCard className="h-6 w-6 text-indigo-500" />
                    <span className="text-xs font-semibold">Stripe (USD)</span>
                  </button>
                  <button
                    onClick={() => setGateway('RAZORPAY')}
                    className={`flex flex-col items-center justify-center p-4 border rounded-xl gap-2 transition-all ${gateway === 'RAZORPAY' ? 'border-primary bg-primary/5 shadow-sm ring-1 ring-primary' : 'border-border bg-card hover:bg-accent'}`}
                  >
                    <span className="text-lg font-extrabold text-blue-500 italic">UPI</span>
                    <span className="text-xs font-semibold">Razorpay (INR)</span>
                  </button>
                </div>
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <Button variant="outline" size="sm" onClick={close}>Cancel</Button>
                <Button variant="default" size="sm" className="bg-gradient-to-r from-primary to-indigo-600 hover:opacity-90" onClick={handleInitiate} disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : "Proceed to Checkout"}
                </Button>
              </div>
            </div>
          )}

          {/* UPGRADE STEP 2: Card form (test mode) */}
          {step === 'payment' && (
            <div className="space-y-6">
              <DialogHeader>
                <DialogTitle className="text-xl font-bold flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-indigo-500" /> Complete Payment
                </DialogTitle>
                <DialogDescription>
                  Test mode — no real charge is made.
                </DialogDescription>
              </DialogHeader>

              <div className="border border-border/80 rounded-xl bg-muted/40 p-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Order ID:</span>
                  <span className="font-mono text-xs font-semibold text-foreground truncate max-w-[200px]">{paymentIntentId}</span>
                </div>
                <div className="flex justify-between text-sm font-semibold">
                  <span>Total Due Now:</span>
                  <span className="text-primary">${price.toFixed(2)} {gateway === 'STRIPE' ? 'USD' : 'INR'}</span>
                </div>
              </div>

              <form onSubmit={handlePaymentSubmit} className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Card Number</label>
                  <div className="relative">
                    <input
                      type="text"
                      className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary font-mono"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      placeholder="4242 4242 4242 4242"
                      required
                    />
                    <CreditCard className="absolute right-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Expiration Date</label>
                    <input
                      type="text"
                      className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary font-mono"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="MM/YY"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">CVC</label>
                    <input
                      type="password"
                      className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary font-mono"
                      value={cardCvc}
                      onChange={(e) => setCardCvc(e.target.value)}
                      placeholder="123"
                      maxLength={3}
                      required
                    />
                  </div>
                </div>

                <div className="flex gap-3 justify-end pt-4">
                  <Button variant="outline" size="sm" type="button" onClick={() => setStep('plan')}>Back</Button>
                  <Button variant="default" size="sm" className="bg-gradient-to-r from-primary to-indigo-600 hover:opacity-90 w-full sm:w-auto" type="submit" disabled={loading}>
                    {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : `Pay $${price.toFixed(2)}`}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* UPGRADE STEP 3: Success */}
          {step === 'success' && (
            <div className="space-y-6 text-center py-4">
              <div className="mx-auto h-16 w-16 bg-success/10 rounded-full flex items-center justify-center border border-success/20">
                <ShieldCheck className="h-10 w-10 text-success" />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-bold text-foreground">You're on {targetPlan.name}</h3>
                <p className="text-sm text-muted-foreground">
                  The new limits are active for every tenant in your organization.
                </p>
              </div>
              <div className="flex justify-center pt-2">
                <Button variant="default" size="sm" onClick={close} className="flex items-center gap-1.5">
                  Return to Billing <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* DOWNGRADE STEP 1: Confirmation */}
          {step === 'downgrade_confirm' && (
            <div className="space-y-6">
              <DialogHeader>
                <DialogTitle className="text-xl font-bold flex items-center gap-2 text-warning">
                  <AlertTriangle className="h-5 w-5 text-warning" /> Switch to {targetPlan.name}?
                </DialogTitle>
                <DialogDescription>
                  Existing data is kept, but you won't be able to add more than the new limits allow.
                </DialogDescription>
              </DialogHeader>

              <div className="border border-warning/20 bg-warning/5 rounded-xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-warning uppercase tracking-wider">What changes</h4>
                <ul className="space-y-2 text-xs text-muted-foreground list-disc pl-4">
                  {lostLimits.map(({ key, label }) => (
                    <li key={key}>
                      {label}: <strong>{formatLimit(currentPlan?.[key] as number)}</strong> → <strong>{formatLimit(targetPlan[key] as number)}</strong>
                    </li>
                  ))}
                  {lostFeatures.length > 0 && <li>No longer included: {lostFeatures.join(", ")}</li>}
                </ul>
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <Button variant="outline" size="sm" onClick={close}>Cancel</Button>
                <Button variant="destructive" size="sm" onClick={handleDowngradeSubmit} disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : "Confirm Change"}
                </Button>
              </div>
            </div>
          )}

          {/* DOWNGRADE STEP 2: Success */}
          {step === 'downgrade_success' && (
            <div className="space-y-6 text-center py-4">
              <div className="mx-auto h-16 w-16 bg-success/10 rounded-full flex items-center justify-center border border-success/20">
                <CheckCircle2 className="h-10 w-10 text-success" />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-bold text-foreground">Switched to {targetPlan.name}</h3>
                <p className="text-sm text-muted-foreground">Your organization's limits have been updated.</p>
              </div>
              <div className="flex justify-center pt-2">
                <Button variant="default" size="sm" onClick={close} className="flex items-center gap-1.5">
                  Return to Billing <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SubscriptionPaymentDialog;
