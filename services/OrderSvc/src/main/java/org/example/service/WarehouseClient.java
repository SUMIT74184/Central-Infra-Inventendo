package org.example.service;

import org.example.dto.WarehouseDTO;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;

import java.util.List;

@FeignClient(name = "warehouse-service", url = "${warehouse.service.url:http://warehousemcs:8088}")
public interface WarehouseClient {

    @GetMapping("/api/v1/warehouses/available")
    List<WarehouseDTO> getAvailableWarehouses(@RequestHeader("X-Tenant-ID") String tenantId);
    
    @GetMapping("/api/v1/warehouses")
    List<WarehouseDTO> getAllWarehouses(@RequestHeader("X-Tenant-ID") String tenantId);
}
