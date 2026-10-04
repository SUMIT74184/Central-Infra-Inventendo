import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '../api/client';

// ---- Smart Automations (built-in agents from agent.md) ----

export interface SmartAgent {
  key: string;
  name: string;
  category: string;
  description: string;
  hostService: string;
  triggerType: 'SCHEDULE' | 'EVENT';
  schedule: string;
  listensTo: string[];
  produces: string[];
  config: Record<string, string | number>;
  permissions: string[];
  available: boolean;
  runnable: boolean;
  enabled: boolean;
  runs30d: number;
  successRate: number | null;
  lastRunAt: string | null;
  lastStatus: RunStatus | null;
  lastMessage: string | null;
}

export type RunStatus = 'SUCCESS' | 'FAILED' | 'SKIPPED';

export interface AgentRun {
  id: number;
  agentKey: string;
  agentName: string;
  tenantId: string | null;
  triggerType: 'SCHEDULE' | 'MANUAL' | 'EVENT';
  status: RunStatus;
  itemsProcessed: number | null;
  actionsTaken: number | null;
  message: string | null;
  durationMs: number | null;
  startedAt: string;
}

// ---- Workflow Automations (custom rules, agent.md Part II) ----

export type WorkflowTrigger = 'inventory-updated' | 'order-created' | 'low-stock-alert' | 'stock-moved';
export type ConditionOperator = 'EQUALS' | 'NOT_EQUALS' | 'GREATER_THAN' | 'LESS_THAN' | 'CONTAINS';
export type WorkflowActionType =
  | 'CREATE_ALERT'
  | 'SEND_EMAIL'
  | 'CREATE_TRANSFER_SUGGESTION'
  | 'CREATE_REORDER_SUGGESTION';

export interface WorkflowCondition {
  field: string;
  operator: ConditionOperator;
  value: string | number;
}

export interface WorkflowAction {
  type: WorkflowActionType;
  parameters: Record<string, string | number>;
}

export interface WorkflowScope {
  warehouseId?: string;
  category?: string;
  sku?: string;
}

export interface WorkflowInput {
  name: string;
  description?: string;
  trigger: WorkflowTrigger;
  tenantId?: string | null;
  scope?: WorkflowScope;
  conditions: WorkflowCondition[];
  actions: WorkflowAction[];
  priority?: number;
  enabled?: boolean;
}

export interface Workflow extends WorkflowInput {
  id: number;
  enabled: boolean;
  priority: number;
  createdAt: string;
  updatedAt: string;
  evaluations30d: number;
  matches30d: number;
  failures30d: number;
  lastMatchedAt: string | null;
}

export interface WorkflowRun {
  id: number;
  workflowId: number;
  workflowName: string;
  tenantId: string | null;
  eventId: string | null;
  matched: boolean;
  status: RunStatus;
  actionsExecuted: number | null;
  errorMessage: string | null;
  executionDurationMs: number | null;
  executedAt: string;
}

export interface WorkflowTestResult {
  matched: boolean;
  scopeMatched: boolean;
  checks: Array<{
    kind: 'SCOPE' | 'CONDITION';
    field: string;
    operator: string;
    expected: string;
    actual: string | null;
    passed: boolean;
  }>;
  actionsToRun: WorkflowActionType[];
}

/** Message from the agents API error body, falling back to the transport error */
export const agentApiError = (err: unknown): string => {
  const e = err as { response?: { data?: { message?: string } }; message?: string };
  return e.response?.data?.message || e.message || 'Something went wrong';
};

const SMART_KEY = ['agents', 'smart'];
const RUNS_KEY = ['agents', 'runs'];
const WORKFLOWS_KEY = ['agents', 'workflows'];
const MATCHES_KEY = ['agents', 'workflow-matches'];

export const useSmartAgents = () =>
  useQuery<SmartAgent[]>({
    queryKey: SMART_KEY,
    queryFn: async () => (await apiClient.get('/api/v1/agents/smart')).data,
    refetchInterval: 30_000,
  });

export const useAgentRuns = (agentKey?: string, limit = 50) =>
  useQuery<AgentRun[]>({
    queryKey: [...RUNS_KEY, agentKey ?? 'all', limit],
    queryFn: async () =>
      (await apiClient.get('/api/v1/agents/smart/runs', { params: { agentKey, limit } })).data,
    refetchInterval: 15_000,
  });

export const useToggleSmartAgent = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ key, enabled }: { key: string; enabled: boolean }) =>
      (await apiClient.patch(`/api/v1/agents/smart/${key}/status`, { enabled })).data as SmartAgent[],
    onSuccess: (agents) => queryClient.setQueryData(SMART_KEY, agents),
  });
};

export const useRunSmartAgent = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (key: string) => (await apiClient.post(`/api/v1/agents/smart/${key}/run`)).data,
    onSuccess: () => {
      // The run executes asynchronously in the host service; pick up its report shortly after
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: SMART_KEY });
        queryClient.invalidateQueries({ queryKey: RUNS_KEY });
      }, 2500);
    },
  });
};

export const useWorkflows = () =>
  useQuery<Workflow[]>({
    queryKey: WORKFLOWS_KEY,
    queryFn: async () => (await apiClient.get('/api/v1/agents/workflows')).data,
    refetchInterval: 30_000,
  });

export const useWorkflowRuns = (id: number | null, limit = 50) =>
  useQuery<WorkflowRun[]>({
    queryKey: ['agents', 'workflow-runs', id, limit],
    queryFn: async () => (await apiClient.get(`/api/v1/agents/workflows/${id}/runs`, { params: { limit } })).data,
    enabled: id !== null,
  });

export const useWorkflowMatches = (limit = 50) =>
  useQuery<WorkflowRun[]>({
    queryKey: [...MATCHES_KEY, limit],
    queryFn: async () => (await apiClient.get('/api/v1/agents/workflows/matches', { params: { limit } })).data,
    refetchInterval: 15_000,
  });

export const useSaveWorkflow = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: number; input: WorkflowInput }) =>
      (id
        ? await apiClient.put(`/api/v1/agents/workflows/${id}`, input)
        : await apiClient.post('/api/v1/agents/workflows', input)
      ).data as Workflow,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: WORKFLOWS_KEY }),
  });
};

export const useToggleWorkflow = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, enabled }: { id: number; enabled: boolean }) =>
      (await apiClient.patch(`/api/v1/agents/workflows/${id}/status`, { enabled })).data as Workflow,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: WORKFLOWS_KEY }),
  });
};

export const useDeleteWorkflow = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/api/v1/agents/workflows/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: WORKFLOWS_KEY });
      queryClient.invalidateQueries({ queryKey: MATCHES_KEY });
    },
  });
};

export const useTestWorkflow = () =>
  useMutation({
    mutationFn: async ({ workflow, payload }: { workflow: WorkflowInput; payload: Record<string, unknown> }) =>
      (await apiClient.post('/api/v1/agents/workflows/test', { workflow, payload })).data as WorkflowTestResult,
  });
