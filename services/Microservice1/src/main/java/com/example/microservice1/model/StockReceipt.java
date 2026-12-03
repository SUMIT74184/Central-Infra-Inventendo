package com.example.microservice1.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * One received quantity of a SKU (goods receiving), with its batch/lot number and expiry date.
 *
 * Quantities here are what was received per batch. On-hand stock is still tracked per SKU on
 * {@link Inventory}; picking does not yet consume specific batches (no FIFO/FEFO allocation).
 */
@Entity
@Table(name = "stock_receipts",
        uniqueConstraints = @UniqueConstraint(name = "uk_receipt_tenant_key", columnNames = {"tenant_id", "receipt_key"}))
@Getter
@Setter
@NoArgsConstructor
public class StockReceipt {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tenant_id", nullable = false)
    private String tenantId;

    /** Idempotency key: the same receipt submitted twice is applied once. */
    @Column(name = "receipt_key", nullable = false, length = 150)
    private String receiptKey;

    @Column(name = "purchase_order_id")
    private Long purchaseOrderId;

    @Column(name = "purchase_order_line_id")
    private Long purchaseOrderLineId;

    @Column(nullable = false, length = 100)
    private String sku;

    @Column(nullable = false)
    private String warehouseId;

    @Column(nullable = false)
    private Integer quantity;

    @Column(precision = 12, scale = 2)
    private BigDecimal unitCost;

    @Column(length = 100)
    private String batchNumber;

    private LocalDate expiryDate;

    private String receivedBy;

    @Column(nullable = false)
    private LocalDateTime receivedAt;

    @PrePersist
    void onCreate() {
        if (receivedAt == null) receivedAt = LocalDateTime.now();
    }
}
