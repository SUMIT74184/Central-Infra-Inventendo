package com.example.microservice1.Service;

import com.example.microservice1.Dto.InventoryReleasedEvent;
import com.example.microservice1.Dto.InventoryRequest;
import com.example.microservice1.Dto.InventoryReservedEvent;
import com.example.microservice1.Dto.InventoryResponse;
import com.example.microservice1.Event.EventPublisher;
import com.example.microservice1.Exception.ConflictException;
import com.example.microservice1.Exception.InsufficientStockException;
import com.example.microservice1.Exception.InventoryNotFoundException;
import com.example.microservice1.Repository.InventoryRepository;
import com.example.microservice1.Repository.ProcessedEventRepository;
import com.example.microservice1.model.Inventory;
import com.example.microservice1.model.ProcessedEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Stock levels per tenant and SKU.
 *
 * Quantities:  quantity = on hand,  reservedQuantity = promised to open orders,
 *              available = quantity - reservedQuantity.
 *
 * Every method that changes a quantity locks the row (SELECT ... FOR UPDATE), is scoped to the
 * caller's tenant, publishes its events only after commit, and re-evaluates the low-stock state.
 *
 *   reserve            available -= q          (order placed)
 *   cancelReservation  reserved  -= q          (order cancelled / failed: stock goes back)
 *   consumeReserved    reserved  -= q, qty -= q (order shipped: stock leaves the building)
 *   receive            qty       += q          (goods received against a purchase order)
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class InventoryService {

    public static final String CACHE = "inventory";

    private final InventoryRepository inventoryRepository;
    private final ProcessedEventRepository processedEventRepository;
    private final TenantPlanClient tenantPlanClient;
    private final EventPublisher events;
    private final CacheManager cacheManager;

    // ------------------------------------------------------------------ create / read / update

    @Transactional
    public InventoryResponse createInventory(InventoryRequest request, String tenantId) {
        if (inventoryRepository.existsBySkuAndTenantId(request.getSku(), tenantId)) {
            throw new ConflictException("SKU " + request.getSku() + " already exists");
        }
        tenantPlanClient.enforce(tenantId, "maxSkus",
                inventoryRepository.countDistinctSkusByTenantId(tenantId), "SKUs");

        Inventory inventory = new Inventory();
        inventory.setSku(request.getSku());
        inventory.setProductName(request.getProductName());
        inventory.setDescription(request.getDescription() != null ? request.getDescription() : "");
        inventory.setQuantity(request.getQuantity());
        inventory.setReorderLevel(request.getReorderLevel());
        inventory.setMaxStockLevel(request.getMaxStockLevel());
        inventory.setUnitPrice(request.getUnitPrice());
        inventory.setWarehouseId(request.getWarehouseId());
        inventory.setWarehouseName(request.getWarehouseName());
        inventory.setCategory(request.getCategory());
        inventory.setLocation(request.getLocation());
        inventory.setTenantId(tenantId);
        inventory.setReservedQuantity(0);
        inventory.setInventoryStatus("ACTIVE");
        inventory.setLowStockAlerted(false);

        Inventory saved = inventoryRepository.save(inventory);
        evaluateLowStock(saved);
        log.info("Created inventory for SKU: {}", saved.getSku());
        events.publish("inventory-created", saved.getSku(), InventoryResponse.fromEntity(saved));
        return InventoryResponse.fromEntity(saved);
    }

    @Cacheable(value = CACHE, key = "#sku + '-' + #tenantId")
    @Transactional(readOnly = true)
    public InventoryResponse getInventoryBySku(String sku, String tenantId) {
        return InventoryResponse.fromEntity(find(sku, tenantId));
    }

    @Transactional(readOnly = true)
    public Page<InventoryResponse> getAllInventory(int page, int size, String tenantId) {
        return inventoryRepository.findByTenantId(tenantId, PageRequest.of(page, size))
                .map(InventoryResponse::fromEntity);
    }

    @Transactional(readOnly = true)
    public Page<InventoryResponse> getInventoryByWarehouse(String warehouseId, int page, int size, String tenantId) {
        return inventoryRepository.findByWarehouseIdAndTenantId(warehouseId, tenantId, PageRequest.of(page, size))
                .map(InventoryResponse::fromEntity);
    }

    public List<String> getTenantIds() {
        return inventoryRepository.findDistinctTenantIds();
    }

    @Transactional(readOnly = true)
    public List<InventoryResponse> getAllInventoryForTenant(String tenantId) {
        return inventoryRepository.findByTenantId(tenantId, Pageable.unpaged()).stream()
                .map(InventoryResponse::fromEntity)
                .toList();
    }

    @Transactional(readOnly = true)
    public boolean isAvailableAt(String sku, Integer quantity, String warehouseId, String tenantId) {
        return inventoryRepository.findBySkuAndTenantId(sku, tenantId)
                .filter(inv -> warehouseId == null || warehouseId.equals(inv.getWarehouseId()))
                .map(inv -> inv.getAvailableQuantity() >= quantity)
                .orElse(false);
    }

    @Transactional(readOnly = true)
    public List<InventoryResponse> getLowStockItems(String tenantId) {
        return inventoryRepository.findLowStocksItemsByTenantId(tenantId).stream()
                .map(InventoryResponse::fromEntity)
                .toList();
    }

    @Transactional(readOnly = true)
    public boolean checkAvailability(String sku, Integer quantity, String tenantId) {
        return find(sku, tenantId).getAvailableQuantity() >= quantity;
    }

    @Transactional(readOnly = true)
    public InventoryResponse getInventoryById(Long id, String tenantId) {
        return InventoryResponse.fromEntity(inventoryRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new InventoryNotFoundException("Inventory not found for ID: " + id)));
    }

    /** Sets on-hand quantity (stock count / manual adjustment). Cannot drop below what is reserved. */
    @Transactional
    public InventoryResponse updateQuantity(String sku, Integer quantity, String tenantId) {
        if (quantity == null || quantity < 0) {
            throw new IllegalArgumentException("quantity must be zero or more");
        }
        Inventory inventory = lock(sku, tenantId);
        if (quantity < inventory.getReservedQuantity()) {
            throw new ConflictException("Cannot set quantity to " + quantity + ": "
                    + inventory.getReservedQuantity() + " units are reserved for open orders");
        }
        inventory.setQuantity(quantity);
        Inventory updated = inventoryRepository.save(inventory);
        evaluateLowStock(updated);
        evict(updated);
        log.info("Updated quantity for SKU: {} to {}", sku, quantity);
        events.publish("inventory-updated", sku, InventoryResponse.fromEntity(updated));
        return InventoryResponse.fromEntity(updated);
    }

    @Transactional
    public InventoryResponse updateInventory(String sku, InventoryRequest request, String tenantId) {
        Inventory inventory = lock(sku, tenantId);

        if (request.getProductName() != null) inventory.setProductName(request.getProductName());
        if (request.getDescription() != null) inventory.setDescription(request.getDescription());
        if (request.getQuantity() != null) {
            if (request.getQuantity() < inventory.getReservedQuantity()) {
                throw new ConflictException("Cannot set quantity to " + request.getQuantity() + ": "
                        + inventory.getReservedQuantity() + " units are reserved for open orders");
            }
            inventory.setQuantity(request.getQuantity());
        }
        if (request.getReorderLevel() != null) inventory.setReorderLevel(request.getReorderLevel());
        if (request.getMaxStockLevel() != null) inventory.setMaxStockLevel(request.getMaxStockLevel());
        if (request.getUnitPrice() != null) inventory.setUnitPrice(request.getUnitPrice());
        if (request.getWarehouseId() != null) inventory.setWarehouseId(request.getWarehouseId());
        if (request.getWarehouseName() != null) inventory.setWarehouseName(request.getWarehouseName());
        if (request.getCategory() != null) inventory.setCategory(request.getCategory());
        if (request.getLocation() != null) inventory.setLocation(request.getLocation());
        if (request.getInventoryStatus() != null) inventory.setInventoryStatus(request.getInventoryStatus());

        Inventory saved = inventoryRepository.save(inventory);
        evaluateLowStock(saved);
        evict(saved);
        log.info("Updated inventory for SKU: {}", sku);
        return InventoryResponse.fromEntity(saved);
    }

    @Transactional
    public void deleteInventory(String sku, String tenantId) {
        Inventory inventory = lock(sku, tenantId);
        if (inventory.getReservedQuantity() > 0) {
            throw new ConflictException("Cannot delete SKU " + sku + ": "
                    + inventory.getReservedQuantity() + " units are reserved for open orders");
        }
        inventoryRepository.delete(inventory);
        evict(inventory);
        log.info("Deleted inventory for SKU: {}", sku);
    }

    // ------------------------------------------------------------------ reservations

    @Transactional
    public InventoryResponse reserveStock(String sku, Integer quantity, String tenantId) {
        return reserve(lock(sku, tenantId), quantity);
    }

    @Transactional
    public InventoryResponse reserveStockById(Long productId, Integer quantity, String tenantId) {
        return reserve(lockById(productId, tenantId), quantity);
    }

    private InventoryResponse reserve(Inventory inventory, Integer quantity) {
        requirePositive(quantity);
        if (!"ACTIVE".equals(inventory.getInventoryStatus()) && inventory.getInventoryStatus() != null) {
            throw new ConflictException("SKU " + inventory.getSku() + " is " + inventory.getInventoryStatus());
        }
        if (inventory.getAvailableQuantity() < quantity) {
            throw new InsufficientStockException("Insufficient stock for SKU " + inventory.getSku()
                    + ": requested " + quantity + ", available " + inventory.getAvailableQuantity());
        }
        inventory.setReservedQuantity(inventory.getReservedQuantity() + quantity);
        Inventory saved = inventoryRepository.save(inventory);
        evaluateLowStock(saved);
        evict(saved);
        log.info("Reserved {} units for SKU: {}", quantity, saved.getSku());

        events.publish("inventory-reserved", saved.getSku(), InventoryReservedEvent.builder()
                .productId(saved.getId())
                .sku(saved.getSku())
                .tenantId(saved.getTenantId())
                .warehouseId(saved.getWarehouseId())
                .quantity(quantity)
                .reservedAt(LocalDateTime.now())
                .performedBy("SYSTEM")
                .idempotencyKey(java.util.UUID.randomUUID().toString())
                .build());
        return InventoryResponse.fromEntity(saved);
    }

    /** Order cancelled or failed: the reserved units become available again. On-hand is unchanged. */
    @Transactional
    public InventoryResponse cancelReservation(String sku, Integer quantity, String tenantId) {
        return cancel(lock(sku, tenantId), quantity);
    }

    @Transactional
    public InventoryResponse cancelReservationById(Long productId, Integer quantity, String tenantId) {
        return cancel(lockById(productId, tenantId), quantity);
    }

    private InventoryResponse cancel(Inventory inventory, Integer quantity) {
        requirePositive(quantity);
        if (quantity > inventory.getReservedQuantity()) {
            log.warn("Cancelling {} units for SKU {} but only {} are reserved; clamping to zero",
                    quantity, inventory.getSku(), inventory.getReservedQuantity());
        }
        inventory.setReservedQuantity(Math.max(0, inventory.getReservedQuantity() - quantity));
        Inventory saved = inventoryRepository.save(inventory);
        evaluateLowStock(saved);
        evict(saved);
        log.info("Cancelled reservation of {} units for SKU: {}", quantity, saved.getSku());

        Map<String, Object> event = new HashMap<>();
        event.put("sku", saved.getSku());
        event.put("tenantId", saved.getTenantId());
        event.put("productId", saved.getId());
        event.put("quantity", quantity);
        events.publish("inventory-cancelled", saved.getSku(), event);
        return InventoryResponse.fromEntity(saved);
    }

    /** Order shipped: reserved units leave the warehouse (on-hand and reserved both drop). */
    @Transactional
    public InventoryResponse releaseReservedStock(String sku, Integer quantity, String tenantId) {
        return consume(lock(sku, tenantId), quantity, "MANUAL_RELEASE");
    }

    @Transactional
    public InventoryResponse releaseReservedStockById(Long productId, Integer quantity, String tenantId) {
        return consume(lockById(productId, tenantId), quantity, "MANUAL_RELEASE");
    }

    private InventoryResponse consume(Inventory inventory, Integer quantity, String reason) {
        requirePositive(quantity);
        if (quantity > inventory.getQuantity()) {
            throw new InsufficientStockException("Cannot ship " + quantity + " units of " + inventory.getSku()
                    + ": only " + inventory.getQuantity() + " on hand");
        }
        inventory.setReservedQuantity(Math.max(0, inventory.getReservedQuantity() - quantity));
        inventory.setQuantity(inventory.getQuantity() - quantity);
        Inventory saved = inventoryRepository.save(inventory);
        evaluateLowStock(saved);
        evict(saved);
        log.info("Consumed {} units for SKU: {} ({})", quantity, saved.getSku(), reason);

        events.publish("inventory-released", saved.getSku(), InventoryReleasedEvent.builder()
                .productId(saved.getId())
                .sku(saved.getSku())
                .tenantId(saved.getTenantId())
                .warehouseId(saved.getWarehouseId())
                .quantity(quantity)
                .reason(reason)
                .releasedAt(LocalDateTime.now())
                .performedBy("SYSTEM")
                .build());
        return InventoryResponse.fromEntity(saved);
    }

    // ------------------------------------------------------------------ receiving

    /** Goods received: on-hand goes up. Called by purchase-order receiving inside its transaction. */
    @Transactional
    public Inventory receive(String sku, int quantity, String tenantId) {
        requirePositive(quantity);
        Inventory inventory = lock(sku, tenantId);
        inventory.setQuantity(inventory.getQuantity() + quantity);
        Inventory saved = inventoryRepository.save(inventory);
        evaluateLowStock(saved);
        evict(saved);
        return saved;
    }

    // ------------------------------------------------------------------ events from other services

    /**
     * Applies a "stock-moved" event (outbound shipment recorded by the movement service).
     * Idempotent: the event id is stored in the same transaction, so a redelivered event is skipped.
     *
     * @return true if applied, false if it was a duplicate or not relevant
     */
    @Transactional
    public boolean applyStockMoved(Map<String, Object> event) {
        String tenantId = (String) event.get("tenantId");
        String sku = (String) event.get("sku");
        String movementType = (String) event.get("movementType");
        int quantity = event.get("quantity") instanceof Number n ? n.intValue() : 0;
        String eventId = (String) event.get("eventId");

        if (!"OUT".equals(movementType) || sku == null || tenantId == null || quantity <= 0) {
            return false;
        }
        if (eventId != null) {
            if (processedEventRepository.existsById(eventId)) {
                log.info("stock-moved event {} already applied; skipping", eventId);
                return false;
            }
            processedEventRepository.save(new ProcessedEvent(eventId, "stock-moved", LocalDateTime.now()));
        }
        consume(lock(sku, tenantId), quantity, "SHIPPED:" + event.getOrDefault("referenceNumber", ""));
        return true;
    }

    // ------------------------------------------------------------------ low stock

    /**
     * Publishes "low-stock-alert" once when available stock falls to or below the reorder level,
     * and re-arms when it goes back above. Avoids an alert on every single reservation.
     */
    void evaluateLowStock(Inventory inventory) {
        int available = inventory.getAvailableQuantity();
        int reorderLevel = inventory.getReorderLevel() != null ? inventory.getReorderLevel() : 0;
        boolean low = available <= reorderLevel;
        boolean alerted = Boolean.TRUE.equals(inventory.getLowStockAlerted());

        if (low && !alerted) {
            inventory.setLowStockAlerted(true);
            Map<String, Object> event = new HashMap<>();
            event.put("tenantId", inventory.getTenantId());
            event.put("sku", inventory.getSku());
            event.put("productId", inventory.getId());
            event.put("productName", inventory.getProductName());
            event.put("warehouseId", inventory.getWarehouseId());
            event.put("quantity", available);
            event.put("onHand", inventory.getQuantity());
            event.put("reorderLevel", reorderLevel);
            event.put("maxStockLevel", inventory.getMaxStockLevel());
            log.warn("Low stock for SKU {} (tenant {}): available {}, reorder level {}",
                    inventory.getSku(), inventory.getTenantId(), available, reorderLevel);
            events.publish("low-stock-alert", inventory.getSku(), event);
        } else if (!low && alerted) {
            inventory.setLowStockAlerted(false);
        }
    }

    // ------------------------------------------------------------------ helpers

    private Inventory find(String sku, String tenantId) {
        return inventoryRepository.findBySkuAndTenantId(sku, tenantId)
                .orElseThrow(() -> new InventoryNotFoundException("Inventory not found for SKU: " + sku));
    }

    private Inventory lock(String sku, String tenantId) {
        return inventoryRepository.findBySkuWithLockAndTenantId(sku, tenantId)
                .orElseThrow(() -> new InventoryNotFoundException("Inventory not found for SKU: " + sku));
    }

    private Inventory lockById(Long id, String tenantId) {
        return inventoryRepository.findByIdWithLockAndTenantId(id, tenantId)
                .orElseThrow(() -> new InventoryNotFoundException("Inventory not found for ID: " + id));
    }

    private static void requirePositive(Integer quantity) {
        if (quantity == null || quantity <= 0) {
            throw new IllegalArgumentException("quantity must be greater than zero");
        }
    }

    /** Evicts now and again after commit, so a read during the transaction cannot re-cache stale data. */
    private void evict(Inventory inventory) {
        Cache cache = cacheManager.getCache(CACHE);
        if (cache == null) return;
        String key = inventory.getSku() + "-" + inventory.getTenantId();
        cache.evict(key);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    cache.evict(key);
                }
            });
        }
    }
}
