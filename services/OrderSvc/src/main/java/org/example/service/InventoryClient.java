package org.example.service;

import org.example.dto.InventoryResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;

/**
 * Inventory service calls. Every call carries the tenant, so an order can only see and reserve the
 * tenant's own products. Failures never pretend to succeed: see {@link InventoryClientFallbackFactory}.
 */
@FeignClient(name = "inventory-service", url = "${inventory.service.url}", fallbackFactory = InventoryClientFallbackFactory.class)
public interface InventoryClient {

    @GetMapping("/api/v1/inventory/product/{productId}")
    InventoryResponse getInventory(@PathVariable("productId") Long productId,
                                   @RequestHeader("X-Tenant-Id") String tenantId);

    /** Reserve stock for an order line. */
    @PutMapping("/api/v1/inventory/reserve/{productId}")
    boolean reserveInventory(@PathVariable("productId") Long productId, @RequestParam("quantity") Integer quantity,
                             @RequestHeader("X-Tenant-Id") String tenantId);

    /** Give reserved stock back (order cancelled or failed). On-hand stock is unchanged. */
    @PutMapping("/api/v1/inventory/cancel-reservation/{productId}")
    void cancelReservation(@PathVariable("productId") Long productId, @RequestParam("quantity") Integer quantity,
                           @RequestHeader("X-Tenant-Id") String tenantId);

    @GetMapping("/api/v1/inventory/check-availability")
    boolean checkAvailability(@RequestParam("sku") String sku, @RequestParam("quantity") Integer quantity,
            @RequestParam(value = "warehouseId", required = false) String warehouseId,
            @RequestHeader("X-Tenant-Id") String tenantId);
}
