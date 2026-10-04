package org.example.Agent;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.example.dto.WarehouseDTO;
import org.example.service.InventoryClient;
import org.example.service.WarehouseClient;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
public class OrderRouterAgent {

    static final String AGENT_KEY = "order-router";

    private final WarehouseClient warehouseClient;
    private final InventoryClient inventoryClient;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final AgentRuntime agentRuntime;

    @KafkaListener(topics = "order-created", groupId = "order-router-agent")
    public void routeOrder(ConsumerRecord<String, Object> record) {
        long startedAt = System.currentTimeMillis();
        Map<String, Object> orderEvent = agentRuntime.toMap(record.value());
        String orderId = orderEvent.get("orderId") != null ? orderEvent.get("orderId").toString() : null;
        String tenantId = (String) orderEvent.get("tenantId");
        String orderNumber = orderEvent.get("orderNumber") != null ? orderEvent.get("orderNumber").toString() : orderId;

        if (tenantId == null || !(orderEvent.get("items") instanceof List<?> rawItems) || rawItems.isEmpty()) {
            log.warn("Invalid order-created event structure");
            return;
        }
        if (agentRuntime.isPaused(AGENT_KEY, tenantId)) {
            return;
        }

        try {
            List<WarehouseDTO> candidateWarehouses = warehouseClient.getAvailableWarehouses(tenantId);
            if (candidateWarehouses == null || candidateWarehouses.isEmpty()) {
                log.error("No available warehouses found for tenant {}", tenantId);
                publishRoutingFailed(orderId, tenantId);
                agentRuntime.report(AGENT_KEY, tenantId, null, "EVENT", "SUCCESS", rawItems.size(), 1,
                        "Order " + orderNumber + ": no available warehouses, routing failed", startedAt);
                return;
            }

            WarehouseDTO bestWarehouse = null;
            double bestScore = -1;

            for (WarehouseDTO warehouse : candidateWarehouses) {
                boolean canFulfillAll = true;

                for (Object rawItem : rawItems) {
                    Map<?, ?> item = (Map<?, ?>) rawItem;
                    String sku = item.get("sku") != null ? item.get("sku").toString() : (String) item.get("productSku");
                    Integer qty = item.get("quantity") instanceof Number n ? n.intValue() : null;

                    try {
                        boolean hasStock = sku != null && qty != null
                                && inventoryClient.checkAvailability(sku, qty, warehouse.getId(), tenantId);
                        if (!hasStock) {
                            canFulfillAll = false;
                            break;
                        }
                    } catch (Exception e) {
                        log.warn("Failed to check availability for SKU {} in warehouse {}", sku, warehouse.getId(), e);
                        canFulfillAll = false;
                        break;
                    }
                }

                if (canFulfillAll) {
                    double utilizationScore;
                    if (warehouse.getCapacity() != null && warehouse.getCapacity() > 0 && warehouse.getCurrentUtilization() != null) {
                        double utilization = (double) warehouse.getCurrentUtilization() / warehouse.getCapacity();
                        utilizationScore = (1 - utilization) * 50;
                    } else {
                        utilizationScore = 50; // Default to max score if unknown
                    }

                    double score = 100 + utilizationScore;

                    if (score > bestScore) {
                        bestScore = score;
                        bestWarehouse = warehouse;
                    }
                }
            }

            if (bestWarehouse != null) {
                Map<String, Object> assignedEvent = new HashMap<>();
                assignedEvent.put("orderId", orderId);
                assignedEvent.put("warehouseId", bestWarehouse.getId());
                assignedEvent.put("warehouseCode", bestWarehouse.getWarehouseCode());
                assignedEvent.put("assignedAt", System.currentTimeMillis());

                kafkaTemplate.send("warehouse-assigned", orderId, assignedEvent);
                log.info("Assigned order {} to warehouse {}", orderId, bestWarehouse.getId());
                agentRuntime.report(AGENT_KEY, tenantId, null, "EVENT", "SUCCESS", rawItems.size(), 1,
                        "Order " + orderNumber + " routed to " + bestWarehouse.getWarehouseCode(), startedAt);
            } else {
                publishRoutingFailed(orderId, tenantId);
                agentRuntime.report(AGENT_KEY, tenantId, null, "EVENT", "SUCCESS", rawItems.size(), 1,
                        "Order " + orderNumber + ": no warehouse can fulfil every item, routing failed", startedAt);
            }

        } catch (Exception e) {
            log.error("Error processing order routing", e);
            agentRuntime.report(AGENT_KEY, tenantId, null, "EVENT", "FAILED", rawItems.size(), 0,
                    "Order " + orderNumber + ": " + e.getMessage(), startedAt);
        }
    }

    private void publishRoutingFailed(String orderId, String tenantId) {
        Map<String, Object> alertEvent = new HashMap<>();
        alertEvent.put("orderId", orderId);
        alertEvent.put("tenantId", tenantId);
        alertEvent.put("reason", "No warehouse available to fulfill the complete order");
        kafkaTemplate.send("order-routing-failed", orderId, alertEvent);
        log.error("Order routing failed for order {}", orderId);
    }
}
