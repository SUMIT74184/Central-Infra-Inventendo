package org.app.movementmcs.Service;

import org.app.movementmcs.Dto.InventoryDTO;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;

import java.util.List;

@FeignClient(name = "inventory-service", url = "${inventory.service.url:http://inventory-service:8081}")
public interface InventoryClient {

    @GetMapping("/api/v1/inventory/all")
    List<InventoryDTO> getAllInventory(@RequestHeader("X-Tenant-ID") String tenantId);
    
    @GetMapping("/api/v1/inventory/tenants")
    List<String> getAllTenantIds();
}
