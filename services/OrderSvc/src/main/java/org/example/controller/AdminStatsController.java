package org.example.controller;

import lombok.RequiredArgsConstructor;
import org.example.model.Order;
import org.example.repository.OrderRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/** Platform-wide order statistics for super admins (across every tenant). */
@RestController
@RequiredArgsConstructor
public class AdminStatsController {

    private static final Set<Order.OrderStatus> NOT_SOLD = EnumSet.of(Order.OrderStatus.CANCELLED, Order.OrderStatus.FAILED);

    private final OrderRepository orderRepository;

    @GetMapping("/api/orders/admin/stats")
    public ResponseEntity<Map<String, Object>> getStats(@RequestHeader(value = "X-User-Roles", required = false) String roles) {
        if (roles == null || !Arrays.asList(roles.split(",")).contains("SUPER_ADMIN")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Super admins only"));
        }
        List<Order> orders = orderRepository.findAll();
        LocalDateTime now = LocalDateTime.now();
        LocalDate today = now.toLocalDate();

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalOrders", orders.size());
        stats.put("ordersToday", orders.stream().filter(o -> o.getCreatedAt() != null && o.getCreatedAt().toLocalDate().equals(today)).count());
        stats.put("orders7d", countSince(orders, now.minusDays(7)));
        stats.put("orders30d", countSince(orders, now.minusDays(30)));
        stats.put("previousOrders30d", orders.stream().filter(o -> between(o, now.minusDays(60), now.minusDays(30))).count());
        stats.put("gmvTotal", gmv(orders));
        stats.put("gmv30d", gmv(orders.stream().filter(o -> between(o, now.minusDays(30), now)).toList()));
        stats.put("previousGmv30d", gmv(orders.stream().filter(o -> between(o, now.minusDays(60), now.minusDays(30))).toList()));
        stats.put("pending", orders.stream().filter(o -> o.getStatus() == Order.OrderStatus.PENDING).count());

        Map<String, Long> byStatus = new TreeMap<>();
        orders.forEach(o -> byStatus.merge(String.valueOf(o.getStatus()), 1L, Long::sum));
        stats.put("byStatus", byStatus);

        List<Map<String, Object>> daily = new ArrayList<>();
        for (int i = 29; i >= 0; i--) {
            LocalDate day = today.minusDays(i);
            List<Order> onDay = orders.stream().filter(o -> o.getCreatedAt() != null && o.getCreatedAt().toLocalDate().equals(day)).toList();
            Map<String, Object> point = new LinkedHashMap<>();
            point.put("date", day.toString());
            point.put("orders", onDay.size());
            point.put("gmv", gmv(onDay));
            daily.add(point);
        }
        stats.put("daily", daily);

        stats.put("byTenant", orders.stream()
                .filter(o -> o.getTenantId() != null)
                .collect(Collectors.groupingBy(Order::getTenantId))
                .entrySet().stream()
                .map(e -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("tenantId", e.getKey());
                    row.put("orders", e.getValue().size());
                    row.put("gmv", gmv(e.getValue()));
                    return row;
                })
                .sorted(Comparator.comparing((Map<String, Object> r) -> (BigDecimal) r.get("gmv")).reversed())
                .limit(10)
                .toList());
        return ResponseEntity.ok(stats);
    }

    private static long countSince(List<Order> orders, LocalDateTime from) {
        return orders.stream().filter(o -> o.getCreatedAt() != null && o.getCreatedAt().isAfter(from)).count();
    }

    private static boolean between(Order o, LocalDateTime from, LocalDateTime to) {
        return o.getCreatedAt() != null && o.getCreatedAt().isAfter(from) && !o.getCreatedAt().isAfter(to);
    }

    private static BigDecimal gmv(List<Order> orders) {
        return orders.stream()
                .filter(o -> !NOT_SOLD.contains(o.getStatus()))
                .map(o -> o.getTotalAmount() != null ? o.getTotalAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
