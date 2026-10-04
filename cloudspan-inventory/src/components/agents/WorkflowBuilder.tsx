import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, FlaskConical, Loader2, Plus, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import apiClient from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useWarehouses } from "@/hooks/useWarehouses";
import {
  agentApiError, type ConditionOperator, type WorkflowAction, type WorkflowActionType, type WorkflowInput,
  type WorkflowTestResult, type WorkflowTrigger, useSaveWorkflow, useTestWorkflow,
} from "@/hooks/useAgents";
import {
  ACTIONS, OPERATORS, SAMPLE_PAYLOADS, TRIGGERS, TRIGGER_FIELDS, TRIGGER_SCOPES, fieldLabel, operatorsFor,
} from "./agentMeta";

interface FormCondition {
  field: string;
  operator: ConditionOperator;
  value: string;
}

interface FormState {
  name: string;
  description: string;
  trigger: WorkflowTrigger;
  tenantId: string;
  scope: { warehouseId: string; category: string; sku: string };
  conditions: FormCondition[];
  actions: WorkflowAction[];
  priority: number;
  enabled: boolean;
}

const ALL_TENANTS = "__all__";

const toForm = (input?: Partial<WorkflowInput>): FormState => ({
  name: input?.name ?? "",
  description: input?.description ?? "",
  trigger: input?.trigger ?? "inventory-updated",
  tenantId: input?.tenantId ?? "",
  scope: {
    warehouseId: input?.scope?.warehouseId ?? "",
    category: input?.scope?.category ?? "",
    sku: input?.scope?.sku ?? "",
  },
  conditions: (input?.conditions ?? [{ field: "quantity", operator: "LESS_THAN", value: 10 }]).map((c) => ({
    field: c.field,
    operator: c.operator,
    value: String(c.value),
  })),
  actions: (input?.actions ?? [{ type: "CREATE_ALERT", parameters: { ...ACTIONS.CREATE_ALERT.defaults } }]).map((a) => ({
    type: a.type,
    parameters: { ...a.parameters },
  })),
  priority: input?.priority ?? 5,
  enabled: input?.enabled ?? true,
});

const toInput = (form: FormState): WorkflowInput => {
  const fields = TRIGGER_FIELDS[form.trigger];
  const scope: Record<string, string> = {};
  TRIGGER_SCOPES[form.trigger].forEach((key) => {
    if (form.scope[key].trim()) scope[key] = form.scope[key].trim();
  });
  return {
    name: form.name.trim(),
    description: form.description.trim() || undefined,
    trigger: form.trigger,
    tenantId: form.tenantId || null,
    scope,
    conditions: form.conditions.map((c) => {
      const isNumber = fields.find((f) => f.key === c.field)?.type === "number";
      const num = Number(c.value);
      return { field: c.field, operator: c.operator, value: isNumber && c.value.trim() !== "" && !isNaN(num) ? num : c.value.trim() };
    }),
    actions: form.actions,
    priority: form.priority,
    enabled: form.enabled,
  };
};

interface TenantOption {
  tenantCode: string;
  tenantName: string;
}

const WorkflowBuilder: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: Partial<WorkflowInput>;
  editingId?: number;
}> = ({ open, onOpenChange, initial, editingId }) => {
  const [form, setForm] = useState<FormState>(() => toForm(initial));
  const [samplePayload, setSamplePayload] = useState("");
  const [testResult, setTestResult] = useState<WorkflowTestResult | null>(null);
  const [testOpen, setTestOpen] = useState(false);
  const save = useSaveWorkflow();
  const test = useTestWorkflow();
  const { data: warehouses = [] } = useWarehouses();
  const { data: tenants = [] } = useQuery<TenantOption[]>({
    queryKey: ["tenants", "options"],
    queryFn: async () => (await apiClient.get("/api/v1/tenants")).data ?? [],
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      const next = toForm(initial);
      setForm(next);
      setSamplePayload(JSON.stringify(SAMPLE_PAYLOADS[next.trigger], null, 2));
      setTestResult(null);
      setTestOpen(false);
    }
  }, [open, initial]);

  const fields = TRIGGER_FIELDS[form.trigger];
  const update = (patch: Partial<FormState>) => {
    setForm((f) => ({ ...f, ...patch }));
    setTestResult(null);
  };

  const changeTrigger = (trigger: WorkflowTrigger) => {
    const valid = new Set(TRIGGER_FIELDS[trigger].map((f) => f.key));
    update({ trigger, conditions: form.conditions.filter((c) => valid.has(c.field)) });
    setSamplePayload(JSON.stringify(SAMPLE_PAYLOADS[trigger], null, 2));
  };

  const setCondition = (index: number, patch: Partial<FormCondition>) => {
    update({
      conditions: form.conditions.map((c, i) => {
        if (i !== index) return c;
        const next = { ...c, ...patch };
        // Keep the operator valid when switching between number and text fields
        const type = fields.find((f) => f.key === next.field)?.type ?? "text";
        if (!operatorsFor(type).includes(next.operator)) next.operator = operatorsFor(type)[0];
        return next;
      }),
    });
  };

  const setAction = (index: number, action: WorkflowAction) =>
    update({ actions: form.actions.map((a, i) => (i === index ? action : a)) });

  const validationError = useMemo(() => {
    if (!form.name.trim()) return "Give the workflow a name";
    if (form.actions.length === 0) return "Add at least one action";
    if (form.conditions.some((c) => c.value.trim() === "")) return "Fill in every condition value";
    const email = form.actions.find((a) => a.type === "SEND_EMAIL" && !String(a.parameters.recipient ?? "").includes("@"));
    if (email) return "Enter a valid email recipient";
    return null;
  }, [form]);

  const handleSave = () => {
    if (validationError) {
      toast.error(validationError);
      return;
    }
    save.mutate(
      { id: editingId, input: toInput(form) },
      {
        onSuccess: (wf) => {
          toast.success(editingId ? `Saved "${wf.name}"` : `"${wf.name}" is live`, {
            description: editingId ? undefined : `Listening for ${TRIGGERS[wf.trigger].label.toLowerCase()} events.`,
          });
          onOpenChange(false);
        },
        onError: (err) => toast.error(agentApiError(err)),
      },
    );
  };

  const handleTest = () => {
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(samplePayload);
    } catch {
      toast.error("Sample event is not valid JSON");
      return;
    }
    const input = toInput(form);
    test.mutate(
      { workflow: { ...input, name: input.name || "Untitled workflow" }, payload },
      { onSuccess: setTestResult, onError: (err) => toast.error(agentApiError(err)) },
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-2xl p-0 flex flex-col">
        <SheetHeader className="px-6 pt-6 pb-4 border-b text-left">
          <SheetTitle>{editingId ? "Edit workflow" : "New workflow"}</SheetTitle>
          <SheetDescription>
            When an event happens and every condition matches, the actions run automatically for that tenant.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-7">
          {/* Name */}
          <Section step={1} title="Name">
            <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
              <Input placeholder="e.g. High-value shrinkage watcher" value={form.name} maxLength={100}
                onChange={(e) => update({ name: e.target.value })} />
              <Select value={String(form.priority)} onValueChange={(v) => update({ priority: Number(v) })}>
                <SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[9, 7, 5, 3, 1].map((p) => (
                    <SelectItem key={p} value={String(p)}>
                      {p >= 9 ? "Critical" : p >= 7 ? "High" : p >= 5 ? "Normal" : p >= 3 ? "Low" : "Lowest"} priority
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Input placeholder="What is this workflow for? (optional)" value={form.description} maxLength={255}
              onChange={(e) => update({ description: e.target.value })} />
          </Section>

          {/* Trigger */}
          <Section step={2} title="When this happens">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(Object.keys(TRIGGERS) as WorkflowTrigger[]).map((key) => {
                const t = TRIGGERS[key];
                const selected = form.trigger === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => changeTrigger(key)}
                    className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                      selected ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted/50"
                    }`}
                    aria-pressed={selected}
                  >
                    <t.icon className={`h-5 w-5 mt-0.5 ${selected ? "text-primary" : "text-muted-foreground"}`} />
                    <span>
                      <span className="block text-sm font-medium">{t.label}</span>
                      <span className="block text-xs text-muted-foreground">{t.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </Section>

          {/* Scope */}
          <Section step={3} title="Only for" hint="Leave blank to cover everything in your organization.">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Tenant</Label>
                <Select value={form.tenantId || ALL_TENANTS} onValueChange={(v) => update({ tenantId: v === ALL_TENANTS ? "" : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_TENANTS}>All tenants</SelectItem>
                    {tenants.map((t) => (
                      <SelectItem key={t.tenantCode} value={t.tenantCode}>{t.tenantName} ({t.tenantCode})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {TRIGGER_SCOPES[form.trigger].includes("warehouseId") && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Warehouse</Label>
                  <Input list="workflow-warehouses" placeholder="Any warehouse" value={form.scope.warehouseId}
                    onChange={(e) => update({ scope: { ...form.scope, warehouseId: e.target.value } })} />
                </div>
              )}
              {TRIGGER_SCOPES[form.trigger].includes("category") && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Category</Label>
                  <Input placeholder="Any category, e.g. ELECTRONICS" value={form.scope.category}
                    onChange={(e) => update({ scope: { ...form.scope, category: e.target.value } })} />
                </div>
              )}
              {TRIGGER_SCOPES[form.trigger].includes("sku") && (
                <div className="space-y-1.5">
                  <Label className="text-xs">SKU</Label>
                  <Input placeholder="Any SKU" value={form.scope.sku}
                    onChange={(e) => update({ scope: { ...form.scope, sku: e.target.value } })} />
                </div>
              )}
            </div>
            <datalist id="workflow-warehouses">
              {warehouses.map((w) => <option key={w.id} value={String(w.id)}>{w.name} ({w.warehouseCode})</option>)}
            </datalist>
          </Section>

          {/* Conditions */}
          <Section step={4} title="If all of these are true">
            {form.conditions.length === 0 && (
              <p className="text-sm text-muted-foreground">No conditions — the actions run on every matching event.</p>
            )}
            <div className="space-y-2">
              {form.conditions.map((c, index) => {
                const type = fields.find((f) => f.key === c.field)?.type ?? "text";
                return (
                  <div key={index} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <Select value={c.field} onValueChange={(v) => setCondition(index, { field: v })}>
                      <SelectTrigger className="sm:w-48"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {fields.map((f) => <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Select value={c.operator} onValueChange={(v) => setCondition(index, { operator: v as ConditionOperator })}>
                      <SelectTrigger className="sm:w-40"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {operatorsFor(type).map((op) => <SelectItem key={op} value={op}>{OPERATORS[op]}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Input className="flex-1 min-w-[100px]" type={type === "number" ? "number" : "text"} value={c.value}
                      placeholder={type === "number" ? "0" : "value"} onChange={(e) => setCondition(index, { value: e.target.value })} />
                    <Button type="button" variant="ghost" size="icon" aria-label="Remove condition"
                      onClick={() => update({ conditions: form.conditions.filter((_, i) => i !== index) })}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
            <Button type="button" variant="outline" size="sm"
              onClick={() => update({ conditions: [...form.conditions, { field: fields[0].key, operator: operatorsFor(fields[0].type)[0], value: "" }] })}>
              <Plus className="h-4 w-4 mr-1.5" /> Add condition
            </Button>
            {form.trigger === "inventory-updated" && (
              <p className="text-xs text-muted-foreground">
                "Change in quantity" compares with the previous update of the same SKU, e.g. less than -5 means a drop of more than 5 units.
              </p>
            )}
          </Section>

          {/* Actions */}
          <Section step={5} title="Then do this" hint="Use {field} in text, e.g. {sku} or {quantity}, to insert values from the event.">
            <div className="space-y-3">
              {form.actions.map((action, index) => (
                <ActionEditor key={index} action={action}
                  onChange={(a) => setAction(index, a)}
                  onRemove={form.actions.length > 1 ? () => update({ actions: form.actions.filter((_, i) => i !== index) }) : undefined} />
              ))}
            </div>
            <Button type="button" variant="outline" size="sm"
              onClick={() => update({ actions: [...form.actions, { type: "CREATE_ALERT", parameters: { ...ACTIONS.CREATE_ALERT.defaults } }] })}>
              <Plus className="h-4 w-4 mr-1.5" /> Add action
            </Button>
          </Section>

          {/* Dry run */}
          <Collapsible open={testOpen} onOpenChange={setTestOpen} className="rounded-lg border">
            <CollapsibleTrigger className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium">
              <span className="flex items-center gap-2"><FlaskConical className="h-4 w-4 text-info" /> Test with a sample event</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${testOpen ? "rotate-180" : ""}`} />
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 border-t px-4 py-3">
              <p className="text-xs text-muted-foreground">
                Edit the {TRIGGERS[form.trigger].label.toLowerCase()} event below and check whether this workflow would match. Nothing is executed.
              </p>
              <Textarea rows={8} className="font-mono text-xs" value={samplePayload}
                onChange={(e) => { setSamplePayload(e.target.value); setTestResult(null); }} />
              <Button type="button" variant="secondary" size="sm" onClick={handleTest} disabled={test.isPending}>
                {test.isPending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />} Run test
              </Button>
              {testResult && <TestResultView result={testResult} trigger={form.trigger} />}
            </CollapsibleContent>
          </Collapsible>
        </div>

        <SheetFooter className="border-t px-6 py-4 gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={save.isPending}>
            {save.isPending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
            {editingId ? "Save changes" : "Create workflow"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};

const Section: React.FC<{ step: number; title: string; hint?: string; children: React.ReactNode }> = ({ step, title, hint, children }) => (
  <section className="space-y-3">
    <div>
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] text-primary">{step}</span>
        {title}
      </h3>
      {hint && <p className="text-xs text-muted-foreground mt-1 ml-7">{hint}</p>}
    </div>
    <div className="space-y-3">{children}</div>
  </section>
);

const ActionEditor: React.FC<{
  action: WorkflowAction;
  onChange: (action: WorkflowAction) => void;
  onRemove?: () => void;
}> = ({ action, onChange, onRemove }) => {
  const meta = ACTIONS[action.type];
  const param = (key: string) => String(action.parameters[key] ?? "");
  const setParam = (key: string, value: string | number) =>
    onChange({ ...action, parameters: { ...action.parameters, [key]: value } });

  return (
    <div className="rounded-lg border bg-muted/30 p-3 space-y-3">
      <div className="flex items-center gap-2">
        <meta.icon className="h-4 w-4 text-primary shrink-0" />
        <Select value={action.type}
          onValueChange={(v) => onChange({ type: v as WorkflowActionType, parameters: { ...ACTIONS[v as WorkflowActionType].defaults } })}>
          <SelectTrigger className="h-8 w-56 bg-background"><SelectValue /></SelectTrigger>
          <SelectContent>
            {(Object.keys(ACTIONS) as WorkflowActionType[]).map((t) => <SelectItem key={t} value={t}>{ACTIONS[t].label}</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground hidden md:inline truncate">{meta.description}</span>
        {onRemove && (
          <Button type="button" variant="ghost" size="icon" className="ml-auto h-8 w-8" aria-label="Remove action" onClick={onRemove}>
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {action.type === "CREATE_ALERT" && (
        <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
          <Select value={param("severity") || "WARNING"} onValueChange={(v) => setParam("severity", v)}>
            <SelectTrigger className="h-9 bg-background"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="CRITICAL">Critical</SelectItem>
              <SelectItem value="HIGH">High</SelectItem>
              <SelectItem value="WARNING">Warning</SelectItem>
              <SelectItem value="INFO">Info</SelectItem>
            </SelectContent>
          </Select>
          <Input className="h-9 bg-background" placeholder="Alert title" value={param("title")} onChange={(e) => setParam("title", e.target.value)} />
          <Input className="h-9 bg-background sm:col-span-2" placeholder="Message (optional)" value={param("message")}
            onChange={(e) => setParam("message", e.target.value)} />
        </div>
      )}
      {action.type === "SEND_EMAIL" && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Input className="h-9 bg-background" type="email" placeholder="ops@company.com" value={param("recipient")}
            onChange={(e) => setParam("recipient", e.target.value)} />
          <Input className="h-9 bg-background" placeholder="Subject" value={param("subject")} onChange={(e) => setParam("subject", e.target.value)} />
        </div>
      )}
      {action.type === "CREATE_REORDER_SUGGESTION" && (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Boost suggested quantity by</span>
          <Input className="h-9 w-24 bg-background" type="number" min={0} value={param("increasePercentage")}
            onChange={(e) => setParam("increasePercentage", Number(e.target.value))} />
          <span className="text-muted-foreground">%</span>
        </div>
      )}
      {action.type === "CREATE_TRANSFER_SUGGESTION" && (
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground shrink-0">Move</span>
            <Input className="h-9 bg-background" type="number" min={1} value={param("quantity")}
              onChange={(e) => setParam("quantity", Number(e.target.value))} />
            <span className="text-muted-foreground shrink-0">units</span>
          </div>
          <Input className="h-9 bg-background" list="workflow-warehouses" placeholder="To warehouse (optional)" value={param("toWarehouseId")}
            onChange={(e) => setParam("toWarehouseId", e.target.value)} />
        </div>
      )}
    </div>
  );
};

const TestResultView: React.FC<{ result: WorkflowTestResult; trigger: WorkflowTrigger }> = ({ result, trigger }) => (
  <div className={`rounded-lg border p-3 space-y-2 ${result.matched ? "border-success/30 bg-success/5" : "border-warning/30 bg-warning/5"}`}>
    <p className="text-sm font-medium">
      {result.matched
        ? `Would match — runs: ${result.actionsToRun.map((a) => ACTIONS[a].label).join(", ")}`
        : "Would not match this event"}
    </p>
    {result.checks.length === 0 && <p className="text-xs text-muted-foreground">No scope or conditions, so every event matches.</p>}
    <ul className="space-y-1">
      {result.checks.map((check, i) => (
        <li key={i} className="flex items-center gap-2 text-xs">
          {check.passed ? <CheckCircle2 className="h-3.5 w-3.5 text-success" /> : <XCircle className="h-3.5 w-3.5 text-destructive" />}
          <span>
            {check.kind === "SCOPE" ? "Only for " : ""}
            <span className="font-medium">{fieldLabel(trigger, check.field)}</span> {OPERATORS[check.operator as ConditionOperator] ?? check.operator}{" "}
            <span className="font-mono">{check.expected}</span>
          </span>
          <span className="text-muted-foreground">— event has {check.actual === null ? "no value" : <span className="font-mono">{check.actual}</span>}</span>
        </li>
      ))}
    </ul>
  </div>
);

export default WorkflowBuilder;
