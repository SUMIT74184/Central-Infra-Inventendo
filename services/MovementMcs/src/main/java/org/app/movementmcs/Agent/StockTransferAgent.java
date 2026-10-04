package org.app.movementmcs.Agent;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.app.movementmcs.Dto.InventoryDTO;
import org.app.movementmcs.Entity.StockMovement;
import org.app.movementmcs.Repository.StockMovementRepository;
import org.app.movementmcs.Service.InventoryClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.*;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(name = "agent.stock-transfer.enabled", havingValue = "true", matchIfMissing = true)
public class StockTransferAgent {

    static final String AGENT_KEY = "stock-transfer";

    private final InventoryClient inventoryClient;
    private final StockMovementRepository movementRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final AgentRuntime agentRuntime;

    @Value("${agent.stock-transfer.min-transfer-qty:20}")
    private int minTransferQty;

    @Value("${agent.stock-transfer.overstock-threshold:0.85}")
    private double overstockThreshold;

    @Scheduled(cron = "${agent.stock-transfer.cron:0 0 0 * * *}")
    public void executeTransferCheck() {
        run(null, "SCHEDULE");
    }

    @KafkaListener(topics = AgentRuntime.COMMANDS_TOPIC, groupId = "stock-transfer-agent-commands")
    public void onCommand(ConsumerRecord<String, Object> record) {
        agentRuntime.runNowRequest(AGENT_KEY, record.value()).ifPresent(orgId -> run(orgId, "MANUAL"));
    }

    /** @param orgId limit the run to one organization's tenants (manual runs), or null for all tenants */
    synchronized void run(String orgId, String triggerType) {
        log.info("Running Stock Transfer Agent ({}{})...", triggerType, orgId != null ? ", org " + orgId : "");

        List<String> tenants;
        try {
            tenants = inventoryClient.getAllTenantIds().stream()
                    .filter(t -> orgId == null || AgentRuntime.belongsToOrg(t, orgId))
                    .toList();
        } catch (Exception e) {
            log.error("Could not load tenants from inventory service", e);
            agentRuntime.report(AGENT_KEY, null, orgId, triggerType, "FAILED", 0, 0,
                    "Inventory service unavailable: " + e.getMessage(), System.currentTimeMillis());
            return;
        }
        if (tenants.isEmpty()) {
            if (orgId != null) {
                agentRuntime.report(AGENT_KEY, null, orgId, triggerType, "SKIPPED", 0, 0,
                        "No inventory found for this organization", System.currentTimeMillis());
            }
            return;
        }

        for (String tenantId : tenants) {
            if (agentRuntime.isPaused(AGENT_KEY, tenantId)) {
                continue;
            }
            long startedAt = System.currentTimeMillis();
            try {
                List<InventoryDTO> allInventory = inventoryClient.getAllInventory(tenantId);
                int transfers = rebalanceTenant(tenantId, allInventory);
                agentRuntime.report(AGENT_KEY, tenantId, orgId, triggerType, "SUCCESS", allInventory.size(), transfers,
                        allInventory.size() + " stock record(s) scanned, " + transfers + " transfer(s) created", startedAt);
            } catch (Exception e) {
                log.error("Error executing stock transfer check for tenant {}", tenantId, e);
                agentRuntime.report(AGENT_KEY, tenantId, orgId, triggerType, "FAILED", 0, 0, e.getMessage(), startedAt);
            }
        }

        log.info("Stock Transfer Agent run completed.");
    }

    private int rebalanceTenant(String tenantId, List<InventoryDTO> allInventory) {
        // Group by SKU
        Map<String, List<InventoryDTO>> inventoryBySku = allInventory.stream()
                .collect(Collectors.groupingBy(InventoryDTO::getSku));

        int transfers = 0;
        for (Map.Entry<String, List<InventoryDTO>> entry : inventoryBySku.entrySet()) {
            String sku = entry.getKey();
            List<InventoryDTO> warehouses = entry.getValue();

            List<InventoryDTO> overStocked = new ArrayList<>();
            List<InventoryDTO> underStocked = new ArrayList<>();

            for (InventoryDTO item : warehouses) {
                if (item.getMaxStockLevel() != null && item.getQuantity() > (item.getMaxStockLevel() * overstockThreshold)) {
                    overStocked.add(item);
                } else if (item.getReorderLevel() != null && item.getQuantity() < item.getReorderLevel()) {
                    underStocked.add(item);
                }
            }

            for (InventoryDTO source : overStocked) {
                for (InventoryDTO dest : underStocked) {
                    if (source.getReorderLevel() == null || dest.getMaxStockLevel() == null
                            || source.getQuantity() <= source.getReorderLevel() || dest.getQuantity() >= dest.getMaxStockLevel()) {
                        continue;
                    }

                    int availableToTransfer = source.getQuantity() - source.getReorderLevel();
                    int spaceAvailable = dest.getMaxStockLevel() - dest.getQuantity();

                    int transferQty = Math.min(availableToTransfer, spaceAvailable);

                    if (transferQty >= minTransferQty) {
                        Long warehouseId = parseId(source.getWarehouseId());
                        if (warehouseId == null || source.getId() == null) {
                            log.warn("Skipping transfer for SKU {}: warehouse '{}' has no numeric id", sku, source.getWarehouseId());
                            continue;
                        }
                        String idempotencyKey = "TRANSFER_" + sku + "_" + source.getWarehouseId() + "_" + dest.getWarehouseId() + "_" + System.currentTimeMillis();

                        StockMovement movement = StockMovement.builder()
                                .tenantId(tenantId)
                                .movementType(StockMovement.MovementType.TRANSFER)
                                .productId(source.getId())
                                .warehouseId(warehouseId)
                                .fromLocation(source.getWarehouseId())
                                .toLocation(dest.getWarehouseId())
                                .quantity(transferQty)
                                .reason("AUTO_REBALANCE")
                                .performedBy("STOCK_TRANSFER_AGENT")
                                .status(StockMovement.MovementStatus.COMPLETED) // Auto-completing for now
                                .idempotencyKey(idempotencyKey)
                                .build();

                        movementRepository.save(movement);

                        Map<String, Object> event = new HashMap<>();
                        event.put("sku", sku);
                        event.put("tenantId", tenantId);
                        event.put("fromWarehouse", source.getWarehouseId());
                        event.put("toWarehouse", dest.getWarehouseId());
                        event.put("quantity", transferQty);
                        event.put("movementType", "TRANSFER");

                        kafkaTemplate.send("stock-moved", sku, event);
                        transfers++;
                        log.info("Created transfer for SKU {}: {} units from {} to {}", sku, transferQty, source.getWarehouseId(), dest.getWarehouseId());

                        // Adjust quantities in-memory for subsequent loop iterations
                        source.setQuantity(source.getQuantity() - transferQty);
                        dest.setQuantity(dest.getQuantity() + transferQty);
                    }
                }
            }
        }
        return transfers;
    }

    /** Inventory stores warehouse ids as text; movements store the numeric warehouse id when it is one */
    private static Long parseId(String value) {
        try {
            return value != null ? Long.parseLong(value.trim()) : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
