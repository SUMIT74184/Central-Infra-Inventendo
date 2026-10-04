# InventoryOS — Automation Agents Design Document

> **Status:** Implemented (Demand Forecaster still planned) — managed from the admin panel at `/admin/agents`  
> **Last Updated:** October 2026  
> **Principle:** All agents run as `@Scheduled` beans or `@KafkaListener` components inside existing microservices. **No external LLM API key is required.** They are deterministic, rule-based automation routines.

---

## Architecture Overview

```mermaid
graph TB
    subgraph Inventory["Inventory Service (Microservice1)"]
        RA[Reorder Agent]
    end

    subgraph Warehouse["Warehouse Service (WareHousemcs)"]
        WO[Warehouse Optimizer]
    end

    subgraph Order["Order Service (OrderSvc)"]
        OR[Order Router]
    end

    subgraph Movement["Movement Service (MovementMcs)"]
        STA[Stock Transfer Agent]
    end

    subgraph Alert["Alert Service (AlertSvc)"]
        AD[Anomaly Detector]
    end

    subgraph Python["Python Sidecar (Planned)"]
        DF[Demand Forecaster]
    end

    subgraph Kafka["Kafka Event Bus"]
        T1[inventory-updated]
        T2[order-created]
        T3[low-stock-alert]
        T4[stock-moved]
        T5[warehouse-events]
    end

    RA -- "reads low stock" --> T3
    RA -- "publishes" --> T2
    OR -- "listens" --> T2
    OR -- "publishes" --> T5
    AD -- "listens" --> T1
    AD -- "creates alerts" --> Alert
    STA -- "publishes" --> T4
    WO -- "listens" --> T4
    WO -- "publishes" --> T5
    DF -. "reads order history" .-> Order
```

---

## Agent Summary

| # | Agent | Host Service | Trigger | Frequency |
|---|-------|-------------|---------|-----------|
| 1 | **Reorder Agent** | `Microservice1` (Inventory) | `@Scheduled` | Every 15 minutes |
| 2 | **Demand Forecaster** | Python sidecar | External cron | Weekly (Sunday 3 AM) |
| 3 | **Warehouse Optimizer** | `WareHousemcs` | `@Scheduled` | Daily at 2:00 AM |
| 4 | **Order Router** | `OrderSvc` | `@KafkaListener` on `order-created` | Real-time (event-driven) |
| 5 | **Stock Transfer Agent** | `MovementMcs` | `@Scheduled` | Daily at midnight |
| 6 | **Anomaly Detector** | `AlertSvc` | `@KafkaListener` on `inventory-updated` | Real-time (event-driven) |

---

## 1. Reorder Agent

### Purpose
Automatically detects SKUs that have fallen below their `reorderLevel` and generates purchase-order suggestions or triggers alerts. Prevents stockouts without manual monitoring.

### Host Service
`Microservice1` (Inventory Service) — has direct access to `InventoryRepository`.

### Trigger
`@Scheduled(fixedRate = 900_000)` — runs every **15 minutes**.

### Algorithm
```
FOR each tenant:
    items = inventoryRepository.findLowStockItemsByTenantId(tenantId)
    FOR each item WHERE availableQuantity <= reorderLevel:
        reorderQty = maxStockLevel - quantity
        IF reorderQty > 0:
            publish "low-stock-alert" event to Kafka
            log "Reorder suggestion: SKU={sku}, qty={reorderQty}"
```

### Kafka Topics
| Direction | Topic | Payload |
|-----------|-------|---------|
| **Produces** | `low-stock-alert` | `{ sku, tenantId, warehouseId, quantity, reorderLevel, suggestedQty }` |

### Data Dependencies
| Field | Source |
|-------|--------|
| `quantity` | `Inventory.quantity` |
| `reorderLevel` | `Inventory.reorderLevel` |
| `maxStockLevel` | `Inventory.maxStockLevel` |
| `availableQuantity` | `quantity - reservedQuantity` |

### Implementation File
```
services/Microservice1/src/main/java/com/example/microservice1/Agent/ReorderAgent.java
```

### Configuration
```yaml
agent.reorder.enabled: true
agent.reorder.interval-ms: 900000    # 15 minutes
agent.reorder.min-reorder-qty: 10    # ignore if suggestion < 10 units
```

---

## 2. Demand Forecaster

### Purpose
Analyzes historical order data to predict future demand per SKU. Outputs a forecast table that other agents (Reorder Agent, Warehouse Optimizer) can reference when making decisions.

### Host Service
**Python sidecar** (planned) — a lightweight Flask/FastAPI service that reads from the `order_db` (MySQL, read-only replica) and writes forecast results back to Redis or a `forecast` table.

### Trigger
External cron job or Kubernetes CronJob — runs **weekly on Sunday at 3:00 AM**.

### Algorithm
```python
# Simple moving average over last 4 weeks
for each sku:
    weekly_orders = query("SELECT week, SUM(quantity) FROM order_items 
                           WHERE sku = ? GROUP BY week 
                           ORDER BY week DESC LIMIT 4")
    forecast = mean(weekly_orders)
    safety_stock = std(weekly_orders) * 1.65  # 95% service level
    write_to_redis(f"forecast:{sku}", {
        "predicted_weekly_demand": forecast,
        "safety_stock": safety_stock,
        "updated_at": now()
    })
```

### Data Dependencies
| Data | Source | Access |
|------|--------|--------|
| Order history | `order_db.order_items` | Read-only SQL query |
| Output storage | Redis key `forecast:{sku}` | Write |

### Integration Points
- **Reorder Agent** reads `forecast:{sku}` from Redis to adjust `suggestedQty` based on predicted demand.
- **Warehouse Optimizer** reads forecasts to pre-position stock closer to demand centers.

### Implementation File (Planned)
```
services/demand-forecaster/
├── Dockerfile
├── requirements.txt
├── app.py
└── forecast/
    ├── model.py
    └── scheduler.py
```

---

## 3. Warehouse Optimizer

### Purpose
Balances utilization across warehouses by identifying over-utilized and under-utilized facilities and suggesting inter-warehouse stock transfers. Runs during off-peak hours to minimize operational impact.

### Host Service
`WareHousemcs` — has direct access to `WarehouseRepository` and publishes to `warehouse-events`.

### Trigger
`@Scheduled(cron = "0 0 2 * * *")` — runs **daily at 2:00 AM**.

### Algorithm
```
warehouses = warehouseRepository.findByTenantIdAndActive(tenantId, true)
avgUtilization = mean(warehouses.currentUtilization / warehouses.capacity)

FOR each warehouse:
    utilizationPct = currentUtilization / capacity
    IF utilizationPct > 0.90:                          # Over-utilized
        mark as SOURCE for outbound transfer
    ELSE IF utilizationPct < 0.30:                     # Under-utilized  
        mark as DESTINATION for inbound transfer

FOR each (source, destination) pair:
    transferQty = min(source.excess, destination.available)
    publish "warehouse-transfer-suggestion" event
    log "Suggest transfer: {transferQty} units from {source} → {destination}"
```

### Kafka Topics
| Direction | Topic | Payload |
|-----------|-------|---------|
| **Produces** | `warehouse-events` | `{ eventType: "OPTIMIZATION_SUGGESTION", source, destination, suggestedQty }` |
| **Listens** | `stock-moved` | Updates utilization when transfers complete |

### Thresholds (Configurable)
```yaml
agent.warehouse-optimizer.enabled: true
agent.warehouse-optimizer.over-utilized-pct: 0.90
agent.warehouse-optimizer.under-utilized-pct: 0.30
agent.warehouse-optimizer.min-transfer-qty: 50
```

### Implementation File
```
services/WareHousemcs/src/main/java/org/example/warehousemcs/Agent/WarehouseOptimizerAgent.java
```

---

## 4. Order Router

### Purpose
When a new order is created, this agent selects the optimal warehouse to fulfill it based on proximity, stock availability, and current utilization. Publishes a `warehouse-assigned` event so downstream services (Movement, Billing) can proceed.

### Host Service
`OrderSvc` — already has `InventoryClient` (Feign) and `OrderEventProducer` (Kafka).

### Trigger
`@KafkaListener(topics = "order-created", groupId = "order-router-agent")` — **real-time, event-driven**.

### Algorithm
```
ON order-created event:
    order = parse(event)
    candidateWarehouses = warehouseClient.getAvailableWarehouses(tenantId)

    FOR each item in order.items:
        FOR each warehouse in candidateWarehouses:
            score(warehouse) = {
                hasStock:    inventoryClient.checkAvailability(sku, qty, warehouseId) ? 100 : 0
                utilization: (1 - warehouse.currentUtilization / warehouse.capacity) * 50
                proximity:   0  # placeholder for geo-scoring (future)
            }

    bestWarehouse = candidateWarehouses.maxBy(totalScore)
    
    IF bestWarehouse != null:
        publish "warehouse-assigned" event { orderId, warehouseId, warehouseCode }
        update order.warehouseId = bestWarehouse.id
    ELSE:
        publish "order-routing-failed" alert
```

### Kafka Topics
| Direction | Topic | Payload |
|-----------|-------|---------|
| **Listens** | `order-created` | `{ orderId, orderNumber, tenantId, items[] }` |
| **Produces** | `warehouse-assigned` | `{ orderId, warehouseId, warehouseCode, assignedAt }` |

### Feign Clients Required
| Client | Endpoint | Purpose |
|--------|----------|---------|
| `WarehouseClient` | `GET /api/v1/warehouses/available` | List warehouses with spare capacity |
| `InventoryClient` | `GET /api/v1/inventory/{sku}/availability` | Check if SKU is in stock at a warehouse |

### Implementation File
```
services/OrderSvc/src/main/java/org/example/Agent/OrderRouterAgent.java
```

---

## 5. Stock Transfer Agent

### Purpose
Scans all warehouses at midnight and generates automated `TRANSFER` movements for SKUs that are overstocked in one warehouse and understocked in another within the same tenant.

### Host Service
`MovementMcs` — has direct access to `MovementRepository` and `KafkaEventProducer`.

### Trigger
`@Scheduled(cron = "0 0 0 * * *")` — runs **daily at midnight**.

### Algorithm
```
FOR each tenant:
    inventoryByWarehouse = inventoryClient.getAllGroupedByWarehouse(tenantId)
    
    FOR each sku:
        overStocked  = warehouses WHERE item.quantity > (item.maxStockLevel * 0.85)
        underStocked = warehouses WHERE item.quantity < item.reorderLevel

        FOR each (source ∈ overStocked, dest ∈ underStocked):
            transferQty = min(
                source.quantity - source.reorderLevel,    # don't drain below reorder
                dest.maxStockLevel - dest.quantity         # don't exceed max
            )
            IF transferQty >= minTransferQty:
                create Movement {
                    movementType: TRANSFER,
                    productId: item.productId,
                    warehouseId: source.warehouseId,
                    fromLocation: source.warehouseCode,
                    toLocation: dest.warehouseCode,
                    quantity: transferQty,
                    reason: "AUTO_REBALANCE",
                    performedBy: "STOCK_TRANSFER_AGENT"
                }
                publish "stock-moved" event
```

### Kafka Topics
| Direction | Topic | Payload |
|-----------|-------|---------|
| **Produces** | `stock-moved` | `{ sku, fromWarehouse, toWarehouse, quantity, movementType: TRANSFER }` |
| **Produces** | `warehouse-transfer` | `{ transferId, sourceWarehouseId, destWarehouseId, items[] }` |

### Configuration
```yaml
agent.stock-transfer.enabled: true
agent.stock-transfer.min-transfer-qty: 20
agent.stock-transfer.overstock-threshold: 0.85   # 85% of maxStockLevel
```

### Implementation File
```
services/MovementMcs/src/main/java/org/app/movementmcs/Agent/StockTransferAgent.java
```

---

## 6. Anomaly Detector

### Purpose
Monitors real-time `inventory-updated` events and flags unusual patterns such as sudden large quantity drops, negative stock, or abnormally high update frequency. Creates alerts visible on the dashboard.

### Host Service
`AlertSvc` — has direct access to `AlertService.createAlert()` and `AlertEventProducer`.

### Trigger
`@KafkaListener(topics = "inventory-updated", groupId = "anomaly-detector-agent")` — **real-time, event-driven**.

### Algorithm
```
ON inventory-updated event:
    current = event.quantity
    previous = redis.get("inventory-snapshot:{sku}")   # cached last-known value

    IF previous != null:
        delta = current - previous
        deltaPct = abs(delta) / max(previous, 1) * 100

        IF deltaPct > 50 AND abs(delta) > 100:
            createAlert {
                alertType: MOVEMENT_ANOMALY,
                severity: HIGH,
                title: "Unusual inventory change detected",
                message: "SKU {sku} changed by {delta} units ({deltaPct}%)",
                sourceService: "ANOMALY_DETECTOR",
                sourceId: sku
            }

        IF current < 0:
            createAlert {
                alertType: SYSTEM_ERROR,
                severity: CRITICAL,
                title: "Negative stock detected",
                message: "SKU {sku} has negative quantity: {current}",
                sourceService: "ANOMALY_DETECTOR"
            }

    # Update snapshot for next comparison
    redis.set("inventory-snapshot:{sku}", current, TTL = 7 days)
```

### Kafka Topics
| Direction | Topic | Payload |
|-----------|-------|---------|
| **Listens** | `inventory-updated` | Full `Inventory` entity (sku, quantity, tenantId, ...) |
| **Produces** | `alert-notification` | Via existing `AlertEventProducer.sendNotification()` |

### Detection Rules (Configurable)
| Rule | Default | Description |
|------|---------|-------------|
| `large-change-pct` | 50% | Flag if single update changes stock by > 50% |
| `large-change-abs` | 100 units | Combined with pct to avoid false positives on small items |
| `negative-stock` | Always | Any SKU going below 0 is always flagged as CRITICAL |
| `high-frequency` | 10/min | Flag if same SKU is updated > 10 times in 1 minute |

### Implementation File
```
services/AlertSvc/src/main/java/com/app/alertsvc/Agent/AnomalyDetectorAgent.java
```

---

## Kafka Topic Map (Complete)

This table shows the existing topics and how agents integrate with them:

```mermaid
graph LR
    subgraph Existing Topics
        IC[inventory-created]
        IU[inventory-updated]
        IR[inventory-reserved]
        IL[inventory-released]
        LSA[low-stock-alert]
        OC[order-created]
        OX[order-cancelled]
        WA[warehouse-assigned]
        WE[warehouse-events]
        SM[stock-moved]
        PC[payment-completed]
        PF[payment-failed]
    end

    subgraph Agents
        RA2[Reorder Agent]
        OR2[Order Router]
        AD2[Anomaly Detector]
        STA2[Stock Transfer Agent]
        WO2[Warehouse Optimizer]
    end

    RA2 -.->|reads| LSA
    OR2 -->|listens| OC
    OR2 -->|produces| WA
    AD2 -->|listens| IU
    STA2 -->|produces| SM
    WO2 -->|listens| SM
    WO2 -->|produces| WE
```

---

## Implementation Priority

| Phase | Agent | Complexity | Business Impact | Notes | Status |
|-------|-------|-----------|-----------------|-------|--------|
| **Phase 1** | Reorder Agent | Low | High | Already have `findLowStockItems` — just needs a scheduler wrapper | **Completed** |
| **Phase 1** | Anomaly Detector | Medium | High | Kafka consumer already exists in AlertSvc — add detection rules | **Completed** |
| **Phase 2** | Order Router | Medium | High | Needs Feign client to Warehouse service from OrderSvc | **Completed** |
| **Phase 2** | Stock Transfer Agent | Medium | Medium | Needs cross-service inventory visibility | **Completed** |
| **Phase 3** | Warehouse Optimizer | Medium | Medium | Depends on Phase 2 transfer infrastructure | **Completed** |
| **Phase 4** | Demand Forecaster | High | Medium | Separate Python service, ML model training | Planned |

---

## Shared Configuration Pattern

All agents follow a consistent configuration pattern in `application.yml`:

```yaml
agent:
  reorder:
    enabled: true
    interval-ms: 900000
  warehouse-optimizer:
    enabled: true
    cron: "0 0 2 * * *"
  stock-transfer:
    enabled: true
    cron: "0 0 0 * * *"
    min-transfer-qty: 20
  anomaly-detector:
    enabled: true
    large-change-pct: 50
    large-change-abs: 100
```

Each agent checks its `enabled` flag at startup. In development or staging, agents can be disabled to avoid noise.

---

## Testing Strategy

| Agent | Test Approach |
|-------|--------------|
| Reorder Agent | Seed inventory with `quantity < reorderLevel`, assert `low-stock-alert` Kafka event is published |
| Anomaly Detector | Publish a crafted `inventory-updated` event with a 90% drop, assert an `Alert` entity is created with severity HIGH |
| Order Router | Publish `order-created` event, mock 3 warehouses with varying utilization, assert the lowest-utilization warehouse is selected |
| Stock Transfer | Seed warehouse A at 95% capacity and warehouse B at 20%, assert a TRANSFER movement is generated |
| Warehouse Optimizer | Similar to Stock Transfer but at warehouse-level utilization metrics |
| Demand Forecaster | Unit test the moving-average calculation against known order data |

---

# Part II: Custom Automation Agents (Workflow Automations)

> **Implemented** in `AlertSvc` (`engine/`, `controllers/AgentController.java`) and exposed through the gateway at `/api/v1/agents/**`. Smart Automation runs are reported on the `agent-run-reports` topic; pause flags live in the Redis set `agent:paused:{agentKey}` (orgIds); on-demand runs are sent on `agent-commands`. Tier enforcement (§6) is not implemented yet.

## 1. Product Concept & Naming Standard

To provide a clear distinction for enterprise buyers and administrators between native capabilities and user-defined automations, we define a three-tiered conceptual system:

| Feature Category | Production Naming | Target Audience | Primary Function |
|---|---|---|---|
| **Core Built-ins** | **Smart Automations** | Operations Managers | Out-of-the-box, optimized, battle-tested algorithms (e.g. Demand Forecaster, Reorder Agent) configured with thresholds. |
| **Custom Automations** | **Workflow Automations** | System Administrators | Declarative "If-This-Then-That" (IFTTT) rule builder letting tenants orchestrate custom operational logic without writing code. |
| **Natural Language Layer** | **AI Operations Assistant** | Executives & Operators | Optional LLM-powered layer that converts plain-text prompts (e.g., *"If stock of high-value electronics drops below 5 units, let me know by email immediately"*) into declarative JSON definitions. |

---

## 2. Execution Engine Architecture

Custom Workflow Automations run on an **Event-Driven Declarative Execution Engine**. This engine is decoupled from native microservice logic, listening to standard Kafka topics, matching events against active tenant rules, evaluating conditions in a secure sandbox, and executing system actions.

```mermaid
sequenceDiagram
    autonumber
    participant Kafka as Kafka Event Bus
    participant RE as Rule Engine (AlertSvc / CustomSvc)
    participant DB as Postgres DB (alert_db)
    participant Redis as Redis Cache
    participant Executor as Action Executor
    participant Target as Target Microservice

    Kafka->>RE: Event Published (e.g. inventory-updated)
    RE->>Redis: Query Active Rules for Tenant & Trigger
    alt Cache Miss
        RE->>DB: Query rules WHERE tenantId=? AND trigger=? AND enabled=true
        DB-->>RE: Return Rule List
        RE->>Redis: Cache Rule List (TTL = 1 hour)
    else Cache Hit
        Redis-->>RE: Return Cached Rule List
    end

    loop For Each Rule
        RE->>RE: Parse Condition JSON
        RE->>RE: Evaluate Conditions against Event Fields
        alt Conditions Match (True)
            RE->>Executor: Dispatch Action (Action JSON, Event Context)
            Executor->>Target: Execute Action (Create Alert / Suggest Transfer / Send Email)
            Executor->>DB: Log Execution Run (Success / Failure Status)
        else Conditions Mismatch (False)
            RE->>RE: Ignore Event & Continue
        end
    end
```

---

## 3. Custom Agent JSON Schema Blueprint

Arbitrary code execution (running tenant-uploaded Java or Python code) is an operational and security hazard. Instead, workflows are stored as declarative **JSON Rule Definitions**.

### JSON Schema Specification
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "WorkflowAutomation",
  "type": "object",
  "properties": {
    "name": { "type": "string", "maxLength": 100 },
    "description": { "type": "string", "maxLength": 255 },
    "trigger": { 
      "type": "string", 
      "enum": ["inventory-updated", "order-created", "low-stock-alert", "stock-moved"] 
    },
    "conditions": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "field": { "type": "string" },
          "operator": { 
            "type": "string", 
            "enum": ["EQUALS", "GREATER_THAN", "LESS_THAN", "CONTAINS"] 
          },
          "value": { "type": ["string", "number", "boolean"] }
        },
        "required": ["field", "operator", "value"]
      }
    },
    "actions": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "type": { 
            "type": "string", 
            "enum": ["CREATE_ALERT", "SEND_EMAIL", "CREATE_TRANSFER_SUGGESTION", "CREATE_REORDER_SUGGESTION"] 
          },
          "parameters": {
            "type": "object",
            "additionalProperties": { "type": ["string", "number", "boolean"] }
          }
        },
        "required": ["type"]
      }
    },
    "scope": {
      "type": "object",
      "properties": {
        "warehouseId": { "type": "string" },
        "category": { "type": "string" },
        "sku": { "type": "string" }
      }
    },
    "priority": { "type": "integer", "minimum": 1, "maximum": 10 }
  },
  "required": ["name", "trigger", "conditions", "actions"]
}
```

### Production Example: High-Value SKU Safety Check
If a high-value SKU's quantity changes by more than 5 units in the Electronics warehouse, trigger an alert and log a transfer suggestion.
```json
{
  "name": "Electronics High-Value Movement Watcher",
  "description": "Flags large inventory drops for expensive electronics components.",
  "trigger": "inventory-updated",
  "scope": {
    "warehouseId": "WH-001",
    "category": "ELECTRONICS"
  },
  "conditions": [
    {
      "field": "deltaQuantity",
      "operator": "LESS_THAN",
      "value": -5
    },
    {
      "field": "unitPrice",
      "operator": "GREATER_THAN",
      "value": 500
    }
  ],
  "actions": [
    {
      "type": "CREATE_ALERT",
      "parameters": {
        "severity": "CRITICAL",
        "title": "High-Value Inventory Shrinkage",
        "message": "Potential stock diversion detected on high-value electronic component."
      }
    },
    {
      "type": "SEND_EMAIL",
      "parameters": {
        "recipient": "security-officer@electronics-wh.com",
        "subject": "SECURE-ALERT: SKU Inventory Delta Warning"
      }
    }
  ],
  "priority": 10
}
```

---

## 4. Database Schema Design (PostgreSQL)

To implement this on our PostgreSQL architecture, we store the rule configurations, conditional rules, and historical audit execution trails in the `alert_db`.

```sql
-- Represents a custom tenant workflow automation agent
CREATE TABLE workflow_agents (
    id BIGSERIAL PRIMARY KEY,
    tenant_id VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(255),
    trigger_type VARCHAR(50) NOT NULL, -- e.g., inventory-updated, order-created
    scope_json JSONB,                   -- optional restrictions e.g. { "warehouseId": "WH-1" }
    priority INT DEFAULT 5,
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Separate conditions block to allow fast relational filters or indexing
CREATE TABLE workflow_conditions (
    id BIGSERIAL PRIMARY KEY,
    workflow_id BIGINT REFERENCES workflow_agents(id) ON DELETE CASCADE,
    field_name VARCHAR(100) NOT NULL,
    operator VARCHAR(20) NOT NULL,     -- EQUALS, GREATER_THAN, LESS_THAN, CONTAINS
    expected_value VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Actions associated with the workflow
CREATE TABLE workflow_actions (
    id BIGSERIAL PRIMARY KEY,
    workflow_id BIGINT REFERENCES workflow_agents(id) ON DELETE CASCADE,
    action_type VARCHAR(50) NOT NULL,  -- CREATE_ALERT, SEND_EMAIL, etc.
    parameters_json JSONB NOT NULL,    -- Action-specific inputs (e.g. email, template name)
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Full audit log of all rule evaluations and trigger events
CREATE TABLE workflow_runs (
    id BIGSERIAL PRIMARY KEY,
    workflow_id BIGINT REFERENCES workflow_agents(id) ON DELETE CASCADE,
    tenant_id VARCHAR(50) NOT NULL,
    event_id VARCHAR(100) NOT NULL,
    matched BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(20) NOT NULL,       -- SUCCESS, FAILED, SKIPPED
    error_message TEXT,
    execution_duration_ms INT,
    executed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_workflow_trigger ON workflow_agents(tenant_id, trigger_type, enabled);
CREATE INDEX idx_workflow_runs_history ON workflow_runs(tenant_id, workflow_id, executed_at DESC);
```

---

## 5. Backend Implementation Blueprint (Spring Boot)

Below is the structured Java codebase model to process events against declarative tenant rules inside the `AlertSvc` microservice.

### A. Event Context Model (`WorkflowTriggerEvent.java`)
```java
package com.app.alertsvc.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowTriggerEvent {
    private String eventId;
    private String tenantId;
    private String triggerType; // e.g., "inventory-updated"
    private Map<String, Object> payload; // Dynamic key-values from the event (e.g. sku, quantity, delta)
}
```

### B. Condition Evaluator Sandbox (`ConditionEvaluator.java`)
```java
package com.app.alertsvc.engine;

import com.app.alertsvc.entity.WorkflowCondition;
import org.springframework.stereotype.Component;
import java.util.List;
import java.util.Map;

@Component
public class ConditionEvaluator {

    public boolean evaluate(List<WorkflowCondition> conditions, Map<String, Object> payload) {
        if (conditions == null || conditions.isEmpty()) {
            return true; 
        }

        for (WorkflowCondition cond : conditions) {
            String field = cond.getFieldName();
            if (!payload.containsKey(field)) {
                return false; // Payload is missing the required field
            }

            Object actualVal = payload.get(field);
            String expectedStr = cond.getExpectedValue();
            String operator = cond.getOperator();

            if (!evaluateSingleCondition(actualVal, operator, expectedStr)) {
                return false; // Short-circuit if any condition fails
            }
        }
        return true;
    }

    private boolean evaluateSingleCondition(Object actual, String operator, String expected) {
        if (actual == null) return false;

        if (actual instanceof Number) {
            double actualNum = ((Number) actual).doubleValue();
            double expectedNum = Double.parseDouble(expected);

            switch (operator.toUpperCase()) {
                case "EQUALS": return actualNum == expectedNum;
                case "GREATER_THAN": return actualNum > expectedNum;
                case "LESS_THAN": return actualNum < expectedNum;
                default: return false;
            }
        } else {
            String actualStr = actual.toString();
            switch (operator.toUpperCase()) {
                case "EQUALS": return actualStr.equalsIgnoreCase(expected);
                case "CONTAINS": return actualStr.toLowerCase().contains(expected.toLowerCase());
                default: return false;
            }
        }
    }
}
```

### C. Action Executor Dispatcher (`ActionExecutor.java`)
```java
package com.app.alertsvc.engine;

import com.app.alertsvc.entity.WorkflowAction;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import java.util.Map;

@Slf4j
@Component
@RequiredArgsConstructor
public class ActionExecutor {

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectMapper objectMapper;

    public void execute(WorkflowAction action, String tenantId, Map<String, Object> context) {
        try {
            Map<String, Object> params = objectMapper.readValue(
                action.getParametersJson(), 
                new TypeReference<Map<String, Object>>() {}
            );

            log.info("Executing action {} for tenant {}", action.getActionType(), tenantId);

            switch (action.getActionType().toUpperCase()) {
                case "CREATE_ALERT":
                    triggerSystemAlert(tenantId, params, context);
                    break;
                case "SEND_EMAIL":
                    sendNotificationEmail(tenantId, params, context);
                    break;
                case "CREATE_TRANSFER_SUGGESTION":
                    publishTransferSuggestion(tenantId, params, context);
                    break;
                case "CREATE_REORDER_SUGGESTION":
                    publishReorderSuggestion(tenantId, params, context);
                    break;
                default:
                    log.warn("Unknown action type: {}", action.getActionType());
            }
        } catch (Exception e) {
            log.error("Failed to execute action of type {}: {}", action.getActionType(), e.getMessage());
            throw new RuntimeException("Action execution error", e);
        }
    }

    private void triggerSystemAlert(String tenantId, Map<String, Object> params, Map<String, Object> ctx) {
        Map<String, Object> alertPayload = Map.of(
            "tenantId", tenantId,
            "alertType", "CUSTOM_WORKFLOW",
            "severity", params.getOrDefault("severity", "WARNING"),
            "title", params.getOrDefault("title", "Workflow Triggered"),
            "message", params.getOrDefault("message", "Custom rule criteria met: " + ctx.toString())
        );
        kafkaTemplate.send("alert-notification", tenantId, alertPayload);
    }

    private void sendNotificationEmail(String tenantId, Map<String, Object> params, Map<String, Object> ctx) {
        // Publishes email notification event for specialized notification microservices
        Map<String, Object> emailPayload = Map.of(
            "tenantId", tenantId,
            "recipient", params.get("recipient"),
            "subject", params.get("subject"),
            "body", "Automated alert triggered by your Custom Agents. Variables:\n" + ctx.toString()
        );
        kafkaTemplate.send("email-notifications", tenantId, emailPayload);
    }

    private void publishTransferSuggestion(String tenantId, Map<String, Object> params, Map<String, Object> ctx) {
        Map<String, Object> suggestion = Map.of(
            "tenantId", tenantId,
            "sku", ctx.get("sku"),
            "fromWarehouseId", ctx.get("warehouseId"),
            "quantity", params.getOrDefault("quantity", 50),
            "reason", "Custom rule triggered transfer suggestion"
        );
        kafkaTemplate.send("warehouse-events", tenantId, suggestion);
    }

    private void publishReorderSuggestion(String tenantId, Map<String, Object> params, Map<String, Object> ctx) {
        Map<String, Object> suggestion = Map.of(
            "tenantId", tenantId,
            "sku", ctx.get("sku"),
            "suggestedQty", params.getOrDefault("suggestedQty", 100),
            "reason", "Custom rule triggered reorder suggestion"
        );
        kafkaTemplate.send("low-stock-alert", tenantId, suggestion);
    }
}
```

### D. Core Orchestrator Engine (`RuleEngineService.java`)
```java
package com.app.alertsvc.engine;

import com.app.alertsvc.dto.WorkflowTriggerEvent;
import com.app.alertsvc.entity.WorkflowAgent;
import com.app.alertsvc.entity.WorkflowRun;
import com.app.alertsvc.repositories.WorkflowAgentRepository;
import com.app.alertsvc.repositories.WorkflowRunRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class RuleEngineService {

    private final WorkflowAgentRepository agentRepository;
    private final WorkflowRunRepository runRepository;
    private final ConditionEvaluator conditionEvaluator;
    private final ActionExecutor actionExecutor;

    public void processEvent(WorkflowTriggerEvent event) {
        long startTime = System.currentTimeMillis();
        
        // 1. Fetch active rules for the given tenant and trigger type
        List<WorkflowAgent> activeRules = agentRepository.findByTenantIdAndTriggerTypeAndEnabled(
            event.getTenantId(), 
            event.getTriggerType(), 
            true
        );

        if (activeRules.isEmpty()) {
            return; // Quick exit
        }

        log.debug("Processing {} rules for tenant {} on event {}", 
            activeRules.size(), event.getTenantId(), event.getTriggerType());

        for (WorkflowAgent rule : activeRules) {
            WorkflowRun run = new WorkflowRun();
            run.setWorkflowId(rule.getId());
            run.setTenantId(event.getTenantId());
            run.setEventId(event.getEventId());
            run.setExecutedAt(LocalDateTime.now());

            try {
                // 2. Evaluate scope & dynamic conditions
                boolean matches = conditionEvaluator.evaluate(rule.getConditions(), event.getPayload());
                run.setMatched(matches);

                if (matches) {
                    // 3. Execute all actions defined on the matched workflow
                    rule.getActions().forEach(action -> 
                        actionExecutor.execute(action, event.getTenantId(), event.getPayload())
                    );
                    run.setStatus("SUCCESS");
                } else {
                    run.setStatus("SKIPPED");
                }
            } catch (Exception e) {
                log.error("Rule engine execution failed on rule {}: {}", rule.getId(), e.getMessage());
                run.setStatus("FAILED");
                run.setErrorMessage(e.getMessage());
            } finally {
                run.setExecutionDurationMs((int) (System.currentTimeMillis() - startTime));
                runRepository.save(run); // Write execution logging for admin audits
            }
        }
    }
}
```

---

## 6. Tiered Access Enforcement

Custom rule execution costs CPU, I/O, and message-queue volume. We enforce limits via tier management at the gateway/tenant level:

| Subscription Tier | Rule Limit | Condition Nesting | Allowed Actions | Max Throughput Limit |
|---|---|---|---|---|
| **Free** | `0` (Smart Automations only) | N/A | None | N/A |
| **Growth** | Up to `3` custom rules | Single condition only | `CREATE_ALERT` | 10 triggered runs / min |
| **Pro** | Up to `20` custom rules | Up to 3 nested conditions | `CREATE_ALERT`, `SEND_EMAIL` | 100 triggered runs / min |
| **Enterprise** | **Unlimited** | Complex Boolean, nested rules | **All Actions** (email, alerts, triggers, movements) | High priority execution threads |

