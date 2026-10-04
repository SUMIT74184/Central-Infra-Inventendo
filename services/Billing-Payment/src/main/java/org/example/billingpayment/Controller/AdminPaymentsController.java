package org.example.billingpayment.Controller;

import lombok.RequiredArgsConstructor;
import org.example.billingpayment.Model.Payment;
import org.example.billingpayment.Repository.PaymentRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Platform payment ledger for super admins. Subscription payments are the ones whose
 * orderId starts with "SUB-" (created by the plan checkout); the rest are tenant order payments.
 */
@RestController
@RequiredArgsConstructor
public class AdminPaymentsController {

    private final PaymentRepository paymentRepository;

    @GetMapping("/api/billing/admin/payments")
    public ResponseEntity<Map<String, Object>> getPayments(
            @RequestParam(defaultValue = "200") int limit,
            @RequestHeader(value = "X-User-Roles", required = false) String roles) {
        if (roles == null || !Arrays.asList(roles.split(",")).contains("SUPER_ADMIN")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Super admins only"));
        }
        List<Payment> payments = paymentRepository.findAll().stream()
                .sorted(Comparator.comparing(Payment::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        Map<String, Long> byStatus = new TreeMap<>();
        payments.forEach(p -> byStatus.merge(String.valueOf(p.getStatus()), 1L, Long::sum));

        // Collected amount per month (successful payments only), oldest first
        DateTimeFormatter month = DateTimeFormatter.ofPattern("yyyy-MM");
        Map<String, BigDecimal> byMonth = new TreeMap<>();
        payments.stream()
                .filter(p -> p.getStatus() == Payment.PaymentStatus.SUCCESS && p.getCreatedAt() != null)
                .forEach(p -> byMonth.merge(p.getCreatedAt().format(month), amount(p), BigDecimal::add));

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("totalPayments", payments.size());
        response.put("collected", sum(payments.stream().filter(p -> p.getStatus() == Payment.PaymentStatus.SUCCESS).toList()));
        response.put("refunded", sum(payments.stream().filter(p -> p.getStatus() == Payment.PaymentStatus.REFUNDED).toList()));
        response.put("pending", sum(payments.stream().filter(p -> p.getStatus() == Payment.PaymentStatus.INITIATED || p.getStatus() == Payment.PaymentStatus.PENDING).toList()));
        response.put("subscriptionPayments", payments.stream().filter(AdminPaymentsController::isSubscription).count());
        response.put("byStatus", byStatus);
        response.put("collectedByMonth", byMonth.entrySet().stream()
                .map(e -> Map.<String, Object>of("month", e.getKey(), "amount", e.getValue())).toList());
        response.put("payments", payments.stream().limit(Math.max(1, Math.min(limit, 1000))).map(p -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", p.getId());
            row.put("orderId", p.getOrderId());
            row.put("tenantId", p.getTenantId());
            row.put("amount", amount(p));
            row.put("currency", p.getCurrency());
            row.put("gateway", p.getGateway());
            row.put("status", p.getStatus());
            row.put("type", isSubscription(p) ? "SUBSCRIPTION" : "ORDER");
            row.put("createdAt", p.getCreatedAt() != null ? p.getCreatedAt().toString() : null);
            return row;
        }).toList());
        return ResponseEntity.ok(response);
    }

    private static boolean isSubscription(Payment p) {
        return p.getOrderId() != null && p.getOrderId().startsWith("SUB-");
    }

    private static BigDecimal amount(Payment p) {
        return p.getAmount() != null ? p.getAmount() : BigDecimal.ZERO;
    }

    private static BigDecimal sum(List<Payment> payments) {
        return payments.stream().map(AdminPaymentsController::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
