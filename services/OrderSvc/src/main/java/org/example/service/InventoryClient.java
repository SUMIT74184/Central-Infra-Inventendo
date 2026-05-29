package org.example.service;

import org.example.dto.InventoryResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;

@FeignClient(name = "inventory-service", url = "${inventory.service.url}", fallback = InventoryClientFallback.class)
// Temp change

// @FeignClient(name="inventory-service", url = "${inventory.service.url}")
public interface InventoryClient {

    @GetMapping("/api/v1/inventory/product/{productId}")
    InventoryResponse getInventory(@PathVariable("productId") Long productId);

    @PutMapping("/api/v1/inventory/reserve/{productId}")
    boolean reserveInventory(@PathVariable("productId") Long productId, @RequestParam("quantity") Integer quantity);

    @PutMapping("/api/v1/inventory/release/{productId}")
    void releaseInventory(@PathVariable("productId") Long productId, @RequestParam("quantity") Integer quantity);

    @GetMapping("/api/v1/inventory/check-availability")
    boolean checkAvailability(@RequestParam("sku") String sku, @RequestParam("quantity") Integer quantity,
            @RequestParam(value = "warehouseId", required = false) String warehouseId,
            @RequestHeader("X-Tenant-ID") String tenantId);

}
