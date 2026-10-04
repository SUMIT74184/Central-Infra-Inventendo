package com.example.microservice1.Controller;

import com.example.microservice1.Repository.InventoryRepository;
import com.example.microservice1.model.Inventory;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

/** Platform-wide inventory statistics for super admins (across every tenant). */
@RestController
@RequiredArgsConstructor
public class AdminStatsController {

    private final InventoryRepository inventoryRepository;

    @GetMapping("/api/v1/inventory/admin/stats")
    public ResponseEntity<Map<String, Object>> getStats(@RequestHeader(value = "X-User-Roles", required = false) String roles) {
        if (roles == null || !Arrays.asList(roles.split(",")).contains("SUPER_ADMIN")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Super admins only"));
        }
        List<Inventory> rows = inventoryRepository.findAll();

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalSkus", rows.stream().map(i -> i.getTenantId() + "|" + i.getSku()).distinct().count());
        stats.put("totalUnits", rows.stream().mapToLong(i -> qty(i.getQuantity())).sum());
        stats.put("reservedUnits", rows.stream().mapToLong(i -> qty(i.getReservedQuantity())).sum());
        stats.put("stockValue", rows.stream().map(AdminStatsController::value).reduce(BigDecimal.ZERO, BigDecimal::add));
        stats.put("lowStock", rows.stream().filter(i -> i.getReorderLevel() != null && qty(i.getQuantity()) <= i.getReorderLevel()).count());
        stats.put("outOfStock", rows.stream().filter(i -> qty(i.getQuantity()) == 0).count());
        stats.put("tenants", rows.stream().map(Inventory::getTenantId).filter(Objects::nonNull).distinct().count());
        stats.put("byTenant", rows.stream()
                .filter(i -> i.getTenantId() != null)
                .collect(Collectors.groupingBy(Inventory::getTenantId))
                .entrySet().stream()
                .map(e -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("tenantId", e.getKey());
                    row.put("skus", e.getValue().stream().map(Inventory::getSku).distinct().count());
                    row.put("units", e.getValue().stream().mapToLong(i -> qty(i.getQuantity())).sum());
                    row.put("value", e.getValue().stream().map(AdminStatsController::value).reduce(BigDecimal.ZERO, BigDecimal::add));
                    return row;
                })
                .sorted(Comparator.comparing((Map<String, Object> r) -> (BigDecimal) r.get("value")).reversed())
                .limit(10)
                .toList());
        return ResponseEntity.ok(stats);
    }

    private static long qty(Integer q) {
        return q != null ? q : 0;
    }

    private static BigDecimal value(Inventory i) {
        return i.getUnitPrice() == null ? BigDecimal.ZERO : i.getUnitPrice().multiply(BigDecimal.valueOf(qty(i.getQuantity())));
    }
}
