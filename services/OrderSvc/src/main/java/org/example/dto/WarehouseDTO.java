package org.example.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WarehouseDTO {
    private String id;
    private String warehouseCode;
    private String name;
    private String tenantId;
    private boolean active;
    private Integer capacity;
    private Integer currentUtilization;
}
