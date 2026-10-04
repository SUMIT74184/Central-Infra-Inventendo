import React from "react";
import { Bot, CheckCircle2, CircleSlash, Workflow as WorkflowIcon, XCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import type { AgentRun, RunStatus, WorkflowRun } from "@/hooks/useAgents";
import { parseServerDate, timeAgo } from "./agentMeta";

export interface RunItem {
  id: string;
  kind: "smart" | "workflow";
  title: string;
  status: RunStatus;
  at: string;
  detail: string | null;
  tenantId: string | null;
  meta: string | null;
}

const TRIGGER_LABEL: Record<AgentRun["triggerType"], string> = {
  SCHEDULE: "Scheduled",
  MANUAL: "Run now",
  EVENT: "Event",
};

export const fromAgentRun = (run: AgentRun): RunItem => ({
  id: `smart-${run.id}`,
  kind: "smart",
  title: run.agentName,
  status: run.status,
  at: run.startedAt,
  detail: run.message,
  tenantId: run.tenantId,
  meta: [TRIGGER_LABEL[run.triggerType], run.durationMs !== null ? `${run.durationMs} ms` : null].filter(Boolean).join(" · "),
});

export const fromWorkflowRun = (run: WorkflowRun): RunItem => ({
  id: `workflow-${run.id}`,
  kind: "workflow",
  title: run.workflowName,
  status: run.status,
  at: run.executedAt,
  detail: run.status === "FAILED"
    ? run.errorMessage
    : run.matched
      ? `Matched event ${run.eventId ?? ""} · ${run.actionsExecuted ?? 0} action(s) executed`
      : `Conditions not met for event ${run.eventId ?? ""}`,
  tenantId: run.tenantId,
  meta: run.executionDurationMs !== null ? `${run.executionDurationMs} ms` : null,
});

const STATUS_ICON: Record<RunStatus, React.ReactNode> = {
  SUCCESS: <CheckCircle2 className="h-4 w-4 text-success" />,
  FAILED: <XCircle className="h-4 w-4 text-destructive" />,
  SKIPPED: <CircleSlash className="h-4 w-4 text-muted-foreground" />,
};

export const RunList: React.FC<{
  items: RunItem[] | undefined;
  loading?: boolean;
  emptyText: string;
  showKind?: boolean;
}> = ({ items, loading, emptyText, showKind }) => {
  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
      </div>
    );
  }
  if (!items || items.length === 0) {
    return <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{emptyText}</p>;
  }
  return (
    <ul className="divide-y rounded-lg border">
      {items.map((item) => (
        <li key={item.id} className="flex gap-3 px-3 py-2.5">
          <div className="pt-0.5">{STATUS_ICON[item.status]}</div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
              {showKind && (item.kind === "smart"
                ? <Bot className="h-3.5 w-3.5 text-primary" aria-label="Smart automation" />
                : <WorkflowIcon className="h-3.5 w-3.5 text-warning" aria-label="Workflow" />)}
              <span className="font-medium text-foreground">{item.title}</span>
              {item.tenantId && <span className="text-xs text-muted-foreground font-mono">{item.tenantId}</span>}
            </div>
            {item.detail && <p className="text-xs text-muted-foreground mt-0.5 break-words">{item.detail}</p>}
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs text-foreground" title={parseServerDate(item.at).toLocaleString()}>{timeAgo(item.at)}</div>
            {item.meta && <div className="text-[11px] text-muted-foreground">{item.meta}</div>}
          </div>
        </li>
      ))}
    </ul>
  );
};
