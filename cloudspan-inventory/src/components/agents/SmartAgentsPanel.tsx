import React, { useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Bot, Clock, Loader2, Play, Server, Zap } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  agentApiError, type SmartAgent, useAgentRuns, useRunSmartAgent, useSmartAgents, useToggleSmartAgent,
} from "@/hooks/useAgents";
import { SMART_AGENT_ICONS, STATUS_STYLES, prettyKey, timeAgo } from "./agentMeta";
import { RunList, fromAgentRun } from "./RunList";

const SmartAgentsPanel: React.FC = () => {
  const { data: agents, isLoading, isError, error } = useSmartAgents();
  const toggle = useToggleSmartAgent();
  const runNow = useRunSmartAgent();
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const detail = agents?.find((a) => a.key === detailKey) ?? null;

  const handleToggle = (agent: SmartAgent, enabled: boolean) => {
    toggle.mutate(
      { key: agent.key, enabled },
      {
        onSuccess: () => toast.success(`${agent.name} ${enabled ? "resumed" : "paused"} for your organization`),
        onError: (err) => toast.error(agentApiError(err)),
      },
    );
  };

  const handleRun = (agent: SmartAgent) => {
    runNow.mutate(agent.key, {
      onSuccess: () => toast.success(`${agent.name} started`, { description: "Results appear in its run history in a few seconds." }),
      onError: (err) => toast.error(agentApiError(err)),
    });
  };

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-56 rounded-xl" />)}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
        Could not load agents: {agentApiError(error)}
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {agents?.map((agent) => {
          const Icon = SMART_AGENT_ICONS[agent.key] ?? Bot;
          const running = runNow.isPending && runNow.variables === agent.key;
          return (
            <div
              key={agent.key}
              className={`rounded-xl border bg-card p-5 flex flex-col gap-4 transition-colors ${
                agent.available ? "hover:border-primary/30" : "opacity-70"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-foreground">{agent.name}</h3>
                      <Badge variant="secondary" className="font-normal">{agent.category}</Badge>
                      {!agent.available && <Badge variant="outline" className="font-normal">Planned</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
                      {agent.triggerType === "SCHEDULE" ? <Clock className="h-3.5 w-3.5" /> : <Zap className="h-3.5 w-3.5" />}
                      {agent.schedule}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-muted-foreground hidden sm:inline">
                    {!agent.available ? "Unavailable" : agent.enabled ? "Active" : "Paused"}
                  </span>
                  <Switch
                    checked={agent.enabled}
                    disabled={!agent.available || (toggle.isPending && toggle.variables?.key === agent.key)}
                    onCheckedChange={(checked) => handleToggle(agent, checked)}
                    aria-label={`${agent.enabled ? "Pause" : "Resume"} ${agent.name}`}
                  />
                </div>
              </div>

              <p className="text-sm text-muted-foreground leading-relaxed">{agent.description}</p>

              <div className="grid grid-cols-3 gap-2 text-center">
                <Stat label="Runs (30d)" value={agent.runs30d.toLocaleString()} />
                <Stat
                  label="Success"
                  value={agent.successRate !== null ? `${agent.successRate}%` : "—"}
                  tone={agent.successRate !== null && agent.successRate < 90 ? "text-warning" : "text-success"}
                />
                <Stat label="Last run" value={agent.lastRunAt ? timeAgo(agent.lastRunAt).replace("about ", "") : "Never"} />
              </div>

              {agent.lastStatus && (
                <div className="flex items-start gap-2 text-xs">
                  <span className={`shrink-0 rounded border px-1.5 py-0.5 font-medium ${STATUS_STYLES[agent.lastStatus]}`}>
                    {agent.lastStatus}
                  </span>
                  <span className="text-muted-foreground line-clamp-2">{agent.lastMessage}</span>
                </div>
              )}

              <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
                <span className="text-xs text-muted-foreground flex items-center gap-1.5 truncate">
                  <Server className="h-3.5 w-3.5 shrink-0" /> {agent.hostService}
                </span>
                <div className="flex gap-2 shrink-0">
                  <Button variant="ghost" size="sm" onClick={() => setDetailKey(agent.key)}>Details</Button>
                  {agent.runnable && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!agent.enabled || running}
                      onClick={() => handleRun(agent)}
                      title={agent.enabled ? "Run this agent now for your organization" : "Resume the agent to run it"}
                    >
                      {running ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Play className="h-4 w-4 mr-1.5" />}
                      Run now
                    </Button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Sheet open={detail !== null} onOpenChange={(open) => !open && setDetailKey(null)}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          {detail && <SmartAgentDetail agent={detail} />}
        </SheetContent>
      </Sheet>
    </>
  );
};

const Stat: React.FC<{ label: string; value: string; tone?: string }> = ({ label, value, tone }) => (
  <div className="rounded-lg bg-muted/50 px-2 py-2">
    <div className={`text-sm font-semibold truncate ${tone ?? "text-foreground"}`}>{value}</div>
    <div className="text-[11px] text-muted-foreground">{label}</div>
  </div>
);

const SmartAgentDetail: React.FC<{ agent: SmartAgent }> = ({ agent }) => {
  const { data: runs, isLoading } = useAgentRuns(agent.key, 25);
  const Icon = SMART_AGENT_ICONS[agent.key] ?? Bot;

  return (
    <div className="space-y-6">
      <SheetHeader className="text-left">
        <SheetTitle className="flex items-center gap-2">
          <Icon className="h-5 w-5 text-primary" /> {agent.name}
        </SheetTitle>
        <SheetDescription>{agent.description}</SheetDescription>
      </SheetHeader>

      <section className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">How it runs</h4>
        <dl className="grid grid-cols-[120px_1fr] gap-y-2 text-sm">
          <dt className="text-muted-foreground">Trigger</dt>
          <dd>{agent.schedule}</dd>
          <dt className="text-muted-foreground">Runs in</dt>
          <dd>{agent.hostService}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd>{!agent.available ? "Not implemented yet" : agent.enabled ? "Active for your organization" : "Paused for your organization"}</dd>
        </dl>
      </section>

      {(agent.listensTo.length > 0 || agent.produces.length > 0) && (
        <section className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Event flow</h4>
          <div className="space-y-1.5 text-sm">
            {agent.listensTo.map((t) => (
              <div key={t} className="flex items-center gap-2">
                <ArrowDownToLine className="h-4 w-4 text-info" /> Reads <code className="text-xs bg-muted px-1.5 py-0.5 rounded">{t}</code>
              </div>
            ))}
            {agent.produces.map((t) => (
              <div key={t} className="flex items-center gap-2">
                <ArrowUpFromLine className="h-4 w-4 text-success" /> Publishes <code className="text-xs bg-muted px-1.5 py-0.5 rounded">{t}</code>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Thresholds</h4>
        <div className="rounded-lg border divide-y text-sm">
          {Object.entries(agent.config).map(([key, value]) => (
            <div key={key} className="flex justify-between px-3 py-2">
              <span className="text-muted-foreground">{prettyKey(key)}</span>
              <span className="font-mono text-xs">{String(value)}</span>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Defaults from agent.md. They are set per service in <code>application.yml</code> under <code>agent.{agent.key}</code>.
        </p>
      </section>

      <section className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recent runs</h4>
        <RunList items={runs?.map(fromAgentRun)} loading={isLoading} emptyText={agent.available ? "No runs recorded for your organization yet." : "This agent has not been built yet."} />
      </section>
    </div>
  );
};

export default SmartAgentsPanel;
