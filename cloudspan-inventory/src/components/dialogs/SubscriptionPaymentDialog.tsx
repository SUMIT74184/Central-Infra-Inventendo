import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { CreditCard, ShieldCheck, Sparkles, Loader2, ArrowRight, AlertTriangle, CheckCircle2 } from "lucide-react";
import { useBilling } from "@/hooks/useBilling";
import { useAuthStore } from "@/stores/authStore";

interface SubscriptionPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  planId: 'free' | 'business' | null;
}

const SubscriptionPaymentDialog: React.FC<SubscriptionPaymentDialogProps> = ({ open, onOpenChange, planId }) => {
  const { initiatePayment, updateSubscription } = useBilling();
  const tenantId = useAuthStore((state) => state.tenantId);
  const [gateway, setGateway] = useState<'STRIPE' | 'RAZORPAY'>('STRIPE');
  const [step, setStep] = useState<'plan' | 'payment' | 'success' | 'downgrade_confirm' | 'downgrade_success'>('plan');
  const [loading, setLoading] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [paymentIntentId, setPaymentIntentId] = useState<string | null>(null);

  // Card input mock fields
  const [cardNumber, setCardNumber] = useState("4242 4242 4242 4242");
  const [cardExpiry, setCardExpiry] = useState("12/28");
  const [cardCvc, setCardCvc] = useState("424");

  // Reset steps on planId change
  useEffect(() => {
    if (open && planId) {
      if (planId === 'free') {
        setStep('downgrade_confirm');
      } else {
        setStep('plan');
      }
    }
  }, [open, planId]);

  const handleInitiate = async () => {
    setLoading(true);
    try {
      const orderId = `SUB-UPGRADE-${tenantId}-${Date.now()}`;
      const response = await initiatePayment({
        orderId,
        amount: 299.00,
        currency: gateway === 'STRIPE' ? 'USD' : 'INR',
        gateway,
        description: `Upgrade tenant ${tenantId} to Business Plan ($299/mo)`
      });

      setClientSecret(response.clientSecret || null);
      setPaymentIntentId(response.gatewayOrderId || null);
      toast.success("Payment session initiated successfully!");
      setStep('payment');
    } catch (e) {
      console.error("Failed to initiate payment", e);
    } finally {
      setLoading(false);
    }
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    setTimeout(() => {
      setLoading(false);
      setStep('success');
      toast.success("Mock payment authorized!");
    }, 2000);
  };

  const handleDowngradeSubmit = async () => {
    setLoading(true);
    try {
      await updateSubscription('BASIC');
      setStep('downgrade_success');
    } catch (e) {
      console.error("Downgrade failed", e);
    } finally {
      setLoading(false);
    }
  };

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
                  <Sparkles className="h-5 w-5 text-primary animate-pulse" /> Upgrade to Business Tier
                </DialogTitle>
                <DialogDescription>
                  Unlock unlimited warehouses, full API access, and advanced integrations.
                </DialogDescription>
              </DialogHeader>

              {/* Plan Pricing summary card */}
              <div className="bg-primary/5 border border-primary/20 rounded-xl p-5 space-y-2">
                <div className="flex justify-between items-baseline">
                  <span className="text-sm font-medium text-muted-foreground">Business Plan</span>
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-foreground">$299</span>
                    <span className="text-sm text-muted-foreground">/month</span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">Billed monthly in USD. Cancel anytime.</p>
              </div>

              {/* Gateway Selection */}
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
                <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
                <Button variant="default" size="sm" className="bg-gradient-to-r from-primary to-indigo-600 hover:opacity-90" onClick={handleInitiate} disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : "Proceed to Checkout"}
                </Button>
              </div>
            </div>
          )}

          {/* UPGRADE STEP 2: Stripe Mock Form */}
          {step === 'payment' && (
            <div className="space-y-6">
              <DialogHeader>
                <DialogTitle className="text-xl font-bold flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-indigo-500" /> Complete Payment via Stripe
                </DialogTitle>
                <DialogDescription>
                  Enter your card details securely below. Powered by Stripe.
                </DialogDescription>
              </DialogHeader>

              {/* Dynamic Payment Details */}
              <div className="border border-border/80 rounded-xl bg-muted/40 p-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Order ID:</span>
                  <span className="font-mono text-xs font-semibold text-foreground truncate max-w-[200px]">{paymentIntentId}</span>
                </div>
                <div className="flex justify-between text-sm font-semibold">
                  <span>Total Due Now:</span>
                  <span className="text-primary">$299.00 USD</span>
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
                    {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : "Pay $299.00"}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* UPGRADE STEP 3: Payment Success screen */}
          {step === 'success' && (
            <div className="space-y-6 text-center py-4">
              <div className="mx-auto h-16 w-16 bg-success/10 rounded-full flex items-center justify-center border border-success/20 animate-bounce">
                <ShieldCheck className="h-10 w-10 text-success" />
              </div>

              <div className="space-y-2">
                <h3 className="text-2xl font-bold text-foreground">Payment Initiated!</h3>
                <p className="text-sm text-muted-foreground">
                  Your payment has been created in status <code className="bg-primary/10 text-primary px-1.5 py-0.5 rounded font-mono text-xs">INITIATED</code>.
                </p>
              </div>

              {/* Developer Webhook Integration Guide */}
              <div className="border border-warning/30 bg-warning/5 rounded-xl p-4 text-left space-y-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-warning animate-pulse" />
                  <span className="text-xs font-bold text-warning uppercase tracking-wider">Trigger the Stripe Webhook</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  To complete the payment lifecycle, Spring Security allows Stripe's servers to call the public webhook endpoint. You can trigger it instantly using the Stripe CLI:
                </p>
                <div className="bg-black/80 rounded-lg p-3 font-mono text-[10px] text-amber-300 select-all overflow-x-auto whitespace-nowrap border border-white/5">
                  {`stripe trigger payment_intent.succeeded`}
                </div>
                <p className="text-[10px] text-muted-foreground italic">
                  Once run, Stripe's webhook will securely call our endpoint, marking this payment as SUCCESS and instantly upgrading your tenant dashboard limits!
                </p>
              </div>

              <div className="flex justify-center pt-2">
                <Button variant="default" size="sm" onClick={() => {
                  updateSubscription('PREMIUM');
                  onOpenChange(false);
                  setStep('plan');
                }} className="flex items-center gap-1.5">
                  Return to Dashboard <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* DOWNGRADE STEP 1: Confirmation */}
          {step === 'downgrade_confirm' && (
            <div className="space-y-6">
              <DialogHeader>
                <DialogTitle className="text-xl font-bold flex items-center gap-2 text-warning">
                  <AlertTriangle className="h-5 w-5 text-warning animate-pulse" /> Confirm Plan Downgrade
                </DialogTitle>
                <DialogDescription>
                  Are you sure you want to downgrade back to the Free Tier?
                </DialogDescription>
              </DialogHeader>

              <div className="border border-warning/20 bg-warning/5 rounded-xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-warning uppercase tracking-wider">What happens when you downgrade:</h4>
                <ul className="space-y-2 text-xs text-muted-foreground list-disc pl-4">
                  <li>Warehouse allocation limit drops from **10 to 1**.</li>
                  <li>Team roster user limit drops from **10 to 1**.</li>
                  <li>Daily API call throughput drops from **1000 to 100/day**.</li>
                  <li>Advanced analytics and priority support are restricted.</li>
                </ul>
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
                <Button variant="destructive" size="sm" onClick={handleDowngradeSubmit} disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : "Confirm Downgrade"}
                </Button>
              </div>
            </div>
          )}

          {/* DOWNGRADE STEP 2: Downgrade Success Screen */}
          {step === 'downgrade_success' && (
            <div className="space-y-6 text-center py-4">
              <div className="mx-auto h-16 w-16 bg-success/10 rounded-full flex items-center justify-center border border-success/20 animate-bounce">
                <CheckCircle2 className="h-10 w-10 text-success" />
              </div>

              <div className="space-y-2">
                <h3 className="text-2xl font-bold text-foreground">Downgraded to Free Tier</h3>
                <p className="text-sm text-muted-foreground">
                  Your tenant subscription has been successfully reset to the Free Tier.
                </p>
              </div>

              <div className="flex justify-center pt-2">
                <Button variant="default" size="sm" onClick={() => { onOpenChange(false); }} className="flex items-center gap-1.5">
                  Return to Dashboard <ArrowRight className="h-4 w-4" />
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
