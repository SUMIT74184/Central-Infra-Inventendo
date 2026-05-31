package org.app.movementmcs.Service;

import org.app.movementmcs.Dto.WarehouseDTO;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;

@FeignClient(name = "warehouse-service", url = "${warehouse.service.url:http://warehousemcs:8088}")
public interface WarehouseClient {

    @GetMapping("/api/v1/warehouses/{id}")
    WarehouseDTO getWarehouseById(
            @PathVariable("id") Long id,
            @RequestHeader("X-Tenant-Id") String tenantId
    );
}
