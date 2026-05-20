package org.example.Agent;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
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

    private final WarehouseClient warehouseClient;
    private final InventoryClient inventoryClient;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectMapper objectMapper;

    @KafkaListener(topics = "order-created", groupId = "order-router-agent")
    public void routeOrder(String message) {
        try {
            Map<String, Object> orderEvent = objectMapper.readValue(message, Map.class);
            String orderId = (String) orderEvent.get("orderId");
            String tenantId = (String) orderEvent.get("tenantId");
            List<Map<String, Object>> items = (List<Map<String, Object>>) orderEvent.get("items");

            if (tenantId == null || items == null || items.isEmpty()) {
                log.warn("Invalid order-created event structure");
                return;
            }

            List<WarehouseDTO> candidateWarehouses = warehouseClient.getAvailableWarehouses(tenantId);
            if (candidateWarehouses == null || candidateWarehouses.isEmpty()) {
                log.error("No available warehouses found for tenant {}", tenantId);
                publishRoutingFailed(orderId, tenantId);
                return;
            }

            WarehouseDTO bestWarehouse = null;
            double bestScore = -1;

            for (WarehouseDTO warehouse : candidateWarehouses) {
                double totalScore = 0;
                boolean canFulfillAll = true;

                for (Map<String, Object> item : items) {
                    String sku = (String) item.get("sku");
                    Integer qty = (Integer) item.get("quantity");
                    
                    try {
                        boolean hasStock = inventoryClient.checkAvailability(sku, qty, warehouse.getId(), tenantId);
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
                    double utilizationScore = 0;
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
            } else {
                publishRoutingFailed(orderId, tenantId);
            }

        } catch (Exception e) {
            log.error("Error processing order routing", e);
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
