package org.example.billingpayment.Service;

import org.example.billingpayment.Dto.OrderDto;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;

/**
 * Feign client to communicate with OrderSvc.
 * Used during Workflow A to fetch order details + line items
 * so invoices can be generated with proper InvoiceItems.
 */
@FeignClient(
        name = "order-service",
        url = "${order.service.url}",
        fallback = OrderClientFallback.class
)
public interface OrderClient {

    @GetMapping("/api/orders/{id}")
    OrderDto getOrderById(
            @PathVariable("id") Long id,
            @RequestHeader("X-Tenant-Id") String tenantId
    );

    @GetMapping("/api/orders/number/{orderNumber}")
    OrderDto getOrderByNumber(
            @PathVariable("orderNumber") String orderNumber,
            @RequestHeader("X-Tenant-Id") String tenantId
    );
}
