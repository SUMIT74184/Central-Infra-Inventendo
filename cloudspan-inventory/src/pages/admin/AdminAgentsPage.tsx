import React, { useMemo, useState } from "react";
import { Activity, Bot, CheckCircle2, Plus, Workflow as WorkflowIcon, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  type WorkflowInput, useAgentRuns, useSmartAgents, useWorkflowMatches, useWorkflows,
} from "@/hooks/useAgents";
import SmartAgentsPanel from "@/components/agents/SmartAgentsPanel";
import WorkflowsPanel from "@/components/agents/WorkflowsPanel";
import WorkflowBuilder from "@/components/agents/WorkflowBuilder";
import { RunList, fromAgentRun, fromWorkflowRun } from "@/components/agents/RunList";
import { parseServerDate } from "@/components/agents/agentMeta";

type ActivityFilter = "all" | "smart" | "workflow";

const AdminAgentsPage: React.FC = () => {
  const [tab, setTab] = useState("smart");
  const [builder, setBuilder] = useState<{ open: boolean; initial?: WorkflowInput; editingId?: number }>({ open: false });
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all");

  const { data: smartAgents } = useSmartAgents();
  const { data: workflows } = useWorkflows();
  const { data: smartRuns, isLoading: smartRunsLoading } = useAgentRuns(undefined, 50);
  const { data: workflowMatches, isLoading: matchesLoading } = useWorkflowMatches(50);

  const stats = useMemo(() => {
    const available = smartAgents?.filter((a) => a.available) ?? [];
    const smartRuns30d = available.reduce((sum, a) => sum + a.runs30d, 0);
    const smartSuccess = available.reduce((sum, a) => sum + (a.successRate !== null ? (a.successRate / 100) * a.runs30d : 0), 0);
    return {
      activeSmart: available.filter((a) => a.enabled).length,
      totalSmart: available.length,
      activeWorkflows: workflows?.filter((w) => w.enabled).length ?? 0,
      totalWorkflows: workflows?.length ?? 0,
      runs30d: smartRuns30d,
      matches30d: workflows?.reduce((sum, w) => sum + w.matches30d, 0) ?? 0,
      successRate: smartRuns30d > 0 ? Math.round((smartSuccess / smartRuns30d) * 1000) / 10 : null,
    };
  }, [smartAgents, workflows]);

  const activity = useMemo(() => {
    const items = [
      ...(activityFilter !== "workflow" ? (smartRuns ?? []).map(fromAgentRun) : []),
      ...(activityFilter !== "smart" ? (workflowMatches ?? []).map(fromWorkflowRun) : []),
    ];
    return items.sort((a, b) => parseServerDate(b.at).getTime() - parseServerDate(a.at).getTime()).slice(0, 60);
  }, [smartRuns, workflowMatches, activityFilter]);

  const openCreate = (initial?: WorkflowInput) => {
    setTab("workflows");
    setBuilder({ open: true, initial });
  };

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Bot className="h-6 w-6" /> Agents
          </h1>
          <p className="text-sm text-muted-foreground">
            Built-in automations and custom workflow rules running across your organization's tenants.
          </p>
        </div>
        <Button onClick={() => openCreate()} className="flex items-center gap-1.5 self-start sm:self-auto">
          <Plus className="h-4 w-4" /> New workflow
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Smart automations" icon={<Bot className="h-4 w-4 text-primary" />}
          value={`${stats.activeSmart} / ${stats.totalSmart}`} note="active for your organization" />
        <KpiCard title="Workflows" icon={<WorkflowIcon className="h-4 w-4 text-warning" />}
          value={`${stats.activeWorkflows} / ${stats.totalWorkflows}`} note="turned on" />
        <KpiCard title="Agent runs (30 days)" icon={<Activity className="h-4 w-4 text-info" />}
          value={stats.runs30d.toLocaleString()} note={`${stats.matches30d.toLocaleString()} workflow matches`} />
        <KpiCard title="Run success rate" icon={<CheckCircle2 className="h-4 w-4 text-success" />}
          value={stats.successRate !== null ? `${stats.successRate}%` : "—"} note={stats.successRate !== null ? "last 30 days" : "no runs yet"} />
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="smart" className="gap-1.5"><Bot className="h-4 w-4" /> Smart automations</TabsTrigger>
          <TabsTrigger value="workflows" className="gap-1.5">
            <Zap className="h-4 w-4" /> Workflows
            {stats.totalWorkflows > 0 && <span className="ml-1 rounded-full bg-muted px-1.5 text-[11px]">{stats.totalWorkflows}</span>}
          </TabsTrigger>
          <TabsTrigger value="activity" className="gap-1.5"><Activity className="h-4 w-4" /> Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="smart" className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Rule-based agents built into the platform services. Pausing an agent only affects your organization's tenants.
          </p>
          <SmartAgentsPanel />
        </TabsContent>

        <TabsContent value="workflows">
          <WorkflowsPanel
            onCreate={openCreate}
            onEdit={(id, initial) => setBuilder({ open: true, initial, editingId: id })}
          />
        </TabsContent>

        <TabsContent value="activity" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <p className="text-sm text-muted-foreground">Latest agent runs and workflow matches. Refreshes automatically.</p>
            <ToggleGroup type="single" size="sm" variant="outline" value={activityFilter}
              onValueChange={(v) => v && setActivityFilter(v as ActivityFilter)}>
              <ToggleGroupItem value="all">All</ToggleGroupItem>
              <ToggleGroupItem value="smart">Smart automations</ToggleGroupItem>
              <ToggleGroupItem value="workflow">Workflows</ToggleGroupItem>
            </ToggleGroup>
          </div>
          <RunList items={activity} loading={smartRunsLoading || matchesLoading} showKind
            emptyText="Nothing has run yet. Agents report here as soon as they process data for your tenants." />
        </TabsContent>
      </Tabs>

      <WorkflowBuilder
        open={builder.open}
        initial={builder.initial}
        editingId={builder.editingId}
        onOpenChange={(open) => setBuilder((b) => ({ ...b, open }))}
      />
    </div>
  );
};

const KpiCard: React.FC<{ title: string; icon: React.ReactNode; value: string; note: string }> = ({ title, icon, value, note }) => (
  <Card className="bg-card/50">
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
      <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      {icon}
    </CardHeader>
    <CardContent>
      <div className="text-2xl font-bold">{value}</div>
      <p className="text-xs text-muted-foreground">{note}</p>
    </CardContent>
  </Card>
);

export default AdminAgentsPage;
