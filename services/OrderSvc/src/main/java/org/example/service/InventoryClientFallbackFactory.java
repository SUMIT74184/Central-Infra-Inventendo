package org.example.service;

import feign.FeignException;
import lombok.extern.slf4j.Slf4j;
import org.example.dto.InventoryResponse;
import org.example.exception.InsufficientInventoryException;
import org.example.exception.InventoryUnavailableException;
import org.example.exception.ProductNotFoundException;
import org.springframework.cloud.openfeign.FallbackFactory;
import org.springframework.stereotype.Component;

/**
 * Turns inventory-service failures into the right error instead of a fake success.
 *
 * The previous fallback returned a mock product with 100 units and reported every reservation as
 * successful, so when inventory was slow, down, or answered "insufficient stock" (the circuit
 * breaker routes 4xx responses here too) orders were confirmed without any stock reserved.
 */
@Component
@Slf4j
public class InventoryClientFallbackFactory implements FallbackFactory<InventoryClient> {

    @Override
    public InventoryClient create(Throwable cause) {
        return new InventoryClient() {
            @Override
            public InventoryResponse getInventory(Long productId, String tenantId) {
                throw translate(cause, "product " + productId);
            }

            @Override
            public boolean reserveInventory(Long productId, Integer quantity, String tenantId) {
                throw translate(cause, "product " + productId);
            }

            @Override
            public void cancelReservation(Long productId, Integer quantity, String tenantId) {
                throw translate(cause, "product " + productId);
            }

            @Override
            public boolean checkAvailability(String sku, Integer quantity, String warehouseId, String tenantId) {
                log.warn("Availability check for {} failed: {}", sku, cause.toString());
                return false;
            }
        };
    }

    static RuntimeException translate(Throwable cause, String what) {
        if (cause instanceof FeignException fe) {
            if (fe.status() == 409) {
                return new InsufficientInventoryException("Insufficient stock for " + what);
            }
            if (fe.status() == 404) {
                return new ProductNotFoundException("Unknown " + what);
            }
            if (fe.status() == 400) {
                return new IllegalArgumentException("Inventory rejected the request for " + what);
            }
        }
        log.error("Inventory service unavailable while handling {}: {}", what, cause.toString());
        return new InventoryUnavailableException("Inventory service is unavailable; please retry");
    }
}
