package com.example.microservice1;

import com.example.microservice1.Dto.procurement.PurchaseOrderDtos.*;
import com.example.microservice1.Dto.procurement.SupplierDtos.SupplierRequest;
import com.example.microservice1.Exception.ConflictException;
import com.example.microservice1.Service.PurchaseOrderService;
import com.example.microservice1.Service.SupplierService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** Suppliers → purchase order → goods receiving (with batches) → stock. */
class ProcurementTest extends IntegrationTestBase {

    @Autowired
    SupplierService suppliers;

    @Autowired
    PurchaseOrderService purchaseOrders;

    private Long supplier(String tenant) {
        return suppliers.create(new SupplierRequest("SUP-1", "Acme Traders", "Ravi", "ravi@example.com",
                "+91-9000000000", "Bhiwandi", "27AAAAA0000A1Z5", 30, 7, null, null), tenant).id();
    }

    private PurchaseOrderResponse orderedPo(String tenant, Long supplierId) {
        PurchaseOrderResponse draft = purchaseOrders.create(new PurchaseOrderRequest(supplierId, "1",
                LocalDate.now().plusDays(7), "first order", null, List.of(
                new LineRequest("RICE-25", 100, new BigDecimal("900.00")),
                new LineRequest("OIL-1L", 50, null))), tenant, "buyer@example.com");
        return purchaseOrders.submit(draft.id(), tenant);
    }

    @Test
    void fullPurchaseToStockFlow() {
        String tenant = newTenant();
        createItem(tenant, "RICE-25", 10, 20);
        createItem(tenant, "OIL-1L", 0, 5);
        PurchaseOrderResponse po = orderedPo(tenant, supplier(tenant));

        assertThat(po.status()).isEqualTo("ORDERED");
        assertThat(po.poNumber()).startsWith("PO-");
        // 100 x 900 + 50 x 12.50 (OIL-1L defaults to its unit price)
        assertThat(po.totalAmount()).isEqualByComparingTo("90625.00");

        Long riceLine = po.lines().get(0).id();
        Long oilLine = po.lines().get(1).id();

        // Partial receipt, rice in two batches.
        PurchaseOrderResponse partial = purchaseOrders.receive(po.id(), new ReceiveRequest("rcpt-1", List.of(
                new ReceiveLine(riceLine, 60, "B-001", LocalDate.now().plusMonths(6)),
                new ReceiveLine(riceLine, 20, "B-002", LocalDate.now().plusDays(10)))), tenant, "store@example.com");
        assertThat(partial.status()).isEqualTo("PARTIALLY_RECEIVED");
        assertThat(inventoryService.getInventoryBySku("RICE-25", tenant).getQuantity()).isEqualTo(90);

        // The same receipt submitted again (double click / retry) is applied once.
        purchaseOrders.receive(po.id(), new ReceiveRequest("rcpt-1", List.of(
                new ReceiveLine(riceLine, 60, "B-001", null))), tenant, "store@example.com");
        assertThat(inventoryService.getInventoryBySku("RICE-25", tenant).getQuantity()).isEqualTo(90);

        // Over-receipt is rejected and changes nothing.
        assertThatThrownBy(() -> purchaseOrders.receive(po.id(), new ReceiveRequest(null, List.of(
                new ReceiveLine(riceLine, 21, null, null))), tenant, null))
                .isInstanceOf(ConflictException.class);
        assertThat(inventoryService.getInventoryBySku("RICE-25", tenant).getQuantity()).isEqualTo(90);

        // Receive the rest.
        PurchaseOrderResponse done = purchaseOrders.receive(po.id(), new ReceiveRequest("rcpt-2", List.of(
                new ReceiveLine(riceLine, 20, "B-003", null),
                new ReceiveLine(oilLine, 50, "OIL-B1", LocalDate.now().plusYears(1)))), tenant, null);
        assertThat(done.status()).isEqualTo("RECEIVED");
        assertThat(done.receivedAt()).isNotNull();
        assertThat(inventoryService.getInventoryBySku("RICE-25", tenant).getQuantity()).isEqualTo(110);
        assertThat(inventoryService.getInventoryBySku("OIL-1L", tenant).getQuantity()).isEqualTo(50);

        // Batches and expiry.
        assertThat(purchaseOrders.batchesForSku("RICE-25", tenant))
                .extracting(StockReceiptResponse::batchNumber).containsExactlyInAnyOrder("B-001", "B-002", "B-003");
        assertThat(purchaseOrders.expiring(30, tenant))
                .extracting(StockReceiptResponse::batchNumber).containsExactly("B-002");
        assertThat(purchaseOrders.receipts(po.id(), tenant)).hasSize(4);

        // Each received line is announced for the movement ledger.
        verify(events, atLeast(4)).publish(eq("stock-received"), any(), any(Map.class));
    }

    @Test
    void cannotReceiveAgainstDraftOrCancelledOrders() {
        String tenant = newTenant();
        createItem(tenant, "RICE-25", 0, 0);
        createItem(tenant, "OIL-1L", 0, 0);
        Long supplierId = supplier(tenant);
        PurchaseOrderResponse draft = purchaseOrders.create(new PurchaseOrderRequest(supplierId, "1", null, null, null,
                List.of(new LineRequest("RICE-25", 5, BigDecimal.ONE))), tenant, null);

        assertThatThrownBy(() -> purchaseOrders.receive(draft.id(), new ReceiveRequest(null, List.of(
                new ReceiveLine(draft.lines().get(0).id(), 1, null, null))), tenant, null))
                .isInstanceOf(ConflictException.class).hasMessageContaining("submit it first");

        purchaseOrders.submit(draft.id(), tenant);
        purchaseOrders.cancel(draft.id(), tenant);
        assertThatThrownBy(() -> purchaseOrders.receive(draft.id(), new ReceiveRequest(null, List.of(
                new ReceiveLine(draft.lines().get(0).id(), 1, null, null))), tenant, null))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void purchaseOrderLinesMustBeKnownSkusOfThisTenant() {
        String tenant = newTenant();
        String other = newTenant();
        createItem(other, "ELSEWHERE", 1, 0);
        Long supplierId = supplier(tenant);

        assertThatThrownBy(() -> purchaseOrders.create(new PurchaseOrderRequest(supplierId, "1", null, null, null,
                List.of(new LineRequest("ELSEWHERE", 5, BigDecimal.ONE))), tenant, null))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Unknown SKU");
    }

    @Test
    void supplierCodesAreUniquePerTenant() {
        String tenant = newTenant();
        supplier(tenant);
        assertThatThrownBy(() -> supplier(tenant)).isInstanceOf(ConflictException.class);
        supplier(newTenant()); // same code, other tenant: fine
    }
}
