package com.example.microservice1.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.LocalDateTime;

import java.math.BigDecimal;

//Represents database table structure


@Entity
@Table(name="Inventory",
        uniqueConstraints = @UniqueConstraint(name = "uk_inventory_tenant_sku", columnNames = {"tenant_id", "sku"}),
        indexes = {
        @Index(name = "idx_sku",columnList = "sku"),
        @Index(name = "idx_warehouse",columnList = "warehouse_id")
})

@EntityListeners(AuditingEntityListener.class)
@Data
@NoArgsConstructor
@AllArgsConstructor
public class Inventory {

    @Id
    @GeneratedValue()
    private Long id;

    // Unique per tenant (see @Table), not globally: two businesses may both use "SKU-001".
    @Column(nullable = false,length = 100)
    private String sku;

    @Column(nullable = false)
    private String productName;

    @Column(nullable = false)
    private Integer quantity;

    @Column(nullable = false)
    private String description;

    @Column(nullable = false)
    private Integer reservedQuantity=0;

    @Column(nullable = false)
    private Integer reorderLevel;

    @Column(nullable = false)
    private Integer maxStockLevel;

    @Column(nullable = false,precision = 10,scale = 2)
    private BigDecimal unitPrice;

    @Column(nullable = false)
    private String warehouseId;

    @Column(length = 100)
    private String warehouseName;

    @Column(length = 100)
    private String category;

    @Column(length=50)
    private String Location;

    @Column(nullable = false)
    private String tenantId;


    @CreatedDate
    @Column(nullable = false)
    private LocalDateTime createdAt;

    @LastModifiedDate
    @Column(nullable = false)
    private LocalDateTime updatedAt;

    private String inventoryStatus;

    /** True while a low-stock alert is outstanding, so the alert fires once per crossing. */
    @Column(nullable = false)
    private Boolean lowStockAlerted = false;


    @Version
    private Long version;

    public Integer getAvailableQuantity(){
        return (quantity != null ? quantity : 0) - (reservedQuantity != null ? reservedQuantity : 0);
    }

    public boolean isLowStock(){
        return (quantity != null ? quantity : 0) <= (reorderLevel != null ? reorderLevel : 0);
    }

    public enum inventoryStatus{
        ACTIVE,INACTIVE,DISCONTINUED
    }




}
