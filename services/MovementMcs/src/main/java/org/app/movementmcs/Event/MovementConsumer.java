package org.app.movementmcs.Event;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.List;

import org.app.movementmcs.Dto.InventoryReleasedEvent;
import org.app.movementmcs.Dto.InventoryReservedEvent;
import org.app.movementmcs.Entity.StockMovement;
import org.app.movementmcs.Repository.StockMovementRepository;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.app.movementmcs.Service.KafkaEventProducer;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Service
@Slf4j
@RequiredArgsConstructor
public class MovementConsumer {

    private final StockMovementRepository movementRepository;
    private final KafkaEventProducer kafkaEventProducer;

    @KafkaListener(topics = "inventory-reserved", groupId = "movement-reserve-group")
    public void handleInventoryReserved(InventoryReservedEvent event) {
        log.info("Processing movement for order: {}", event.getOrderId());

        StockMovement movement = StockMovement.builder()
                .tenantId(event.getTenantId())
                .productId(event.getProductId())
                .warehouseId(event.getWarehouseId())
                .movementType(StockMovement.MovementType.RESERVED)
                .quantity(event.getQuantity())
                .referenceNumber(event.getOrderId())
                .performedBy(event.getPerformedBy() != null ? event.getPerformedBy() : "SYSTEM")
                .idempotencyKey("RES-" + event.getOrderId() + "-" + event.getProductId())
                .status(StockMovement.MovementStatus.COMPLETED)
                .createdAt(LocalDateTime.now())
                .build();

        movementRepository.save(movement);
    }

    @KafkaListener(topics = "inventory-released", groupId = "movement-release-group")
    public void handleInventoryReleased(InventoryReleasedEvent event) {
        log.info("Processing movement for order: {}", event.getOrderId());

        StockMovement movement = StockMovement.builder()
                .tenantId(event.getTenantId())
                .productId(event.getProductId())
                .warehouseId(event.getWarehouseId())
                .movementType(StockMovement.MovementType.IN) // 'IN' because stock is returning
                .quantity(event.getQuantity())
                .referenceNumber(event.getOrderId())
                .reason(event.getReason())
                .idempotencyKey("REL-" + event.getOrderId())
                .status(StockMovement.MovementStatus.COMPLETED)
                .createdAt(LocalDateTime.now())
                .build();

        movementRepository.save(movement);
    }

    /**
     * When a warehouse is assigned to an order, log the movement for audit trail.
     */
    @KafkaListener(topics = "warehouse-assigned", groupId = "movement-warehouse-assigned-group")
    public void handleWarehouseAssigned(Map<String, Object> event) {
        String orderId = (String) event.get("orderId");
        String warehouseCode = (String) event.get("warehouseCode");
        log.info("Movement: Warehouse {} assigned to order: {}", warehouseCode, orderId);

        try {
            StockMovement movement = StockMovement.builder()
                    .productId(0L) // Will be set when actual pick happens
                    .warehouseId(event.get("warehouseId") != null
                            ? ((Number) event.get("warehouseId")).longValue() : 0L)
                    .movementType(StockMovement.MovementType.OUT)
                    .quantity(0) // Will be set during actual pick
                    .referenceNumber(orderId)
                    .performedBy("SYSTEM")
                    .idempotencyKey("WH-ASSIGN-" + orderId)
                    .status(StockMovement.MovementStatus.PENDING)
                    .createdAt(LocalDateTime.now())
                    .build();

            movementRepository.save(movement);
            log.info("Movement: Warehouse assignment recorded for order: {}", orderId);
        } catch (Exception e) {
            log.error("Movement: Failed to record warehouse assignment for order: {}", orderId, e);
        }
    }

    @KafkaListener(topics = "order-created", groupId = "movement-order-status-group")
    public void handleOrderStatusChanged(Map<String, Object> event) {
        log.info("Movement: Received order event");
        String eventType = (String) event.get("eventType");
        String status = (String) event.get("status");
        String orderNumber = (String) event.get("orderNumber");

        if ("ORDER_STATUS_CHANGED".equals(eventType) && ("PROCESSING".equals(status) || "SHIPPED".equals(status))) {
            log.info("Movement: Order {} status changed to {}. Recording movement and updating stock.", orderNumber, status);
            
            List<Map<String, Object>> items = (List<Map<String, Object>>) event.get("items");
            if (items != null) {
                String tenantId = (String) event.get("tenantId");
                if (tenantId == null) {
                    tenantId = "default";
                }
                
                Long warehouseId = 0L;
                if (event.get("warehouseId") != null) {
                    try {
                        warehouseId = ((Number) event.get("warehouseId")).longValue();
                    } catch (Exception e) {
                        log.warn("Failed to parse warehouseId from event", e);
                    }
                }

                for (Map<String, Object> item : items) {
                    Long productId = ((Number) item.get("productId")).longValue();
                    String sku = (String) item.get("productSku");
                    Integer quantity = ((Number) item.get("quantity")).intValue();
                    
                    String idempotencyKey = "OUT-" + orderNumber + "-" + productId;
                    if (movementRepository.existsByIdempotencyKey(idempotencyKey)) {
                        log.info("Movement: Outbound stock movement already recorded for product: {} in order: {}. Skipping to prevent double-deduction.", productId, orderNumber);
                        continue;
                    }
                    
                    StockMovement movement = StockMovement.builder()
                            .tenantId(tenantId)
                            .productId(productId)
                            .warehouseId(warehouseId)
                            .movementType(StockMovement.MovementType.OUT)
                            .quantity(quantity)
                            .referenceNumber(orderNumber)
                            .performedBy("SYSTEM")
                            .idempotencyKey(idempotencyKey)
                            .status(StockMovement.MovementStatus.COMPLETED)
                            .createdAt(LocalDateTime.now())
                            .build();
                            
                    movementRepository.save(movement);
                    log.info("Movement: Recorded OUT movement for product: {} in order: {}", productId, orderNumber);
                    
                    // Publish stock-moved event
                    org.app.movementmcs.Dto.StockUpdateEvent stockEvent = org.app.movementmcs.Dto.StockUpdateEvent.builder()
                            .tenantId(tenantId)
                            .productId(productId)
                            .sku(sku)
                            .movementType(StockMovement.MovementType.OUT)
                            .quantity(quantity)
                            .referenceNumber(orderNumber)
                            .performedBy("SYSTEM")
                            .timestamp(LocalDateTime.now())
                            .eventId(java.util.UUID.randomUUID().toString())
                            .build();
                            
                    kafkaEventProducer.publishStockUpdateEvent(stockEvent);
                }
            }
        }
    }
}
