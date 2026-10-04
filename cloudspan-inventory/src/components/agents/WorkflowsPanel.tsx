import React, { useState } from "react";
import { Copy, History, MoreHorizontal, Pencil, Plus, Trash2, Workflow as WorkflowIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  agentApiError, type Workflow, type WorkflowInput, useDeleteWorkflow, useToggleWorkflow, useWorkflowRuns, useWorkflows,
} from "@/hooks/useAgents";
import { ACTIONS, OPERATORS, TRIGGERS, WORKFLOW_TEMPLATES, fieldLabel, prettyKey, timeAgo } from "./agentMeta";
import { RunList, fromWorkflowRun } from "./RunList";

const toInput = (wf: Workflow): WorkflowInput => ({
  name: wf.name,
  description: wf.description,
  trigger: wf.trigger,
  tenantId: wf.tenantId,
  scope: wf.scope,
  conditions: wf.conditions,
  actions: wf.actions,
  priority: wf.priority,
  enabled: wf.enabled,
});

const WorkflowsPanel: React.FC<{
  onCreate: (initial?: WorkflowInput) => void;
  onEdit: (id: number, initial: WorkflowInput) => void;
}> = ({ onCreate, onEdit }) => {
  const { data: workflows, isLoading, isError, error } = useWorkflows();
  const toggle = useToggleWorkflow();
  const remove = useDeleteWorkflow();
  const [deleting, setDeleting] = useState<Workflow | null>(null);
  const [historyFor, setHistoryFor] = useState<Workflow | null>(null);

  const handleToggle = (wf: Workflow, enabled: boolean) =>
    toggle.mutate(
      { id: wf.id, enabled },
      {
        onSuccess: () => toast.success(`"${wf.name}" ${enabled ? "turned on" : "turned off"}`),
        onError: (err) => toast.error(agentApiError(err)),
      },
    );

  const confirmDelete = () => {
    if (!deleting) return;
    const name = deleting.name;
    remove.mutate(deleting.id, {
      onSuccess: () => toast.success(`Deleted "${name}"`),
      onError: (err) => toast.error(agentApiError(err)),
      onSettled: () => setDeleting(null),
    });
  };

  if (isLoading) {
    return <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-xl" />)}</div>;
  }
  if (isError) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
        Could not load workflows: {agentApiError(error)}
      </div>
    );
  }

  if (!workflows || workflows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-8">
        <div className="text-center max-w-lg mx-auto">
          <WorkflowIcon className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <h3 className="font-semibold text-lg">No workflows yet</h3>
          <p className="text-sm text-muted-foreground mt-1">
            Workflows react to inventory, order and stock events across your tenants. Start from a template or build your own.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-3 mt-6">
          {WORKFLOW_TEMPLATES.map((t) => {
            const Trigger = TRIGGERS[t.input.trigger];
            return (
              <button key={t.title} type="button" onClick={() => onCreate(t.input)}
                className="rounded-lg border bg-card p-4 text-left hover:border-primary/40 transition-colors">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Trigger.icon className="h-3.5 w-3.5" /> {Trigger.label}</span>
                <span className="block font-medium mt-2">{t.title}</span>
                <span className="block text-xs text-muted-foreground mt-1">{t.summary}</span>
              </button>
            );
          })}
        </div>
        <div className="text-center mt-6">
          <Button onClick={() => onCreate()}><Plus className="h-4 w-4 mr-1.5" /> Start from scratch</Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {workflows.map((wf) => {
          const trigger = TRIGGERS[wf.trigger];
          const scopeEntries = Object.entries(wf.scope ?? {}).filter(([, v]) => v);
          return (
            <div key={wf.id} className={`rounded-xl border bg-card p-5 transition-colors hover:border-primary/30 ${wf.enabled ? "" : "opacity-75"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-foreground">{wf.name}</h3>
                    {wf.priority >= 7 && <Badge variant="outline" className="font-normal border-warning/40 text-warning">High priority</Badge>}
                    {wf.failures30d > 0 && <Badge variant="outline" className="font-normal border-destructive/40 text-destructive">{wf.failures30d} failed</Badge>}
                  </div>
                  {wf.description && <p className="text-sm text-muted-foreground mt-0.5">{wf.description}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Switch checked={wf.enabled} aria-label={wf.enabled ? "Turn off workflow" : "Turn on workflow"}
                    disabled={toggle.isPending && toggle.variables?.id === wf.id}
                    onCheckedChange={(checked) => handleToggle(wf, checked)} />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Workflow actions"><MoreHorizontal className="h-4 w-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => onEdit(wf.id, toInput(wf))}><Pencil className="h-4 w-4 mr-2" /> Edit</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onCreate({ ...toInput(wf), name: `${wf.name} (copy)` })}><Copy className="h-4 w-4 mr-2" /> Duplicate</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setHistoryFor(wf)}><History className="h-4 w-4 mr-2" /> Run history</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setDeleting(wf)}>
                        <Trash2 className="h-4 w-4 mr-2" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              {/* When / If / Then summary */}
              <div className="mt-4 grid gap-2 text-sm md:grid-cols-[auto_1fr]">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground md:pt-1">When</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1"><trigger.icon className="h-3.5 w-3.5" /> {trigger.label}</span>
                  <span className="text-xs text-muted-foreground">{wf.tenantId ? `in ${wf.tenantId}` : "in all tenants"}</span>
                  {scopeEntries.map(([k, v]) => (
                    <span key={k} className="rounded-md border px-2 py-0.5 text-xs">{prettyKey(k)}: {v}</span>
                  ))}
                </div>

                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground md:pt-1">If</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {wf.conditions.length === 0 && <span className="text-muted-foreground text-xs md:pt-1">Every event</span>}
                  {wf.conditions.map((c, i) => (
                    <React.Fragment key={i}>
                      {i > 0 && <span className="text-xs text-muted-foreground">and</span>}
                      <span className="rounded-md border px-2 py-0.5 text-xs">
                        {fieldLabel(wf.trigger, c.field)} <span className="text-muted-foreground">{OPERATORS[c.operator] ?? c.operator}</span> <span className="font-mono">{String(c.value)}</span>
                      </span>
                    </React.Fragment>
                  ))}
                </div>

                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground md:pt-1">Then</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {wf.actions.map((a, i) => {
                    const meta = ACTIONS[a.type];
                    return (
                      <span key={i} className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2 py-1 text-xs text-primary">
                        <meta.icon className="h-3.5 w-3.5" /> {meta.label}
                        {a.type === "SEND_EMAIL" && a.parameters.recipient ? ` to ${a.parameters.recipient}` : ""}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                <span><span className="font-medium text-foreground">{wf.matches30d}</span> matched (30d)</span>
                <span><span className="font-medium text-foreground">{wf.evaluations30d}</span> events checked</span>
                <span>Last matched {timeAgo(wf.lastMatchedAt).toLowerCase()}</span>
              </div>
            </div>
          );
        })}
      </div>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              The workflow stops immediately and its run history is removed. Alerts it already created stay on the Alerts page.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={confirmDelete}>
              Delete workflow
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet open={historyFor !== null} onOpenChange={(open) => !open && setHistoryFor(null)}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          {historyFor && <WorkflowHistory workflow={historyFor} />}
        </SheetContent>
      </Sheet>
    </>
  );
};

const WorkflowHistory: React.FC<{ workflow: Workflow }> = ({ workflow }) => {
  const { data: runs, isLoading } = useWorkflowRuns(workflow.id, 100);
  return (
    <div className="space-y-4">
      <SheetHeader className="text-left">
        <SheetTitle>{workflow.name}</SheetTitle>
        <SheetDescription>Every {TRIGGERS[workflow.trigger].label.toLowerCase()} event this workflow checked, newest first.</SheetDescription>
      </SheetHeader>
      <RunList items={runs?.map(fromWorkflowRun)} loading={isLoading} emptyText="No events have reached this workflow yet." />
    </div>
  );
};

export default WorkflowsPanel;
