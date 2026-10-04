package com.app.alertsvc.Agent;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Static registry of the built-in Smart Automations described in agent.md.
 * Keys are shared with the host services (they report runs and read pause flags by key).
 */
public final class SmartAgentCatalog {

    public static final String REORDER = "reorder";
    public static final String DEMAND_FORECASTER = "demand-forecaster";
    public static final String WAREHOUSE_OPTIMIZER = "warehouse-optimizer";
    public static final String ORDER_ROUTER = "order-router";
    public static final String STOCK_TRANSFER = "stock-transfer";
    public static final String ANOMALY_DETECTOR = "anomaly-detector";

    /** SCHEDULE agents can be run on demand; EVENT agents react to Kafka topics */
    public record Definition(
            String key,
            String name,
            String category,
            String description,
            String hostService,
            String triggerType,
            String schedule,
            List<String> listensTo,
            List<String> produces,
            Map<String, Object> config,
            List<String> permissions,
            boolean available
    ) {
        public boolean runnable() {
            return available && "SCHEDULE".equals(triggerType);
        }
    }

    private static final List<Definition> DEFINITIONS = List.of(
            new Definition(REORDER, "Reorder Agent", "Procurement",
                    "Detects SKUs whose available stock has fallen to their reorder level and publishes reorder suggestions sized to refill up to the max stock level.",
                    "Inventory Service", "SCHEDULE", "Every 15 minutes",
                    List.of(), List.of("low-stock-alert"),
                    ordered("interval-ms", 900000, "min-reorder-qty", 10),
                    List.of("inventory.read", "alerts.create"), true),
            new Definition(DEMAND_FORECASTER, "Demand Forecaster", "Analytics",
                    "Predicts weekly demand and safety stock per SKU from a 4-week moving average of order history. Planned as a Python sidecar service.",
                    "Python sidecar (planned)", "SCHEDULE", "Weekly · Sunday 3:00 AM",
                    List.of("order_db.order_items"), List.of("redis forecast:{sku}"),
                    ordered("window-weeks", 4, "service-level", 0.95),
                    List.of("orders.read", "analytics.write"), false),
            new Definition(WAREHOUSE_OPTIMIZER, "Warehouse Optimizer", "Operations",
                    "Finds over-utilized and under-utilized warehouses of the same tenant and suggests transfers between them during off-peak hours.",
                    "Warehouse Service", "SCHEDULE", "Daily at 2:00 AM",
                    List.of("stock-moved"), List.of("warehouse-events"),
                    ordered("over-utilized-pct", 0.90, "under-utilized-pct", 0.30, "min-transfer-qty", 50),
                    List.of("warehouse.read", "warehouse.write"), true),
            new Definition(ORDER_ROUTER, "Order Router", "Fulfillment",
                    "Scores every available warehouse for each new order on stock availability and spare capacity, then assigns the best one.",
                    "Order Service", "EVENT", "Real-time · on order-created",
                    List.of("order-created"), List.of("warehouse-assigned", "order-routing-failed"),
                    ordered("stock-score", 100, "utilization-weight", 50),
                    List.of("orders.read", "warehouse.read", "inventory.read"), true),
            new Definition(STOCK_TRANSFER, "Stock Transfer Agent", "Logistics",
                    "Rebalances SKUs that are overstocked in one warehouse and understocked in another by creating automatic TRANSFER movements.",
                    "Movement Service", "SCHEDULE", "Daily at midnight",
                    List.of(), List.of("stock-moved"),
                    ordered("min-transfer-qty", 20, "overstock-threshold", 0.85),
                    List.of("inventory.read", "movements.create"), true),
            new Definition(ANOMALY_DETECTOR, "Anomaly Detector", "Security",
                    "Watches every inventory update and raises alerts for sudden large stock swings and negative stock.",
                    "Alert Service", "EVENT", "Real-time · on inventory-updated",
                    List.of("inventory-updated"), List.of("alerts"),
                    ordered("large-change-pct", 50, "large-change-abs", 100),
                    List.of("inventory.read", "alerts.create"), true)
    );

    private SmartAgentCatalog() {
    }

    public static List<Definition> all() {
        return DEFINITIONS;
    }

    public static Optional<Definition> find(String key) {
        return DEFINITIONS.stream().filter(d -> d.key().equals(key)).findFirst();
    }

    private static Map<String, Object> ordered(Object... kv) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) {
            map.put((String) kv[i], kv[i + 1]);
        }
        return map;
    }
}
