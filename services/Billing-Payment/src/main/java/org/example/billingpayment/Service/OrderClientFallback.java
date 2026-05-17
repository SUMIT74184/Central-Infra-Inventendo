package org.example.billingpayment.Service;

import lombok.extern.slf4j.Slf4j;
import org.example.billingpayment.Dto.OrderDto;
import org.springframework.stereotype.Component;

/**
 * Fallback for OrderClient when OrderSvc is unavailable.
 * Returns null so the caller can handle gracefully (invoice
 * will be generated without line items instead of failing entirely).
 */
@Component
@Slf4j
public class OrderClientFallback implements OrderClient {

    @Override
    public OrderDto getOrderById(Long id, String tenantId) {
        log.warn("OrderService unavailable — fallback for getOrderById({})", id);
        return null;
    }

    @Override
    public OrderDto getOrderByNumber(String orderNumber, String tenantId) {
        log.warn("OrderService unavailable — fallback for getOrderByNumber({})", orderNumber);
        return null;
    }
}
