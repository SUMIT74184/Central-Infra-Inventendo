import {
  AlertOctagon, ArrowLeftRight, BarChart3, Boxes, Mail, Package, PackageMinus, Shield,
  ShoppingCart, Truck, Warehouse, type LucideIcon,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type {
  ConditionOperator, RunStatus, WorkflowActionType, WorkflowInput, WorkflowTrigger,
} from "@/hooks/useAgents";

export const SMART_AGENT_ICONS: Record<string, LucideIcon> = {
  reorder: Package,
  "demand-forecaster": BarChart3,
  "warehouse-optimizer": Warehouse,
  "order-router": ShoppingCart,
  "stock-transfer": ArrowLeftRight,
  "anomaly-detector": Shield,
};

export const TRIGGERS: Record<WorkflowTrigger, { label: string; description: string; icon: LucideIcon }> = {
  "inventory-updated": { label: "Inventory updated", description: "A SKU's stock quantity changes", icon: Boxes },
  "low-stock-alert": { label: "Low stock", description: "A SKU drops to its reorder level", icon: PackageMinus },
  "order-created": { label: "Order created", description: "A new order is placed", icon: ShoppingCart },
  "stock-moved": { label: "Stock moved", description: "Stock is transferred or moved", icon: Truck },
};

export interface FieldDef {
  key: string;
  label: string;
  type: "number" | "text";
}

/** Fields each Kafka event actually carries (plus values the engine derives, e.g. deltaQuantity) */
export const TRIGGER_FIELDS: Record<WorkflowTrigger, FieldDef[]> = {
  "inventory-updated": [
    { key: "quantity", label: "Quantity", type: "number" },
    { key: "deltaQuantity", label: "Change in quantity", type: "number" },
    { key: "availableQuantity", label: "Available quantity", type: "number" },
    { key: "reorderLevel", label: "Reorder level", type: "number" },
    { key: "maxStockLevel", label: "Max stock level", type: "number" },
    { key: "unitPrice", label: "Unit price", type: "number" },
    { key: "category", label: "Category", type: "text" },
    { key: "sku", label: "SKU", type: "text" },
    { key: "productName", label: "Product name", type: "text" },
  ],
  "low-stock-alert": [
    { key: "quantity", label: "Quantity", type: "number" },
    { key: "reorderLevel", label: "Reorder level", type: "number" },
    { key: "suggestedQty", label: "Suggested reorder qty", type: "number" },
    { key: "sku", label: "SKU", type: "text" },
  ],
  "order-created": [
    { key: "amount", label: "Order amount", type: "number" },
    { key: "itemCount", label: "Line items", type: "number" },
    { key: "totalQuantity", label: "Total units", type: "number" },
    { key: "status", label: "Status", type: "text" },
    { key: "currency", label: "Currency", type: "text" },
  ],
  "stock-moved": [
    { key: "quantity", label: "Quantity moved", type: "number" },
    { key: "sku", label: "SKU", type: "text" },
    { key: "fromLocation", label: "From location", type: "text" },
    { key: "toLocation", label: "To location", type: "text" },
    { key: "performedBy", label: "Performed by", type: "text" },
  ],
};

/** Scope filters that make sense for each trigger (implicit "equals" checks) */
export const TRIGGER_SCOPES: Record<WorkflowTrigger, Array<"warehouseId" | "category" | "sku">> = {
  "inventory-updated": ["warehouseId", "category", "sku"],
  "low-stock-alert": ["warehouseId", "sku"],
  "order-created": ["warehouseId"],
  "stock-moved": ["warehouseId", "sku"],
};

export const OPERATORS: Record<ConditionOperator, string> = {
  EQUALS: "is",
  NOT_EQUALS: "is not",
  GREATER_THAN: "is greater than",
  LESS_THAN: "is less than",
  CONTAINS: "contains",
};

export const operatorsFor = (type: FieldDef["type"]): ConditionOperator[] =>
  type === "number" ? ["EQUALS", "NOT_EQUALS", "GREATER_THAN", "LESS_THAN"] : ["EQUALS", "NOT_EQUALS", "CONTAINS"];

export const ACTIONS: Record<WorkflowActionType, {
  label: string;
  description: string;
  icon: LucideIcon;
  defaults: Record<string, string | number>;
}> = {
  CREATE_ALERT: {
    label: "Create alert",
    description: "Raise an alert on the tenant's Alerts page",
    icon: AlertOctagon,
    defaults: { severity: "WARNING", title: "Workflow matched for {sku}", message: "" },
  },
  SEND_EMAIL: {
    label: "Send email",
    description: "Email a person or team",
    icon: Mail,
    defaults: { recipient: "", subject: "Workflow alert: {sku}" },
  },
  CREATE_REORDER_SUGGESTION: {
    label: "Suggest reorder",
    description: "Publish a reorder suggestion, optionally boosted",
    icon: Package,
    defaults: { increasePercentage: 20 },
  },
  CREATE_TRANSFER_SUGGESTION: {
    label: "Suggest transfer",
    description: "Suggest moving stock to another warehouse",
    icon: ArrowLeftRight,
    defaults: { quantity: 50, toWarehouseId: "" },
  },
};

export const SAMPLE_PAYLOADS: Record<WorkflowTrigger, Record<string, unknown>> = {
  "inventory-updated": {
    sku: "SKU-1001", productName: "Wireless Scanner", category: "ELECTRONICS", warehouseId: "1",
    quantity: 12, deltaQuantity: -18, availableQuantity: 10, reorderLevel: 15, maxStockLevel: 200, unitPrice: 650,
  },
  "low-stock-alert": { sku: "SKU-1001", warehouseId: "1", quantity: 8, reorderLevel: 15, suggestedQty: 192 },
  "order-created": { orderNumber: "ORD-2041", amount: 125000, currency: "INR", status: "PENDING", itemCount: 3, totalQuantity: 40, warehouseId: "1" },
  "stock-moved": { sku: "SKU-1001", warehouseId: 1, quantity: 120, fromLocation: "A-01", toLocation: "B-07", performedBy: "ops@acme.com" },
};

export interface WorkflowTemplate {
  title: string;
  summary: string;
  input: WorkflowInput;
}

/** Starting points based on the examples in agent.md */
export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    title: "High-value shrinkage watcher",
    summary: "Critical alert when an item over ₹500 drops by more than 5 units at once.",
    input: {
      name: "High-value shrinkage watcher",
      description: "Flags large inventory drops for expensive items.",
      trigger: "inventory-updated",
      conditions: [
        { field: "deltaQuantity", operator: "LESS_THAN", value: -5 },
        { field: "unitPrice", operator: "GREATER_THAN", value: 500 },
      ],
      actions: [{
        type: "CREATE_ALERT",
        parameters: { severity: "CRITICAL", title: "High-value stock drop: {sku}", message: "{sku} changed by {deltaQuantity} units" },
      }],
      priority: 9,
    },
  },
  {
    title: "Seasonal reorder booster",
    summary: "Boost reorder suggestions by 40% when festive stock runs low.",
    input: {
      name: "Seasonal reorder booster",
      description: "Orders extra stock for seasonal categories.",
      trigger: "inventory-updated",
      scope: { category: "FESTIVE" },
      conditions: [{ field: "quantity", operator: "LESS_THAN", value: 20 }],
      actions: [{ type: "CREATE_REORDER_SUGGESTION", parameters: { increasePercentage: 40 } }],
      priority: 6,
    },
  },
  {
    title: "Large order heads-up",
    summary: "Email the ops team when an order over ₹1,00,000 comes in.",
    input: {
      name: "Large order heads-up",
      description: "Lets operations prepare for big orders.",
      trigger: "order-created",
      conditions: [{ field: "amount", operator: "GREATER_THAN", value: 100000 }],
      actions: [
        { type: "SEND_EMAIL", parameters: { recipient: "", subject: "Large order {orderNumber}" } },
        { type: "CREATE_ALERT", parameters: { severity: "INFO", title: "Large order {orderNumber}", message: "Order amount {amount}" } },
      ],
      priority: 5,
    },
  },
];

export const STATUS_STYLES: Record<RunStatus, string> = {
  SUCCESS: "bg-success/10 text-success border-success/20",
  FAILED: "bg-destructive/10 text-destructive border-destructive/20",
  SKIPPED: "bg-muted text-muted-foreground border-border",
};

/** The services send LocalDateTime in UTC without an offset */
export const parseServerDate = (value: string): Date =>
  new Date(/(Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`);

export const timeAgo = (value: string | null | undefined): string =>
  value ? formatDistanceToNow(parseServerDate(value), { addSuffix: true }) : "Never";

export const prettyKey = (key: string): string =>
  key.replace(/[-_]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^\w/, (c) => c.toUpperCase());

export const fieldLabel = (trigger: WorkflowTrigger, key: string): string =>
  TRIGGER_FIELDS[trigger]?.find((f) => f.key === key)?.label ?? prettyKey(key);
