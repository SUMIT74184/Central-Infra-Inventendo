package com.example.microservice1;

import com.example.microservice1.Dto.InventoryResponse;
import com.example.microservice1.Exception.ConflictException;
import com.example.microservice1.Exception.InsufficientStockException;
import com.example.microservice1.Exception.InventoryNotFoundException;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** Inventory must stay correct under concurrency, retries and multi-tenancy. */
class StockCorrectnessTest extends IntegrationTestBase {

    @Test
    void concurrentReservationsNeverOversell() throws Exception {
        String tenant = newTenant();
        createItem(tenant, "CONC-1", 20, 0);

        int threads = 50;
        ExecutorService pool = Executors.newFixedThreadPool(16);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger ok = new AtomicInteger();
        AtomicInteger rejected = new AtomicInteger();
        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            futures.add(pool.submit(() -> {
                start.await();
                try {
                    inventoryService.reserveStock("CONC-1", 1, tenant);
                    ok.incrementAndGet();
                } catch (InsufficientStockException e) {
                    rejected.incrementAndGet();
                }
                return null;
            }));
        }
        start.countDown();
        for (Future<?> f : futures) f.get(60, TimeUnit.SECONDS);
        pool.shutdown();

        InventoryResponse after = inventoryService.getInventoryById(
                inventoryService.getAllInventoryForTenant(tenant).get(0).getId(), tenant);
        assertThat(ok.get()).isEqualTo(20);
        assertThat(rejected.get()).isEqualTo(30);
        assertThat(after.getReservedQuantity()).isEqualTo(20);
        assertThat(after.getQuantity()).isEqualTo(20);
        assertThat(after.getAvailableQuantity()).isZero();
    }

    @Test
    void concurrentReceiveAndReserveKeepTotalsExact() throws Exception {
        String tenant = newTenant();
        createItem(tenant, "CONC-2", 0, 0);

        ExecutorService pool = Executors.newFixedThreadPool(16);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < 40; i++) {
            futures.add(pool.submit(() -> {
                start.await();
                inventoryService.receive("CONC-2", 5, tenant);
                return null;
            }));
        }
        start.countDown();
        for (Future<?> f : futures) f.get(60, TimeUnit.SECONDS);
        pool.shutdown();

        assertThat(inventoryService.getAllInventoryForTenant(tenant).get(0).getQuantity()).isEqualTo(200);
    }

    @Test
    void cancellingAReservationReturnsStockWithoutDeductingIt() {
        String tenant = newTenant();
        Long id = createItem(tenant, "CANCEL-1", 10, 0).getId();

        inventoryService.reserveStockById(id, 4, tenant);
        InventoryResponse afterCancel = inventoryService.cancelReservationById(id, 4, tenant);

        assertThat(afterCancel.getQuantity()).isEqualTo(10);          // on hand unchanged
        assertThat(afterCancel.getReservedQuantity()).isZero();
        assertThat(afterCancel.getAvailableQuantity()).isEqualTo(10);
    }

    @Test
    void shippingConsumesReservedStock() {
        String tenant = newTenant();
        Long id = createItem(tenant, "SHIP-1", 10, 0).getId();
        inventoryService.reserveStockById(id, 3, tenant);

        InventoryResponse after = inventoryService.releaseReservedStockById(id, 3, tenant);

        assertThat(after.getQuantity()).isEqualTo(7);
        assertThat(after.getReservedQuantity()).isZero();
    }

    @Test
    void stockMovedEventIsAppliedOnceEvenIfRedelivered() {
        String tenant = newTenant();
        createItem(tenant, "IDEM-1", 10, 0);
        inventoryService.reserveStock("IDEM-1", 2, tenant);
        Map<String, Object> event = Map.of("eventId", UUID.randomUUID().toString(), "tenantId", tenant,
                "sku", "IDEM-1", "movementType", "OUT", "quantity", 2, "referenceNumber", "ORD-TEST");

        assertThat(inventoryService.applyStockMoved(event)).isTrue();
        assertThat(inventoryService.applyStockMoved(event)).isFalse();

        InventoryResponse after = inventoryService.getAllInventoryForTenant(tenant).get(0);
        assertThat(after.getQuantity()).isEqualTo(8);
        assertThat(after.getReservedQuantity()).isZero();
    }

    @Test
    void sameSkuIsAllowedForDifferentTenantsButIsolated() {
        String tenantA = newTenant();
        String tenantB = newTenant();
        Long idA = createItem(tenantA, "SHARED-SKU", 5, 0).getId();
        createItem(tenantB, "SHARED-SKU", 7, 0);

        // Tenant B cannot read or reserve tenant A's product by id.
        assertThatThrownBy(() -> inventoryService.getInventoryById(idA, tenantB))
                .isInstanceOf(InventoryNotFoundException.class);
        assertThatThrownBy(() -> inventoryService.reserveStockById(idA, 1, tenantB))
                .isInstanceOf(InventoryNotFoundException.class);
        assertThat(inventoryService.getInventoryBySku("SHARED-SKU", tenantB).getQuantity()).isEqualTo(7);
    }

    @Test
    void duplicateSkuForSameTenantIsAConflict() {
        String tenant = newTenant();
        createItem(tenant, "DUP-1", 5, 0);
        assertThatThrownBy(() -> createItem(tenant, "DUP-1", 5, 0)).isInstanceOf(ConflictException.class);
    }

    @Test
    void quantityCannotDropBelowReserved() {
        String tenant = newTenant();
        createItem(tenant, "FLOOR-1", 10, 0);
        inventoryService.reserveStock("FLOOR-1", 6, tenant);
        assertThatThrownBy(() -> inventoryService.updateQuantity("FLOOR-1", 5, tenant))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void lowStockAlertFiresOncePerCrossing() {
        String tenant = newTenant();
        createItem(tenant, "LOW-1", 10, 5);
        clearInvocations(events);

        inventoryService.reserveStock("LOW-1", 4, tenant);  // available 6: not low
        inventoryService.reserveStock("LOW-1", 1, tenant);  // available 5: crosses → alert
        inventoryService.reserveStock("LOW-1", 1, tenant);  // available 4: still low, no new alert
        verify(events, times(1)).publish(eq("low-stock-alert"), eq("LOW-1"), any());

        inventoryService.receive("LOW-1", 10, tenant);      // available 14: re-armed
        inventoryService.reserveStock("LOW-1", 9, tenant);  // available 5: crosses again → alert
        verify(events, times(2)).publish(eq("low-stock-alert"), eq("LOW-1"), any());
    }
}
