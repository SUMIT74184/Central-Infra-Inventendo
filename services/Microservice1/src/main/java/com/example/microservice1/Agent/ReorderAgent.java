package com.example.microservice1.Agent;

import com.example.microservice1.Repository.InventoryRepository;
import com.example.microservice1.model.Inventory;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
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

    static final String AGENT_KEY = "reorder";

    private final InventoryRepository inventoryRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final AgentRuntime agentRuntime;

    @Value("${agent.reorder.min-reorder-qty:10}")
    private int minReorderQty;

    @Scheduled(fixedRateString = "${agent.reorder.interval-ms:900000}")
    public void executeReorderCheck() {
        run(null, "SCHEDULE");
    }

    @KafkaListener(topics = AgentRuntime.COMMANDS_TOPIC, groupId = "reorder-agent-commands")
    public void onCommand(ConsumerRecord<String, Object> record) {
        agentRuntime.runNowRequest(AGENT_KEY, record.value()).ifPresent(orgId -> run(orgId, "MANUAL"));
    }

    /** @param orgId limit the run to one organization's tenants (manual runs), or null for all tenants */
    synchronized void run(String orgId, String triggerType) {
        log.info("Running Reorder Agent checks ({}{})...", triggerType, orgId != null ? ", org " + orgId : "");

        List<String> tenantIds = inventoryRepository.findDistinctTenantIds().stream()
                .filter(t -> orgId == null || AgentRuntime.belongsToOrg(t, orgId))
                .toList();
        if (tenantIds.isEmpty()) {
            if (orgId != null) {
                agentRuntime.report(AGENT_KEY, null, orgId, triggerType, "SKIPPED", 0, 0,
                        "No inventory found for this organization", System.currentTimeMillis());
            }
            return;
        }

        for (String tenantId : tenantIds) {
            if (agentRuntime.isPaused(AGENT_KEY, tenantId)) {
                continue;
            }
            long startedAt = System.currentTimeMillis();
            int suggestions = 0;
            try {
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
                            suggestions++;
                            log.info("Reorder suggestion: SKU={}, qty={}", item.getSku(), reorderQty);
                        }
                    }
                }
                agentRuntime.report(AGENT_KEY, tenantId, orgId, triggerType, "SUCCESS", lowStockItems.size(), suggestions,
                        lowStockItems.size() + " low-stock SKU(s), " + suggestions + " reorder suggestion(s)", startedAt);
            } catch (Exception e) {
                log.error("Reorder Agent failed for tenant {}", tenantId, e);
                agentRuntime.report(AGENT_KEY, tenantId, orgId, triggerType, "FAILED", 0, suggestions, e.getMessage(), startedAt);
            }
        }

        log.info("Reorder Agent checks completed.");
    }
}
