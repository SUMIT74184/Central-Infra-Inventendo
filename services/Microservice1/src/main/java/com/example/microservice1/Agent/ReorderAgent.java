package com.example.microservice1.Agent;

import com.example.microservice1.Repository.InventoryRepository;
import com.example.microservice1.model.Inventory;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(name = "agent.reorder.enabled", havingValue = "true", matchIfMissing = true)
public class ReorderAgent {

    private final InventoryRepository inventoryRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;

    @Value("${agent.reorder.min-reorder-qty:10}")
    private int minReorderQty;

    @Scheduled(fixedRateString = "${agent.reorder.interval-ms:900000}")
    public void executeReorderCheck() {
        log.info("Running Reorder Agent checks...");

        List<String> tenantIds = inventoryRepository.findDistinctTenantIds();
        if (tenantIds == null || tenantIds.isEmpty()) {
            return;
        }

        for (String tenantId : tenantIds) {
            List<Inventory> lowStockItems = inventoryRepository.findLowStocksItemsByTenantId(tenantId);
            
            for (Inventory item : lowStockItems) {
                if (item.getAvailableQuantity() <= item.getReorderLevel()) {
                    int reorderQty = item.getMaxStockLevel() - item.getQuantity();
                    
                    if (reorderQty >= minReorderQty) {
                        Map<String, Object> payload = new HashMap<>();
                        payload.put("sku", item.getSku());
                        payload.put("tenantId", item.getTenantId());
                        payload.put("warehouseId", item.getWarehouseId());
                        payload.put("quantity", item.getQuantity());
                        payload.put("reorderLevel", item.getReorderLevel());
                        payload.put("suggestedQty", reorderQty);
                        
                        kafkaTemplate.send("low-stock-alert", item.getSku(), payload);
                        log.info("Reorder suggestion: SKU={}, qty={}", item.getSku(), reorderQty);
                    }
                }
            }
        }
        
        log.info("Reorder Agent checks completed.");
    }
}
