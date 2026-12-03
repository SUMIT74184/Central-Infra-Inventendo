package com.example.microservice1.Dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import com.example.microservice1.model.Inventory;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.fasterxml.jackson.datatype.jsr310.ser.LocalDateTimeSerializer;
import com.fasterxml.jackson.datatype.jsr310.deser.LocalDateTimeDeserializer;

// Derived getters (productId, price, inStock) are serialized for API clients but have no setters;
// ignoring unknown properties lets cached copies be read back from Redis.
@JsonIgnoreProperties(ignoreUnknown = true)
@Data
@AllArgsConstructor
@NoArgsConstructor
public class InventoryResponse {
    private Long id;
    private String sku;
    private String productName;
    private Integer quantity;
    private String Description;
    private Integer reservedQuantity;
    private Integer availableQuantity;
    private Integer reorderLevel;
    private Integer maxStockLevel;
    private BigDecimal unitPrice;
    private String warehouseId;
    private String warehouseName;
    private String category;
    private String location;
    private String status;
    private boolean Lowstock;
    private String inventoryStatus;
    private String tenantId;
    
    @JsonSerialize(using = LocalDateTimeSerializer.class)
    @JsonDeserialize(using = LocalDateTimeDeserializer.class)
    private LocalDateTime createdAt;
    
    @JsonSerialize(using = LocalDateTimeSerializer.class)
    @JsonDeserialize(using = LocalDateTimeDeserializer.class)
    private LocalDateTime updatedAt;

    public Long getProductId() {
        return id;
    }

    public java.math.BigDecimal getPrice() {
        return unitPrice;
    }

    public boolean isInStock() {
        return availableQuantity != null && availableQuantity > 0;
    }

    public static InventoryResponse fromEntity(Inventory inventory){
        InventoryResponse response =  new InventoryResponse();
        response.setId(inventory.getId());
        response.setSku(inventory.getSku());
        response.setDescription(inventory.getDescription());
        response.setProductName(inventory.getProductName());
        response.setQuantity(inventory.getQuantity());
        response.setReservedQuantity(inventory.getReservedQuantity());
        response.setAvailableQuantity(inventory.getAvailableQuantity());
        response.setReorderLevel(inventory.getReorderLevel());
        response.setMaxStockLevel(inventory.getMaxStockLevel());
        response.setUnitPrice(inventory.getUnitPrice());
        response.setWarehouseId(inventory.getWarehouseId());
        response.setWarehouseName(inventory.getWarehouseName());
        response.setCategory(inventory.getCategory());
        response.setLocation(inventory.getLocation());
        response.setTenantId(inventory.getTenantId());
        response.setLowstock(inventory.isLowStock());
        response.setInventoryStatus(inventory.getInventoryStatus());
        response.setCreatedAt(inventory.getCreatedAt());
        response.setUpdatedAt(inventory.getUpdatedAt());

        // Calculate and set status with null checks
        Integer qty = inventory.getQuantity() != null ? inventory.getQuantity() : 0;
        Integer reorder = inventory.getReorderLevel() != null ? inventory.getReorderLevel() : 0;
        Integer max = inventory.getMaxStockLevel() != null ? inventory.getMaxStockLevel() : 100;

        if (qty == 0) {
            response.setStatus("OUT_OF_STOCK");
        } else if (qty <= reorder) {
            response.setStatus("LOW_STOCK");
        } else if (qty > max) {
            response.setStatus("OVERSTOCK");
        } else {
            response.setStatus("NORMAL");
        }

        return response;

    }




}
