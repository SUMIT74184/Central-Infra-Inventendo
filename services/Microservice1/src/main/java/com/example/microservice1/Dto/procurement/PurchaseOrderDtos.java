package com.example.microservice1.Dto.procurement;

import com.example.microservice1.model.PurchaseOrder;
import com.example.microservice1.model.PurchaseOrderLine;
import com.example.microservice1.model.StockReceipt;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public final class PurchaseOrderDtos {

    private PurchaseOrderDtos() {
    }

    public record LineRequest(
            @NotBlank(message = "SKU is required") String sku,
            @NotNull(message = "Quantity is required") @Min(value = 1, message = "Quantity must be at least 1") Integer quantity,
            /* Defaults to the SKU's unit price when omitted. */
            @DecimalMin(value = "0.0", message = "Unit cost cannot be negative") BigDecimal unitCost) {
    }

    public record PurchaseOrderRequest(
            @NotNull(message = "Supplier is required") Long supplierId,
            @NotBlank(message = "Warehouse is required") String warehouseId,
            LocalDate expectedDate,
            @Size(max = 1000) String notes,
            @Size(min = 3, max = 3) String currency,
            @NotEmpty(message = "Add at least one line") @Valid List<LineRequest> lines) {
    }

    public record ReceiveLine(
            @NotNull(message = "lineId is required") Long lineId,
            @NotNull(message = "Quantity is required") @Min(value = 1, message = "Quantity must be at least 1") Integer quantity,
            @Size(max = 100) String batchNumber,
            LocalDate expiryDate) {
    }

    /**
     * @param receiptKey optional client-generated id (e.g. a UUID). Sending the same receipt twice
     *                   (double click, retry after timeout) then adds the stock only once.
     */
    public record ReceiveRequest(
            @Size(max = 100) String receiptKey,
            @NotEmpty(message = "Add at least one line to receive") @Valid List<ReceiveLine> lines) {
    }

    public record LineResponse(
            Long id, String sku, String productName, int quantityOrdered, int quantityReceived,
            int quantityOutstanding, BigDecimal unitCost, BigDecimal lineTotal) {

        static LineResponse from(PurchaseOrderLine l) {
            return new LineResponse(l.getId(), l.getSku(), l.getProductName(), l.getQuantityOrdered(),
                    l.getQuantityReceived(), l.getQuantityOutstanding(), l.getUnitCost(),
                    l.getUnitCost().multiply(BigDecimal.valueOf(l.getQuantityOrdered())));
        }
    }

    public record PurchaseOrderResponse(
            Long id, String poNumber, Long supplierId, String supplierName, String warehouseId,
            String status, LocalDate expectedDate, String notes, String currency, BigDecimal totalAmount,
            String createdBy, LocalDateTime orderedAt, LocalDateTime receivedAt,
            LocalDateTime createdAt, LocalDateTime updatedAt, List<LineResponse> lines) {

        public static PurchaseOrderResponse from(PurchaseOrder po) {
            return new PurchaseOrderResponse(po.getId(), po.getPoNumber(), po.getSupplier().getId(),
                    po.getSupplier().getName(), po.getWarehouseId(), po.getStatus().name(), po.getExpectedDate(),
                    po.getNotes(), po.getCurrency(), po.getTotalAmount(), po.getCreatedBy(), po.getOrderedAt(),
                    po.getReceivedAt(), po.getCreatedAt(), po.getUpdatedAt(),
                    po.getLines().stream().map(LineResponse::from).toList());
        }
    }

    public record StockReceiptResponse(
            Long id, Long purchaseOrderId, Long purchaseOrderLineId, String sku, String warehouseId,
            int quantity, BigDecimal unitCost, String batchNumber, LocalDate expiryDate,
            String receivedBy, LocalDateTime receivedAt) {

        public static StockReceiptResponse from(StockReceipt r) {
            return new StockReceiptResponse(r.getId(), r.getPurchaseOrderId(), r.getPurchaseOrderLineId(),
                    r.getSku(), r.getWarehouseId(), r.getQuantity(), r.getUnitCost(), r.getBatchNumber(),
                    r.getExpiryDate(), r.getReceivedBy(), r.getReceivedAt());
        }
    }
}
