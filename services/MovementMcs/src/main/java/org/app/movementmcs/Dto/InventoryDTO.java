package org.app.movementmcs.Dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InventoryDTO {
    private Long id;
    private String sku;
    private String tenantId;
    private String warehouseId;
    private String warehouseName;
    private Integer quantity;
    private Integer reorderLevel;
    private Integer maxStockLevel;
    private String inventoryStatus;
}
