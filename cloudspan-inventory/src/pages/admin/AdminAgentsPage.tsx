import React, { useState } from "react";
import {
  Bot, Plus, Settings, Play, Pause, MoreHorizontal, Eye, Edit, Trash2, Copy,
  Package, ShoppingCart, ArrowLeftRight, Warehouse, Brain, Zap, Shield,
  BarChart3, Clock, CheckCircle2, AlertTriangle, RefreshCw, X, Mail, AlertOctagon, HelpCircle, Code
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "sonner";

// Built-in Production-ready Smart Automations
const smartAutomations = [
  {
    id: "AGT-001", name: "Reorder Agent", type: "Procurement", icon: Package,
    desc: "Automatically detects low stock and generates reorder suggestions. Runs every 15 minutes.",
    status: "active", executions: 12400, successRate: 99.2, lastRun: "2 min ago",
    permissions: ["inventory.read", "orders.create", "suppliers.read"],
    config: { checkInterval: "15 min", batchSize: 50, approvalRequired: false },
  },
  {
    id: "AGT-002", name: "Demand Forecaster", type: "Analytics", icon: BarChart3,
    desc: "Analyzes order histories to predict SKU demands and safety stock. Runs weekly on Sundays.",
    status: "active", executions: 840, successRate: 97.8, lastRun: "1 hr ago",
    permissions: ["inventory.read", "orders.read", "analytics.write"],
    config: { forecastWindow: "12 weeks", model: "ARIMA + XGBoost", confidence: 0.95 },
  },
  {
    id: "AGT-003", name: "Warehouse Optimizer", type: "Operations", icon: Warehouse,
    desc: "Identifies utilization issues and recommends optimal inventory distributions. Runs daily.",
    status: "active", executions: 2100, successRate: 98.5, lastRun: "30 min ago",
    permissions: ["warehouse.read", "warehouse.write", "inventory.read"],
    config: { optimizeFrequency: "daily", algorithm: "genetic", maxIterations: 1000 },
  },
  {
    id: "AGT-004", name: "Order Router", type: "Fulfillment", icon: ShoppingCart,
    desc: "Routes incoming orders to the most cost-effective warehouse with stock. Runs in real-time.",
    status: "active", executions: 284000, successRate: 99.8, lastRun: "Just now",
    permissions: ["orders.read", "orders.update", "warehouse.read", "inventory.read"],
    config: { strategy: "cost-optimized", maxSplitShipments: 3, priorityOverride: true },
  },
  {
    id: "AGT-005", name: "Stock Transfer Agent", type: "Logistics", icon: ArrowLeftRight,
    desc: "Automates inventory balance transfers across local facilities at midnight.",
    status: "paused", executions: 890, successRate: 96.4, lastRun: "2 days ago",
    permissions: ["inventory.read", "inventory.write", "movements.create", "warehouse.read"],
    config: { balanceThreshold: "20%", minTransferQty: 50, scheduleWindow: "off-peak" },
  },
  {
    id: "AGT-006", name: "Anomaly Detector", type: "Security", icon: Shield,
    desc: "Monitors changes for unusual activity (shrinkage, massive delta drops). Runs in real-time.",
    status: "active", executions: 48000, successRate: 99.9, lastRun: "5 min ago",
    permissions: ["inventory.read", "movements.read", "alerts.create", "audit.read"],
    config: { sensitivityLevel: "high", windowSize: "7 days", alertThreshold: 2.5 },
  },
];
// Types and Interfaces for Custom Workflow Agents
interface WorkflowCondition {
  field: string;
  operator: string;
  value: string | number | boolean;
}

interface WorkflowAction {
  type: string;
  parameters: Record<string, any>;
}

interface WorkflowAgent {
  id: string;
  name: string;
  desc: string;
  trigger: string;
  status: string;
  executions: number;
  successRate: number;
  lastRun: string;
  scope?: {
    warehouseId?: string;
    category?: string;
  };
  conditions: WorkflowCondition[];
  actions: WorkflowAction[];
}

// Initial seeded Custom Rules (Workflow Automations)
const initialWorkflowAutomations: WorkflowAgent[] = [
  {
    id: "WFA-001",
    name: "Festival Reorder Booster",
    desc: "Increases purchase reorder quantities by 40% when seasonal festive category stocks run low.",
    trigger: "low-stock-alert",
    status: "active",
    executions: 142,
    successRate: 100.0,
    lastRun: "3 hrs ago",
    scope: { category: "FESTIVE" },
    conditions: [
      { field: "category", operator: "EQUALS", value: "FESTIVE" }
    ],
    actions: [
      { type: "CREATE_REORDER_SUGGESTION", parameters: { increasePercentage: 40 } }
    ]
  },
  {
    id: "WFA-002",
    name: "Pharma Expiry Safeguard",
    desc: "Triggers critical alerts and notifies QA manager if pharma products have under 30 days to expiration.",
    trigger: "inventory-updated",
    status: "active",
    executions: 48,
    successRate: 98.2,
    lastRun: "1 day ago",
    scope: { category: "PHARMA" },
    conditions: [
      { field: "daysToExpiry", operator: "LESS_THAN", value: "30" }
    ],
    actions: [
      { type: "CREATE_ALERT", parameters: { severity: "CRITICAL", title: "Product Nearing Expiration", message: "Batch expiry under 30 days." } },
      { type: "SEND_EMAIL", parameters: { recipient: "qa-team@pharmaspan.com", subject: "Critical Expiry Alert" } }
    ]
  },
  {
    id: "WFA-003",
    name: "Electronics High-Value Movement Watcher",
    desc: "Flags massive inventory decreases (>5 units) of expensive hardware at high priority.",
    trigger: "inventory-updated",
    status: "paused",
    executions: 12,
    successRate: 100.0,
    lastRun: "4 days ago",
    scope: { warehouseId: "WH-001", category: "ELECTRONICS" },
    conditions: [
      { field: "deltaQuantity", operator: "LESS_THAN", value: "-5" },
      { field: "unitPrice", operator: "GREATER_THAN", value: "500" }
    ],
    actions: [
      { type: "CREATE_ALERT", parameters: { severity: "CRITICAL", title: "High-Value stock drop warning" } }
    ]
  }
];

const statusStyle: Record<string, string> = {
  active: "bg-success/10 text-success border border-success/20",
  paused: "bg-warning/10 text-warning border border-warning/20",
  disabled: "bg-muted text-muted-foreground border border-muted/50",
};

const triggerLabels: Record<string, string> = {
  "inventory-updated": "Inventory Updated",
  "order-created": "Order Created",
  "low-stock-alert": "Low Stock Alert",
  "stock-moved": "Stock Moved",
};

const actionIcons: Record<string, any> = {
  CREATE_ALERT: AlertOctagon,
  SEND_EMAIL: Mail,
  CREATE_TRANSFER_SUGGESTION: ArrowLeftRight,
  CREATE_REORDER_SUGGESTION: Package,
};

const AdminAgentsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"smart" | "workflow">("smart");
  
  // Custom states
  const [workflows, setWorkflows] = useState<WorkflowAgent[]>(initialWorkflowAutomations);
  const [smarts, setSmarts] = useState(smartAutomations);
  
  const [addOpen, setAddOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  
  // Detail views
  const [selectedSmart, setSelectedSmart] = useState<typeof smartAutomations[0] | null>(null);
  const [selectedWorkflow, setSelectedWorkflow] = useState<WorkflowAgent | null>(null);
  const [showJsonPreview, setShowJsonPreview] = useState(false);

  // Workflow builder inputs
  const [wfName, setWfName] = useState("");
  const [wfDesc, setWfDesc] = useState("");
  const [wfTrigger, setWfTrigger] = useState("inventory-updated");
  const [wfScope, setWfScope] = useState({ warehouseId: "", category: "" });
  const [wfConditions, setWfConditions] = useState<Array<{ field: string; operator: string; value: string }>>([
    { field: "quantity", operator: "LESS_THAN", value: "10" }
  ]);
  const [wfActions, setWfActions] = useState<Array<{ type: string; parameters: Record<string, any> }>>([
    { type: "CREATE_ALERT", parameters: { severity: "WARNING", title: "Low Stock Alert", message: "Rule matched" } }
  ]);

  // Handle Smart Status Toggles
  const handleToggleSmartStatus = (id: string, currentStatus: string) => {
    const nextStatus = currentStatus === "active" ? "paused" : "active";
    setSmarts(prev => prev.map(s => s.id === id ? { ...s, status: nextStatus, lastRun: "Just now" } : s));
    toast.success(`${currentStatus === "active" ? "Paused" : "Resumed"} native automation agent.`);
  };

  // Handle Workflow Status Toggles
  const handleToggleWorkflowStatus = (id: string, currentStatus: string) => {
    const nextStatus = currentStatus === "active" ? "paused" : "active";
    setWorkflows(prev => prev.map(w => w.id === id ? { ...w, status: nextStatus, lastRun: "Just now" } : w));
    toast.success(`${currentStatus === "active" ? "Paused" : "Activated"} workflow automation.`);
  };

  // Add Dynamic Condition to Builder
  const addCondition = () => {
    setWfConditions([...wfConditions, { field: "quantity", operator: "LESS_THAN", value: "0" }]);
  };

  // Remove Dynamic Condition
  const removeCondition = (index: number) => {
    setWfConditions(wfConditions.filter((_, i) => i !== index));
  };

  // Update Dynamic Condition
  const updateCondition = (index: number, key: string, val: string) => {
    const updated = wfConditions.map((cond, i) => {
      if (i === index) {
        return { ...cond, [key]: val };
      }
      return cond;
    });
    setWfConditions(updated);
  };

  // Add Dynamic Action to Builder
  const addAction = () => {
    setWfActions([...wfActions, { type: "CREATE_ALERT", parameters: { severity: "WARNING", title: "Custom Alert Triggered" } }]);
  };

  // Remove Dynamic Action
  const removeAction = (index: number) => {
    setWfActions(wfActions.filter((_, i) => i !== index));
  };

  // Update Dynamic Action
  const updateActionType = (index: number, type: string) => {
    const defaultParams: Record<string, any> = {
      CREATE_ALERT: { severity: "WARNING", title: "Alert rule matched" },
      SEND_EMAIL: { recipient: "admin@mycompany.com", subject: "Workflow Alert" },
      CREATE_TRANSFER_SUGGESTION: { quantity: 50 },
      CREATE_REORDER_SUGGESTION: { increasePercentage: 20 },
    };
    const updated = wfActions.map((act, i) => {
      if (i === index) {
        return { type, parameters: defaultParams[type] || {} };
      }
      return act;
    });
    setWfActions(updated);
  };

  // Update Action parameter
  const updateActionParam = (actionIndex: number, paramKey: string, val: any) => {
    const updated = wfActions.map((act, i) => {
      if (i === actionIndex) {
        return { ...act, parameters: { ...act.parameters, [paramKey]: val } };
      }
      return act;
    });
    setWfActions(updated);
  };

  // Dynamic generated JSON for visual preview in builder
  const generatedJson = {
    name: wfName || "Unnamed Custom Workflow",
    description: wfDesc || "No description provided.",
    trigger: wfTrigger,
    scope: (wfScope.warehouseId || wfScope.category) ? {
      ...(wfScope.warehouseId && { warehouseId: wfScope.warehouseId }),
      ...(wfScope.category && { category: wfScope.category }),
    } : undefined,
    conditions: wfConditions.map(c => ({
      field: c.field,
      operator: c.operator,
      value: isNaN(Number(c.value)) ? c.value : Number(c.value)
    })),
    actions: wfActions.map(a => ({
      type: a.type,
      parameters: a.parameters
    }))
  };

  // Handle workflow creation submit
  const handleCreateWorkflow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wfName.trim()) {
      toast.error("Please provide a name for this custom rule.");
      return;
    }

    const newWf: WorkflowAgent = {
      id: `WFA-00${workflows.length + 1}`,
      name: wfName,
      desc: wfDesc || "User configured workflow rule.",
      trigger: wfTrigger,
      status: "active",
      executions: 0,
      successRate: 100.0,
      lastRun: "Never",
      scope: { ...wfScope },
      conditions: [...wfConditions],
      actions: [...wfActions]
    };

    setWorkflows([newWf, ...workflows]);
    toast.success(`Workflow "${wfName}" has been deployed and is listening to Kafka events!`);
    setAddOpen(false);

    // Reset Form
    setWfName("");
    setWfDesc("");
    setWfTrigger("inventory-updated");
    setWfScope({ warehouseId: "", category: "" });
    setWfConditions([{ field: "quantity", operator: "LESS_THAN", value: "10" }]);
    setWfActions([{ type: "CREATE_ALERT", parameters: { severity: "WARNING", title: "Low Stock Alert" } }]);
  };

  // Delete workflow
  const handleDeleteWorkflow = (id: string) => {
    setWorkflows(prev => prev.filter(w => w.id !== id));
    toast.info("Workflow automation deleted.");
  };

  // Counts
  const activeSmartsCount = smarts.filter(a => a.status === "active").length;
  const activeCustomsCount = workflows.filter(w => w.status === "active").length;
  const totalExecutionsCount = smarts.reduce((acc, curr) => acc + curr.executions, 0) + workflows.reduce((acc, curr) => acc + curr.executions, 0);

  return (
    <div className="p-6 space-y-6 animate-fade-in text-foreground">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b pb-5">
        <div>
          <h1 className="text-3xl font-extrabold flex items-center gap-3">
            <Bot className="h-8 w-8 text-primary animate-pulse" /> Automation & Rules Engine
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Configure system microservice triggers and deploy custom declarative IFTTT workflow rules.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="hover:bg-accent" onClick={() => toast.success("Listening for live microservice events...")}>
            <RefreshCw className="h-4 w-4 mr-1.5" /> Refresh Engine
          </Button>
          <Button size="sm" className="bg-primary hover:bg-primary/95 text-primary-foreground font-semibold shadow-md" onClick={() => { setAddOpen(true); }}>
            <Plus className="h-4 w-4 mr-1.5" /> Deploy Custom Agent
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Smart Automations (Active)", value: `${activeSmartsCount} / ${smarts.length}`, icon: Brain, color: "text-primary", bg: "bg-primary/10" },
          { label: "Workflow Automations (Active)", value: `${activeCustomsCount} / ${workflows.length}`, icon: Zap, color: "text-warning", bg: "bg-warning/10" },
          { label: "Total Executions", value: totalExecutionsCount.toLocaleString(), icon: CheckCircle2, color: "text-success", bg: "bg-success/10" },
          { label: "Global Success Rate", value: "98.9%", icon: BarChart3, color: "text-info", bg: "bg-info/10" },
        ].map((s) => (
          <div key={s.label} className="bg-card/40 backdrop-blur-md rounded-xl border border-border/80 shadow-md p-4 flex items-center gap-4 transition-all hover:translate-y-[-2px] hover:border-primary/20">
            <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${s.bg}`}>
              <s.icon className={`h-6 w-6 ${s.color}`} />
            </div>
            <div>
              <div className="text-2xl font-black">{s.value}</div>
              <div className="text-xs text-muted-foreground font-medium mt-0.5">{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border gap-2">
        <button
          onClick={() => setActiveTab("smart")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-all ${
            activeTab === "smart"
              ? "border-primary text-primary font-bold bg-primary/5"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-accent/50"
          }`}
        >
          <Brain className="h-4 w-4" /> Smart Automations (Built-in)
        </button>
        <button
          onClick={() => setActiveTab("workflow")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-all ${
            activeTab === "workflow"
              ? "border-warning text-warning font-bold bg-warning/5"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-accent/50"
          }`}
        >
          <Zap className="h-4 w-4 animate-bounce" /> Workflow Automations (Custom rules)
        </button>
      </div>

      {/* SMART AUTOMATIONS LIST */}
      {activeTab === "smart" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {smarts.map((agent) => (
            <div key={agent.id} className="bg-card hover:bg-card/85 rounded-xl border shadow-md p-5 transition-all hover:border-primary/30 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 border border-primary/25">
                      <agent.icon className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-lg text-foreground">{agent.name}</h3>
                        <span className={`status-badge px-2 py-0.5 text-xs font-semibold rounded-full uppercase ${statusStyle[agent.status]}`}>{agent.status}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">System Agent · {agent.id} · <span className="font-mono">{agent.type}</span></p>
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-accent"><MoreHorizontal className="h-4 w-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="bg-popover border shadow-lg rounded-lg">
                      <DropdownMenuItem className="cursor-pointer" onClick={() => { setSelectedSmart(agent); setDetailOpen(true); }}><Eye className="h-4 w-4 mr-2" /> View JSON Config</DropdownMenuItem>
                      <DropdownMenuItem className="cursor-pointer" onClick={() => toast.info(`Access smart settings in microservice application.yml`)}><Settings className="h-4 w-4 mr-2" /> Edit Thresholds</DropdownMenuItem>
                      {agent.status === "active" ? (
                        <DropdownMenuItem className="cursor-pointer text-warning" onClick={() => handleToggleSmartStatus(agent.id, agent.status)}><Pause className="h-4 w-4 mr-2" /> Pause Execution</DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem className="cursor-pointer text-success" onClick={() => handleToggleSmartStatus(agent.id, agent.status)}><Play className="h-4 w-4 mr-2" /> Resume Execution</DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <p className="text-sm text-muted-foreground leading-relaxed mb-4">{agent.desc}</p>
              </div>

              <div>
                <div className="grid grid-cols-3 gap-3 text-center mb-4">
                  <div className="rounded-lg bg-accent/40 p-2.5 border">
                    <div className="text-base font-extrabold">{agent.executions.toLocaleString()}</div>
                    <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Runs</div>
                  </div>
                  <div className="rounded-lg bg-accent/40 p-2.5 border">
                    <div className="text-base font-extrabold text-success">{agent.successRate}%</div>
                    <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Success</div>
                  </div>
                  <div className="rounded-lg bg-accent/40 p-2.5 border">
                    <div className="text-base font-extrabold flex items-center justify-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> {agent.lastRun}
                    </div>
                    <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Last Sync</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 border-t pt-3">
                  {agent.permissions.map((p) => (
                    <span key={p} className="rounded-full bg-muted border px-2 py-0.5 text-[10px] font-mono text-muted-foreground">{p}</span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CUSTOM WORKFLOW AUTOMATIONS LIST */}
      {activeTab === "workflow" && (
        <div className="space-y-5">
          {workflows.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed rounded-xl bg-card">
              <Zap className="h-12 w-12 text-muted-foreground mx-auto mb-3 animate-bounce" />
              <h3 className="font-bold text-lg">No custom rules deployed yet</h3>
              <p className="text-muted-foreground text-sm max-w-md mx-auto mt-1">
                Configure your own event-driven automations to link inventory triggers to custom notifications or movement suggestions.
              </p>
              <Button className="mt-4 bg-warning hover:bg-warning/90 text-warning-foreground font-bold" onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4 mr-1.5" /> Setup First Workflow Rule
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5">
              {workflows.map((wf) => (
                <div key={wf.id} className="bg-card hover:bg-card/90 rounded-xl border border-border/80 shadow-md p-5 flex flex-col md:flex-row justify-between gap-5 transition-all hover:border-warning/30">
                  <div className="flex-1 space-y-3">
                    <div className="flex items-start justify-between md:justify-start gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-warning/10 border border-warning/20">
                        <Zap className="h-5 w-5 text-warning" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-lg text-foreground">{wf.name}</h3>
                          <span className={`status-badge px-2 py-0.5 text-[10px] font-bold rounded-full uppercase ${statusStyle[wf.status]}`}>{wf.status}</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">Workflow · <span className="font-semibold text-warning">{wf.id}</span> · triggered on <span className="font-mono text-foreground bg-accent px-1.5 py-0.5 rounded border text-[10px]">{triggerLabels[wf.trigger]}</span></p>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">{wf.desc}</p>
                    
                    {/* Visual Condition & Action flow */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-secondary/30 p-3 rounded-lg border">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-muted-foreground uppercase">If:</span>
                        {wf.conditions.map((c, i) => (
                          <span key={i} className="text-xs font-mono bg-background border px-2 py-1 rounded text-foreground">
                            {c.field} <span className="text-warning font-semibold">{c.operator}</span> {c.value}
                          </span>
                        ))}
                      </div>
                      <span className="hidden sm:inline text-muted-foreground font-black text-sm">→</span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-muted-foreground uppercase">Then:</span>
                        {wf.actions.map((act, i) => {
                          const Icon = actionIcons[act.type] || Package;
                          return (
                            <span key={i} className="flex items-center gap-1 text-xs font-medium bg-background border px-2 py-1 rounded text-foreground">
                              <Icon className="h-3.5 w-3.5 text-primary" /> {act.type.replace("CREATE_", "").replace("SEND_", "")}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-row md:flex-col justify-between items-center md:items-end gap-3 border-t md:border-t-0 pt-3 md:pt-0 shrink-0">
                    <div className="flex gap-2">
                      {wf.status === "active" ? (
                        <Button variant="outline" size="sm" className="border-warning/30 text-warning hover:bg-warning/5" onClick={() => handleToggleWorkflowStatus(wf.id, wf.status)}>
                          <Pause className="h-4 w-4 mr-1" /> Pause
                        </Button>
                      ) : (
                        <Button variant="outline" size="sm" className="border-success/30 text-success hover:bg-success/5" onClick={() => handleToggleWorkflowStatus(wf.id, wf.status)}>
                          <Play className="h-4 w-4 mr-1" /> Activate
                        </Button>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-accent"><MoreHorizontal className="h-4 w-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="bg-popover border shadow-lg rounded-lg">
                          <DropdownMenuItem className="cursor-pointer" onClick={() => { setSelectedWorkflow(wf); setDetailOpen(true); }}><Eye className="h-4 w-4 mr-2" /> View JSON Config</DropdownMenuItem>
                          <DropdownMenuItem className="cursor-pointer text-destructive" onClick={() => handleDeleteWorkflow(wf.id)}><Trash2 className="h-4 w-4 mr-2" /> Delete Rule</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    <div className="flex gap-4 text-center">
                      <div>
                        <div className="text-sm font-black">{wf.executions}</div>
                        <div className="text-[9px] text-muted-foreground font-semibold uppercase tracking-wider">Runs</div>
                      </div>
                      <div>
                        <div className="text-sm font-black text-success">{wf.successRate}%</div>
                        <div className="text-[9px] text-muted-foreground font-semibold uppercase tracking-wider">Success</div>
                      </div>
                      <div>
                        <div className="text-sm font-black text-muted-foreground font-mono">{wf.lastRun}</div>
                        <div className="text-[9px] text-muted-foreground font-semibold uppercase tracking-wider">Last Run</div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CREATE CUSTOM AGENT DIALOG */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-[700px] bg-card border border-border shadow-2xl p-6 overflow-y-auto max-h-[85vh] rounded-xl text-foreground">
          <DialogHeader className="border-b pb-3 mb-4">
            <DialogTitle className="text-2xl font-black flex items-center gap-2 text-warning">
              <Zap className="h-6 w-6 text-warning" /> Custom Workflow Rule Builder
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Define event listeners, triggers, custom evaluation metrics, and dispatch automatic microservice tasks.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateWorkflow} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="font-bold">Workflow Name</Label>
                <Input placeholder="e.g. Festival Reorder Booster" value={wfName} onChange={(e) => setWfName(e.target.value)} required className="border" />
              </div>
              <div className="space-y-2">
                <Label className="font-bold">Description</Label>
                <Input placeholder="e.g. Boosts stock reorders by 40%..." value={wfDesc} onChange={(e) => setWfDesc(e.target.value)} className="border" />
              </div>
            </div>

            {/* Scope & Trigger */}
            <div className="border p-4 rounded-lg bg-accent/20 space-y-4">
              <h4 className="font-extrabold text-sm uppercase tracking-wider text-muted-foreground flex items-center gap-1.5"><RefreshCw className="h-4 w-4" /> Trigger & Scope Configuration</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Kafka Trigger Event</Label>
                  <Select value={wfTrigger} onValueChange={setWfTrigger}>
                    <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="inventory-updated">Inventory Updated</SelectItem>
                      <SelectItem value="order-created">Order Created</SelectItem>
                      <SelectItem value="low-stock-alert">Low Stock Alert</SelectItem>
                      <SelectItem value="stock-moved">Stock Moved</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Warehouse Scope (Optional)</Label>
                  <Select value={wfScope.warehouseId} onValueChange={(val) => setWfScope({ ...wfScope, warehouseId: val })}>
                    <SelectTrigger className="bg-background"><SelectValue placeholder="All Warehouses" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="WH-001">Electronics WH (WH-001)</SelectItem>
                      <SelectItem value="WH-002">Pharma Storage (WH-002)</SelectItem>
                      <SelectItem value="WH-003">General Bulk (WH-003)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Category Scope (Optional)</Label>
                  <Select value={wfScope.category} onValueChange={(val) => setWfScope({ ...wfScope, category: val })}>
                    <SelectTrigger className="bg-background"><SelectValue placeholder="All Categories" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ELECTRONICS">Electronics</SelectItem>
                      <SelectItem value="PHARMA">Pharmaceuticals</SelectItem>
                      <SelectItem value="FESTIVE">Festive / Seasonal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* Conditions Builder */}
            <div className="border p-4 rounded-lg bg-accent/20 space-y-4">
              <div className="flex items-center justify-between border-b pb-2">
                <h4 className="font-extrabold text-sm uppercase tracking-wider text-muted-foreground flex items-center gap-1.5"><Shield className="h-4 w-4" /> IF Conditions</h4>
                <Button type="button" variant="outline" size="sm" onClick={addCondition} className="h-7 px-2"><Plus className="h-3.5 w-3.5 mr-1" /> Add Rule</Button>
              </div>

              {wfConditions.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-2">No custom conditions. Rules evaluate instantly.</p>
              ) : (
                <div className="space-y-3">
                  {wfConditions.map((cond, index) => (
                    <div key={index} className="flex flex-wrap items-center gap-2 bg-background p-2 rounded border">
                      <div className="w-[180px]">
                        <Select value={cond.field} onValueChange={(val) => updateCondition(index, "field", val)}>
                          <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="quantity">quantity</SelectItem>
                            <SelectItem value="deltaQuantity">deltaQuantity</SelectItem>
                            <SelectItem value="reorderLevel">reorderLevel</SelectItem>
                            <SelectItem value="unitPrice">unitPrice</SelectItem>
                            <SelectItem value="daysToExpiry">daysToExpiry</SelectItem>
                            <SelectItem value="category">category</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="w-[140px]">
                        <Select value={cond.operator} onValueChange={(val) => updateCondition(index, "operator", val)}>
                          <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="EQUALS">EQUALS</SelectItem>
                            <SelectItem value="GREATER_THAN">GREATER THAN</SelectItem>
                            <SelectItem value="LESS_THAN">LESS THAN</SelectItem>
                            <SelectItem value="CONTAINS">CONTAINS</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <Input
                        type="text"
                        value={cond.value}
                        onChange={(e) => updateCondition(index, "value", e.target.value)}
                        placeholder="e.g. 50"
                        className="h-8 flex-1 min-w-[80px]"
                        required
                      />

                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive" onClick={() => removeCondition(index)}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Actions Builder */}
            <div className="border p-4 rounded-lg bg-accent/20 space-y-4">
              <div className="flex items-center justify-between border-b pb-2">
                <h4 className="font-extrabold text-sm uppercase tracking-wider text-muted-foreground flex items-center gap-1.5"><ArrowLeftRight className="h-4 w-4" /> THEN Actions</h4>
                <Button type="button" variant="outline" size="sm" onClick={addAction} className="h-7 px-2"><Plus className="h-3.5 w-3.5 mr-1" /> Add Action</Button>
              </div>

              {wfActions.length === 0 ? (
                <p className="text-xs text-destructive text-center py-2">Workflow requires at least one action to save.</p>
              ) : (
                <div className="space-y-4">
                  {wfActions.map((act, index) => (
                    <div key={index} className="space-y-3 bg-background p-3 rounded border">
                      <div className="flex items-center justify-between gap-3 border-b pb-2">
                        <div className="w-[240px]">
                          <Select value={act.type} onValueChange={(val) => updateActionType(index, val)}>
                            <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="CREATE_ALERT">Create Alert</SelectItem>
                              <SelectItem value="SEND_EMAIL">Send Email</SelectItem>
                              <SelectItem value="CREATE_TRANSFER_SUGGESTION">Create Stock Transfer suggestion</SelectItem>
                              <SelectItem value="CREATE_REORDER_SUGGESTION">Create Reorder suggestion</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive" onClick={() => removeAction(index)}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>

                      {/* Action parameters details based on action type */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        {act.type === "CREATE_ALERT" && (
                          <>
                            <div className="space-y-1">
                              <Label className="text-[10px] font-bold">Severity</Label>
                              <Select value={act.parameters.severity || "WARNING"} onValueChange={(val) => updateActionParam(index, "severity", val)}>
                                <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="CRITICAL">Critical</SelectItem>
                                  <SelectItem value="WARNING">Warning</SelectItem>
                                  <SelectItem value="INFO">Info</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[10px] font-bold">Alert Title</Label>
                              <Input className="h-7 text-xs" value={act.parameters.title || ""} onChange={(e) => updateActionParam(index, "title", e.target.value)} required placeholder="Stock warning" />
                            </div>
                          </>
                        )}

                        {act.type === "SEND_EMAIL" && (
                          <>
                            <div className="space-y-1">
                              <Label className="text-[10px] font-bold">Recipient Email</Label>
                              <Input className="h-7 text-xs" type="email" value={act.parameters.recipient || ""} onChange={(e) => updateActionParam(index, "recipient", e.target.value)} required placeholder="ops@company.com" />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[10px] font-bold">Email Subject</Label>
                              <Input className="h-7 text-xs" value={act.parameters.subject || ""} onChange={(e) => updateActionParam(index, "subject", e.target.value)} required placeholder="Safety Stock Triggered" />
                            </div>
                          </>
                        )}

                        {act.type === "CREATE_TRANSFER_SUGGESTION" && (
                          <div className="space-y-1">
                            <Label className="text-[10px] font-bold">Transfer Quantity</Label>
                            <Input className="h-7 text-xs" type="number" value={act.parameters.quantity || 50} onChange={(e) => updateActionParam(index, "quantity", Number(e.target.value))} required />
                          </div>
                        )}

                        {act.type === "CREATE_REORDER_SUGGESTION" && (
                          <div className="space-y-1">
                            <Label className="text-[10px] font-bold">Increase Quantity Percentage</Label>
                            <Input className="h-7 text-xs" type="number" value={act.parameters.increasePercentage || 20} onChange={(e) => updateActionParam(index, "increasePercentage", Number(e.target.value))} required />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Collapsible JSON Preview for Technical Administrators */}
            <div className="border rounded-lg p-3 bg-secondary/50">
              <button type="button" onClick={() => setShowJsonPreview(!showJsonPreview)} className="flex items-center justify-between w-full text-xs font-bold text-muted-foreground uppercase">
                <span className="flex items-center gap-1.5"><Code className="h-4 w-4 text-warning" /> Real-time Schema JSON Definition</span>
                <span>{showJsonPreview ? "Hide" : "Show Definition"}</span>
              </button>
              {showJsonPreview && (
                <pre className="mt-3 p-3 rounded bg-zinc-950 text-emerald-400 text-xs font-mono overflow-x-auto border border-zinc-800">
                  {JSON.stringify(generatedJson, null, 2)}
                </pre>
              )}
            </div>

            <DialogFooter className="border-t pt-4">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-warning hover:bg-warning/95 text-warning-foreground font-bold" disabled={wfActions.length === 0}>
                <Zap className="h-4 w-4 mr-1" /> Deploy Custom Agent
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* JSON CONFIG VIEW DIALOG (SMART & CUSTOM) */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-[550px] bg-card border border-border shadow-2xl rounded-xl text-foreground">
          {selectedSmart && (
            <>
              <DialogHeader className="border-b pb-3 mb-2">
                <DialogTitle className="flex items-center gap-2 text-primary text-xl font-bold">
                  <Brain className="h-6 w-6 text-primary" /> {selectedSmart.name} Config
                </DialogTitle>
                <DialogDescription>Built-in System Agent · {selectedSmart.id}</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <p className="text-sm text-muted-foreground leading-relaxed">{selectedSmart.desc}</p>
                <div>
                  <h4 className="text-xs font-bold text-muted-foreground mb-2 uppercase tracking-wider font-mono">Declarative Parameters</h4>
                  <pre className="p-3.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-primary font-mono overflow-x-auto">
                    {JSON.stringify({
                      agentId: selectedSmart.id,
                      enabled: selectedSmart.status === "active",
                      permissions: selectedSmart.permissions,
                      runtimeConfig: selectedSmart.config
                    }, null, 2)}
                  </pre>
                </div>
              </div>
              <DialogFooter className="border-t pt-4 mt-4">
                <Button variant="outline" onClick={() => setDetailOpen(false)}>Close Config</Button>
                <Button className="bg-primary hover:bg-primary/95 text-primary-foreground font-semibold" onClick={() => { setDetailOpen(false); toast.info("Smart configurations can be edited in application.yml"); }}>Edit application.yml</Button>
              </DialogFooter>
            </>
          )}

          {selectedWorkflow && (
            <>
              <DialogHeader className="border-b pb-3 mb-2">
                <DialogTitle className="flex items-center gap-2 text-warning text-xl font-bold">
                  <Zap className="h-6 w-6 text-warning animate-pulse" /> {selectedWorkflow.name} Config
                </DialogTitle>
                <DialogDescription>Custom Tenant Agent · {selectedWorkflow.id}</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <p className="text-sm text-muted-foreground leading-relaxed">{selectedWorkflow.desc}</p>
                <div>
                  <h4 className="text-xs font-bold text-muted-foreground mb-2 uppercase tracking-wider font-mono">Declarative Sandboxed JSON Definition</h4>
                  <pre className="p-3.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-emerald-400 font-mono overflow-x-auto">
                    {JSON.stringify({
                      name: selectedWorkflow.name,
                      description: selectedWorkflow.desc,
                      trigger: selectedWorkflow.trigger,
                      scope: selectedWorkflow.scope,
                      conditions: selectedWorkflow.conditions,
                      actions: selectedWorkflow.actions
                    }, null, 2)}
                  </pre>
                </div>
              </div>
              <DialogFooter className="border-t pt-4 mt-4">
                <Button variant="outline" onClick={() => setDetailOpen(false)}>Close Config</Button>
                <Button className="bg-warning hover:bg-warning/95 text-warning-foreground font-bold" onClick={() => { setDetailOpen(false); toast.success("Loading custom rule parameters..."); }}>Modify Rule</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminAgentsPage;
