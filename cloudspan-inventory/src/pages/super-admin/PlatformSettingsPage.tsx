import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { formatDistanceToNow, format } from "date-fns";
import {
  Settings, Globe, ShieldCheck, Wrench, Megaphone, Layers, ScrollText, Save, Loader2, RotateCcw, UserPlus, Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useBilling, Plan, SubscriptionTier, UNLIMITED } from "@/hooks/useBilling";
import {
  PlatformSettings, useAuditLog, usePlatformSettings, useResetPlan, useUpdatePlan, useUpdateSettings,
} from "@/hooks/usePlatform";

const Section: React.FC<{ icon: React.ComponentType<{ className?: string }>; title: string; description?: string; children: React.ReactNode }> = ({ icon: Icon, title, description, children }) => (
  <div className="bg-card rounded-lg border shadow-card p-6 space-y-4">
    <div>
      <h3 className="section-title flex items-center gap-2"><Icon className="h-5 w-5" /> {title}</h3>
      {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
    </div>
    {children}
  </div>
);

const ToggleRow: React.FC<{ label: string; description: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, description, checked, onChange }) => (
  <div className="flex items-start justify-between gap-4 py-1">
    <div>
      <p className="text-sm font-medium text-foreground">{label}</p>
      <p className="text-xs text-muted-foreground">{description}</p>
    </div>
    <Switch checked={checked} onCheckedChange={onChange} />
  </div>
);

/** Platform-wide settings for super admins. Every change is enforced server-side and audited. */
const PlatformSettingsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") ?? "general";
  const settingsQuery = usePlatformSettings();
  const updateSettings = useUpdateSettings();
  const [draft, setDraft] = useState<PlatformSettings | null>(null);

  useEffect(() => {
    if (settingsQuery.data) setDraft(settingsQuery.data);
  }, [settingsQuery.data]);

  const dirty = !!draft && !!settingsQuery.data && JSON.stringify(draft) !== JSON.stringify(settingsQuery.data);
  const set = <K extends keyof PlatformSettings>(key: K, value: PlatformSettings[K]) =>
    setDraft((d) => (d ? { ...d, [key]: value } : d));

  if (settingsQuery.isLoading || !draft) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        {settingsQuery.isError
          ? <p className="text-sm text-muted-foreground">Couldn't load settings — super admin access required.</p>
          : <Loader2 className="h-8 w-8 animate-spin text-primary" />}
      </div>
    );
  }

  const saveBar = (
    <div className="flex items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">
        {draft.updatedAt
          ? `Last changed ${formatDistanceToNow(new Date(draft.updatedAt), { addSuffix: true })}${draft.updatedBy ? ` by ${draft.updatedBy}` : ""}`
          : "Using default settings"}
      </p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={!dirty} onClick={() => setDraft(settingsQuery.data!)}>Discard</Button>
        <Button size="sm" disabled={!dirty || updateSettings.isPending} onClick={() => updateSettings.mutate(draft)}>
          {updateSettings.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />} Save changes
        </Button>
      </div>
    </div>
  );

  return (
    <div className="p-6 space-y-6 animate-fade-in max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <Settings className="h-6 w-6" /> System Settings
        </h1>
        <p className="text-sm text-muted-foreground">Platform-wide configuration. Changes take effect within a minute and are recorded in the audit log.</p>
      </div>

      <Tabs value={tab} onValueChange={(v) => setSearchParams({ tab: v })}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="general"><Globe className="h-4 w-4 mr-1" /> General</TabsTrigger>
          <TabsTrigger value="security"><ShieldCheck className="h-4 w-4 mr-1" /> Access & Security</TabsTrigger>
          <TabsTrigger value="operations"><Wrench className="h-4 w-4 mr-1" /> Maintenance & Announcements</TabsTrigger>
          <TabsTrigger value="plans"><Layers className="h-4 w-4 mr-1" /> Plans & Pricing</TabsTrigger>
          <TabsTrigger value="audit"><ScrollText className="h-4 w-4 mr-1" /> Audit Log</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="space-y-6 mt-6">
          <Section icon={Globe} title="Platform" description="How the platform identifies itself to tenants.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="platformName">Platform name</Label>
                <Input id="platformName" value={draft.platformName ?? ""} onChange={(e) => set("platformName", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="supportEmail">Support email</Label>
                <Input id="supportEmail" type="email" value={draft.supportEmail ?? ""} onChange={(e) => set("supportEmail", e.target.value)} />
              </div>
            </div>
          </Section>
          <Section icon={Sparkles} title="Features">
            <ToggleRow label="AI assistant" description="Show the AI chat assistant on public pages."
              checked={draft.aiAssistantEnabled} onChange={(v) => set("aiAssistantEnabled", v)} />
          </Section>
          {saveBar}
        </TabsContent>

        <TabsContent value="security" className="space-y-6 mt-6">
          <Section icon={UserPlus} title="Registration" description="Controls for new organizations signing up.">
            <ToggleRow label="Allow new organizations to sign up" description="When off, the signup page rejects new organizations."
              checked={draft.allowSignups} onChange={(v) => set("allowSignups", v)} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="space-y-2">
                <Label>Plan for new organizations</Label>
                <Select value={draft.defaultTier} onValueChange={(v) => set("defaultTier", v as SubscriptionTier)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BASIC">Free</SelectItem>
                    <SelectItem value="STANDARD">Starter</SelectItem>
                    <SelectItem value="PREMIUM">Business</SelectItem>
                    <SelectItem value="ENTERPRISE">Enterprise</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="trialDays">Trial length (days)</Label>
                <Input id="trialDays" type="number" min={0} max={365} value={draft.trialDays}
                  onChange={(e) => set("trialDays", Math.max(0, parseInt(e.target.value) || 0))} />
                <p className="text-xs text-muted-foreground">With a paid default plan, new orgs get it as a trial and drop to Free when it ends. 0 = no trial.</p>
              </div>
            </div>
          </Section>
          <Section icon={ShieldCheck} title="Password policy" description="Applied when users sign up, are invited, or change their password.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="pwLen">Minimum length</Label>
                <Input id="pwLen" type="number" min={6} max={128} value={draft.passwordMinLength}
                  onChange={(e) => set("passwordMinLength", parseInt(e.target.value) || 6)} />
              </div>
            </div>
            <ToggleRow label="Require complex passwords" description="Upper- and lower-case letters, a number and a symbol."
              checked={draft.passwordRequireComplexity} onChange={(v) => set("passwordRequireComplexity", v)} />
          </Section>
          {saveBar}
        </TabsContent>

        <TabsContent value="operations" className="space-y-6 mt-6">
          <Section icon={Wrench} title="Maintenance mode" description="Blocks every tenant request at the API gateway. Super admins keep full access.">
            <ToggleRow label="Maintenance mode" description="Tenants see the message below instead of their data."
              checked={draft.maintenanceMode} onChange={(v) => set("maintenanceMode", v)} />
            <div className="space-y-2">
              <Label htmlFor="mMsg">Maintenance message</Label>
              <Textarea id="mMsg" rows={2} value={draft.maintenanceMessage ?? ""} onChange={(e) => set("maintenanceMessage", e.target.value)} />
            </div>
          </Section>
          <Section icon={Megaphone} title="Announcement banner" description="Shown at the top of every signed-in user's screen.">
            <ToggleRow label="Show announcement" description="Use it for releases, incidents or planned downtime."
              checked={draft.announcementEnabled} onChange={(v) => set("announcementEnabled", v)} />
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="space-y-2 sm:col-span-3">
                <Label htmlFor="aMsg">Message</Label>
                <Input id="aMsg" value={draft.announcementMessage ?? ""} onChange={(e) => set("announcementMessage", e.target.value)} placeholder="e.g. Scheduled maintenance on Sunday 02:00–03:00 UTC" />
              </div>
              <div className="space-y-2">
                <Label>Level</Label>
                <Select value={draft.announcementLevel} onValueChange={(v) => set("announcementLevel", v as PlatformSettings["announcementLevel"])}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="info">Info</SelectItem>
                    <SelectItem value="warning">Warning</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </Section>
          {saveBar}
        </TabsContent>

        <TabsContent value="plans" className="mt-6">
          <PlansEditor />
        </TabsContent>

        <TabsContent value="audit" className="mt-6">
          <AuditLogTable />
        </TabsContent>
      </Tabs>
    </div>
  );
};

// ------------------------------------------------------------------ plans

const LIMIT_FIELDS: { key: keyof Plan; label: string }[] = [
  { key: "maxUsers", label: "Team members / tenant" },
  { key: "maxTenants", label: "Tenants / org" },
  { key: "maxWarehouses", label: "Warehouses" },
  { key: "maxSkus", label: "SKUs" },
  { key: "maxStorageGb", label: "Storage (GB)" },
  { key: "apiCallsPerDay", label: "API calls / day" },
];

const FLAG_FIELDS: { key: keyof Plan; label: string }[] = [
  { key: "apiAccess", label: "API access" },
  { key: "advancedAnalytics", label: "Advanced analytics" },
  { key: "prioritySupport", label: "Priority support" },
  { key: "customIntegrations", label: "Custom integrations" },
];

const PlansEditor: React.FC = () => {
  const { plans, isLoadingPlans } = useBilling();
  if (isLoadingPlans) return <Loader2 className="h-6 w-6 animate-spin text-primary" />;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Saving a plan immediately re-applies its limits to every tenant on it. Use unlimited for no cap.
      </p>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {plans.map((p) => <PlanCard key={p.tier} plan={p} />)}
      </div>
    </div>
  );
};

const PlanCard: React.FC<{ plan: Plan }> = ({ plan }) => {
  const [draft, setDraft] = useState<Plan>(plan);
  const [features, setFeatures] = useState(plan.features.join("\n"));
  const updatePlan = useUpdatePlan();
  const resetPlan = useResetPlan();

  useEffect(() => {
    setDraft(plan);
    setFeatures(plan.features.join("\n"));
  }, [plan]);

  const next: Plan = { ...draft, features: features.split("\n").map((f) => f.trim()).filter(Boolean) };
  const dirty = JSON.stringify(next) !== JSON.stringify(plan);
  const setField = (key: keyof Plan, value: unknown) => setDraft((d) => ({ ...d, [key]: value }));

  return (
    <div className="bg-card rounded-lg border shadow-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted-foreground">{plan.tier}</span>
        <Button variant="ghost" size="sm" disabled={resetPlan.isPending}
          onClick={() => window.confirm(`Reset ${plan.name} to its default price and limits?`) && resetPlan.mutate(plan.tier)}>
          <RotateCcw className="h-3.5 w-3.5 mr-1" /> Defaults
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Name</Label>
          <Input value={draft.name} onChange={(e) => setField("name", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Price ($ / month)</Label>
          <Input type="number" min={0} value={draft.monthlyPrice} onChange={(e) => setField("monthlyPrice", Math.max(0, parseInt(e.target.value) || 0))} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {LIMIT_FIELDS.map(({ key, label }) => {
          const value = draft[key] as number;
          const unlimited = value === UNLIMITED;
          return (
            <div key={key} className="space-y-1">
              <div className="flex items-center justify-between">
                <Label className="text-xs">{label}</Label>
                <label className="flex items-center gap-1 text-[11px] text-muted-foreground cursor-pointer">
                  <input type="checkbox" className="accent-primary" checked={unlimited}
                    onChange={(e) => setField(key, e.target.checked ? UNLIMITED : 1)} /> Unlimited
                </label>
              </div>
              <Input type="number" min={1} disabled={unlimited} value={unlimited ? "" : value}
                placeholder={unlimited ? "Unlimited" : undefined}
                onChange={(e) => setField(key, Math.max(1, parseInt(e.target.value) || 1))} />
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {FLAG_FIELDS.map(({ key, label }) => (
          <label key={key} className="flex items-center justify-between rounded-md border px-3 py-2 text-xs cursor-pointer">
            {label}
            <Switch checked={draft[key] as boolean} onCheckedChange={(v) => setField(key, v)} />
          </label>
        ))}
      </div>

      <div className="space-y-1">
        <Label className="text-xs">Features shown to customers (one per line)</Label>
        <Textarea rows={4} value={features} onChange={(e) => setFeatures(e.target.value)} />
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" disabled={!dirty} onClick={() => { setDraft(plan); setFeatures(plan.features.join("\n")); }}>Discard</Button>
        <Button size="sm" disabled={!dirty || updatePlan.isPending} onClick={() => updatePlan.mutate(next)}>
          {updatePlan.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />} Save {draft.name || plan.name}
        </Button>
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ audit

const AuditLogTable: React.FC = () => {
  const { data = [], isLoading, isError } = useAuditLog(200);
  const [filter, setFilter] = useState("");
  const rows = data.filter((e) =>
    [e.actor, e.action, e.target, e.details].some((v) => v?.toLowerCase().includes(filter.toLowerCase())));

  return (
    <div className="bg-card rounded-lg border shadow-card">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b">
        <h3 className="section-title flex items-center gap-2"><ScrollText className="h-5 w-5" /> Audit log</h3>
        <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter…" className="max-w-xs" />
      </div>
      {isLoading ? (
        <div className="p-6"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : isError ? (
        <p className="p-6 text-sm text-muted-foreground">Audit log unavailable.</p>
      ) : rows.length === 0 ? (
        <p className="p-6 text-sm text-muted-foreground">No audited changes yet. Settings, plan, subscription and tenant-status changes are recorded here.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td className="text-xs text-muted-foreground whitespace-nowrap" title={format(new Date(e.createdAt), "PPpp")}>
                    {formatDistanceToNow(new Date(e.createdAt), { addSuffix: true })}
                  </td>
                  <td className="text-xs">{e.actor}</td>
                  <td><span className="status-badge bg-primary/10 text-primary text-xs">{e.action.replace(/_/g, " ").toLowerCase()}</span></td>
                  <td className="font-mono text-xs">{e.target}</td>
                  <td className="text-xs text-muted-foreground max-w-md">{e.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default PlatformSettingsPage;
