package org.example.warehousemcs.controller;

import lombok.RequiredArgsConstructor;
import org.example.warehousemcs.model.Warehouse;
import org.example.warehousemcs.repository.WarehouseRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.util.*;
import java.util.stream.Collectors;

/** Platform-wide warehouse statistics for super admins (across every tenant). */
@RestController
@RequiredArgsConstructor
public class AdminStatsController {

    private final WarehouseRepository warehouseRepository;

    @GetMapping("/api/v1/warehouses/admin/stats")
    public ResponseEntity<Map<String, Object>> getStats(@RequestHeader(value = "X-User-Roles", required = false) String roles) {
        if (roles == null || !Arrays.asList(roles.split(",")).contains("SUPER_ADMIN")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Super admins only"));
        }
        List<Warehouse> all = warehouseRepository.findAll();

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("total", all.size());
        stats.put("active", all.stream().filter(w -> !Boolean.FALSE.equals(w.getActive())).count());
        stats.put("totalCapacity", all.stream().mapToDouble(w -> w.getCapacity() != null ? w.getCapacity() : 0).sum());
        stats.put("avgUtilization", all.stream().mapToDouble(AdminStatsController::utilization).average().orElse(0));
        stats.put("overloaded", all.stream().filter(w -> utilization(w) > 85).count());
        stats.put("tenants", all.stream().map(Warehouse::getTenantId).filter(Objects::nonNull).distinct().count());
        stats.put("mostUtilized", all.stream()
                .sorted(Comparator.comparingDouble(AdminStatsController::utilization).reversed())
                .limit(8)
                .map(w -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("name", w.getName());
                    row.put("code", w.getWarehouseCode());
                    row.put("tenantId", w.getTenantId());
                    row.put("utilization", Math.round(utilization(w)));
                    row.put("capacity", w.getCapacity());
                    return row;
                })
                .collect(Collectors.toList()));
        return ResponseEntity.ok(stats);
    }

    private static double utilization(Warehouse w) {
        return w.getCurrentUtilization() != null ? w.getCurrentUtilization() : 0;
    }
}
