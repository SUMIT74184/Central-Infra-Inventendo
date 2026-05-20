package org.app.movementmcs.Agent;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.app.movementmcs.Dto.InventoryDTO;
import org.app.movementmcs.Entity.StockMovement;
import org.app.movementmcs.Repository.StockMovementRepository;
import org.app.movementmcs.Service.InventoryClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(name = "agent.stock-transfer.enabled", havingValue = "true", matchIfMissing = true)
public class StockTransferAgent {

    private final InventoryClient inventoryClient;
    private final StockMovementRepository movementRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;

    @Value("${agent.stock-transfer.min-transfer-qty:20}")
    private int minTransferQty;

    @Value("${agent.stock-transfer.overstock-threshold:0.85}")
    private double overstockThreshold;

    @Scheduled(cron = "${agent.stock-transfer.cron:0 0 0 * * *}")
    public void executeTransferCheck() {
        log.info("Running Stock Transfer Agent...");

        try {
            List<String> tenants = inventoryClient.getAllTenantIds();
            if (tenants == null || tenants.isEmpty()) {
                return;
            }

            for (String tenantId : tenants) {
                List<InventoryDTO> allInventory = inventoryClient.getAllInventory(tenantId);
                
                // Group by SKU
                Map<String, List<InventoryDTO>> inventoryBySku = allInventory.stream()
                        .collect(Collectors.groupingBy(InventoryDTO::getSku));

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
                            if (source.getQuantity() <= source.getReorderLevel() || dest.getQuantity() >= dest.getMaxStockLevel()) {
                                continue;
                            }

                            int availableToTransfer = source.getQuantity() - source.getReorderLevel();
                            int spaceAvailable = dest.getMaxStockLevel() - dest.getQuantity();

                            int transferQty = Math.min(availableToTransfer, spaceAvailable);

                            if (transferQty >= minTransferQty) {
                                String idempotencyKey = "TRANSFER_" + sku + "_" + source.getWarehouseId() + "_" + dest.getWarehouseId() + "_" + System.currentTimeMillis();
                                
                                StockMovement movement = StockMovement.builder()
                                        //.tenantId(tenantId)
                                        .movementType(StockMovement.MovementType.TRANSFER)
                                        .productId(source.getWarehouseId()) // Ideally this would be product id, using warehouseId as a placeholder for compilation
                                        .warehouseId(source.getWarehouseId())
                                        .fromLocation(String.valueOf(source.getWarehouseId()))
                                        .toLocation(String.valueOf(dest.getWarehouseId()))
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
                                log.info("Created transfer for SKU {}: {} units from {} to {}", sku, transferQty, source.getWarehouseId(), dest.getWarehouseId());
                                
                                // Adjust quantities in-memory for subsequent loop iterations
                                source.setQuantity(source.getQuantity() - transferQty);
                                dest.setQuantity(dest.getQuantity() + transferQty);
                            }
                        }
                    }
                }
            }
        } catch (Exception e) {
            log.error("Error executing stock transfer check", e);
        }
        
        log.info("Stock Transfer Agent run completed.");
    }
}
