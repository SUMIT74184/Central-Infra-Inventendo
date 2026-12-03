package org.example.service;

import lombok.*;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class OrderEventProducer {

    private static final String ORDER_CREATED_TOPIC = "order-created";
    private static final String ORDER_CANCELLED_TOPIC = "order-cancelled";
    private static final String ORDER_STATUS_CHANGED_TOPIC = "order-status-changed";

    private final KafkaTemplate<String, Object> kafkaTemplate;

    /** A new, confirmed order (stock reserved). Consumed by billing, warehouse routing and workflows. */
    public void publishOrderCreatedEvent(org.example.model.Order order, List<OrderItemEvent> items) {
        OrderEvent event = OrderEvent.builder()
                .orderId(order.getId())
                .orderNumber(order.getOrderNumber())
                .eventType("ORDER_CREATED")
                .status(order.getStatus().name())
                .tenantId(order.getTenantId())
                .userId(order.getCustomerId() != null ? order.getCustomerId().toString() : null)
                .amount(order.getTotalAmount())
                .currency("INR")
                .warehouseId(order.getWarehouseId())
                .items(items)
                .shippingAddress(order.getShippingAddress())
                .build();
        send(ORDER_CREATED_TOPIC, order.getOrderNumber(), event);
    }

    public void publishOrderCancelledEvent(Long orderId, String orderNumber,
                                           String tenantId, String reason) {
        try {
            OrderEvent event = OrderEvent.builder()
                    .orderId(orderId)
                    .orderNumber(orderNumber)
                    .eventType("ORDER_CANCELLED")
                    .status("CANCELLED")
                    .tenantId(tenantId)
                    .reason(reason)
                    .build();

            kafkaTemplate.send(ORDER_CANCELLED_TOPIC, orderNumber, event);
            log.info("Published ORDER_CANCELLED event for order: {}", orderNumber);
        } catch (Exception e) {
            log.error("Error publishing order cancelled event", e);
        }
    }

    /**
     * Status change of an existing order. Published to its own topic: on "order-created" every status
     * change looked like a new order to billing, warehouse routing and workflows.
     */
    public void publishOrderStatusChangedEvent(org.example.model.Order order, List<OrderItemEvent> items) {
        OrderEvent event = OrderEvent.builder()
                .orderId(order.getId())
                .orderNumber(order.getOrderNumber())
                .eventType("ORDER_STATUS_CHANGED")
                .status(order.getStatus().name())
                .tenantId(order.getTenantId())
                .warehouseId(order.getWarehouseId())
                .items(items)
                .shippingAddress(order.getShippingAddress())
                .build();
        send(ORDER_STATUS_CHANGED_TOPIC, order.getOrderNumber(), event);
    }

    private void send(String topic, String key, Object event) {
        kafkaTemplate.send(topic, key, event).whenComplete((result, ex) -> {
            if (ex != null) {
                log.error("Failed to publish {} event for order {}", topic, key, ex);
            } else {
                log.info("Published {} event for order {}", topic, key);
            }
        });
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrderEvent {
        private Long orderId;
        private String orderNumber;
        private String eventType;
        private String status;
        private String tenantId;
        private String warehouseId;
        private String userId;
        private BigDecimal amount;
        private String currency;
        private String reason;
        private String description;
        private List<OrderItemEvent> items;
        private String shippingAddress;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrderItemEvent {
        private Long productId;
        private String productSku;
        private Integer quantity;
    }
}
