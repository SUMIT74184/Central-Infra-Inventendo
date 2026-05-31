package org.app.movementmcs.Dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WarehouseDTO {
    private Long id;
    private String warehouseCode;
    private String name;
    private String location;
    private String address;
    private String city;
    private String state;
    private String country;
    private String zipCode;
    private String managerName;
    private String contactNumber;
    private String email;
    private Double capacity;
    private Double currentUtilization;
    private String status;
    private Integer zonesCount;
    private String tenantId;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private Boolean active;
}
