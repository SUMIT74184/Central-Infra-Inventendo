package org.example.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.dto.*;
import org.example.exception.InsufficientInventoryException;
import org.example.exception.InvalidOrderStateException;
import org.example.exception.OrderNotFoundException;
import org.example.model.Order;
import org.example.model.Order.OrderStatus;
import org.example.model.OrderItem;
import org.example.repository.OrderRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Orders and their stock reservations.
 *
 * Lifecycle and stock effect (stock lives in the inventory service):
 *
 *   create     → every line is reserved (available stock drops). If any line cannot be reserved,
 *                the lines already reserved are given back and the order is FAILED.     PENDING → CONFIRMED | FAILED
 *   PROCESSING → the movement service records an OUT movement per line and inventory deducts
 *                the shipped units from on-hand and reserved.                          CONFIRMED → PROCESSING
 *   cancel     → reservations are given back; only before stock has left (PENDING/CONFIRMED).
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class OrderService {

    /** Allowed manual status changes. Cancellation has its own path because it must return stock. */
    static final Map<OrderStatus, Set<OrderStatus>> TRANSITIONS = Map.of(
            // PENDING only exists while reserving (or for orders that never reserved): it can only be cancelled.
            OrderStatus.PENDING, EnumSet.of(OrderStatus.CANCELLED),
            OrderStatus.CONFIRMED, EnumSet.of(OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.CANCELLED),
            OrderStatus.PROCESSING, EnumSet.of(OrderStatus.SHIPPED),
            OrderStatus.SHIPPED, EnumSet.of(OrderStatus.DELIVERED),
            OrderStatus.DELIVERED, EnumSet.noneOf(OrderStatus.class),
            OrderStatus.CANCELLED, EnumSet.noneOf(OrderStatus.class),
            OrderStatus.FAILED, EnumSet.noneOf(OrderStatus.class));

    private final OrderRepository orderRepository;
    private final InventoryClient inventoryClient;
    private final TenantClient tenantClient;
    private final OrderEventProducer eventProducer;

    public OrderResponse createOrder(OrderRequest request, String tenantId) {
        log.info("Creating order for customer: {}", request.getCustomerId());

        if (request.getTenantId() != null && !request.getTenantId().isBlank()) {
            TenantValidationResponse tenant = tenantClient.validateTenant(request.getTenantId());
            if (!tenant.isValid()) {
                throw new InvalidOrderStateException(
                        "Tenant '" + request.getTenantId() + "' is not active. Status: " + tenant.getStatus());
            }
        }

        // Price and name come from inventory (tenant-scoped), never from the client.
        List<OrderItem> orderItems = request.getItems().stream()
                .map(item -> processOrderItem(item, tenantId))
                .collect(Collectors.toList());

        BigDecimal totalAmount = orderItems.stream()
                .map(OrderItem::getTotalPrice)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        Order order = Order.builder()
                .orderNumber(generateOrderNumber())
                .customerId(request.getCustomerId())
                .customerName(request.getCustomerName())
                .customerEmail(request.getCustomerEmail())
                .status(OrderStatus.PENDING)
                .totalAmount(totalAmount)
                .shippingAddress(request.getShippingAddress())
                .billingAddress(request.getBillingAddress())
                .warehouseId(request.getWarehouseId())
                .priority(request.getPriority() != null ? request.getPriority() : "NORMAL")
                .notes(request.getNotes())
                .tenantId(tenantId)
                .build();

        orderItems.forEach(item -> {
            item.setOrder(order);
            order.getOrderItems().add(item);
        });

        Order savedOrder = orderRepository.save(order);

        try {
            reserveAll(savedOrder);
        } catch (RuntimeException e) {
            savedOrder.setStatus(OrderStatus.FAILED);
            orderRepository.save(savedOrder);
            log.warn("Order {} failed: {}", savedOrder.getOrderNumber(), e.getMessage());
            throw e;
        }

        savedOrder.setStatus(OrderStatus.CONFIRMED);
        orderRepository.save(savedOrder);
        eventProducer.publishOrderCreatedEvent(savedOrder, toItemEvents(savedOrder));
        return mapToResponse(savedOrder);
    }

    private OrderItem processOrderItem(OrderItemRequest itemRequest, String tenantId) {
        InventoryResponse inventory = inventoryClient.getInventory(itemRequest.getProductId(), tenantId);

        if (inventory.getAvailableQuantity() == null || inventory.getAvailableQuantity() < itemRequest.getQuantity()) {
            throw new InsufficientInventoryException(
                    "Insufficient inventory for product: " + inventory.getProductName()
                            + " (requested " + itemRequest.getQuantity() + ", available " + inventory.getAvailableQuantity() + ")");
        }

        BigDecimal totalPrice = inventory.getPrice().multiply(BigDecimal.valueOf(itemRequest.getQuantity()));
        return OrderItem.builder()
                .productId(itemRequest.getProductId())
                .productName(inventory.getProductName())
                .productSku(inventory.getSku())
                .quantity(itemRequest.getQuantity())
                .unitPrice(inventory.getPrice())
                .totalPrice(totalPrice)
                .build();
    }

    /**
     * Reserves every line. All-or-nothing: if a line fails, the lines reserved so far are given back
     * before the error is rethrown, so no stock stays locked by a failed order.
     */
    private void reserveAll(Order order) {
        List<OrderItem> reserved = new ArrayList<>();
        try {
            for (OrderItem item : order.getOrderItems()) {
                inventoryClient.reserveInventory(item.getProductId(), item.getQuantity(), order.getTenantId());
                reserved.add(item);
            }
        } catch (RuntimeException e) {
            giveBack(order.getTenantId(), reserved);
            throw e;
        }
    }

    private void giveBack(String tenantId, List<OrderItem> items) {
        for (OrderItem item : items) {
            try {
                inventoryClient.cancelReservation(item.getProductId(), item.getQuantity(), tenantId);
            } catch (RuntimeException e) {
                // Leaves units reserved until someone corrects it; logged loudly so it can be found.
                log.error("RESERVATION LEAK: could not give back {} x product {} for tenant {}: {}",
                        item.getQuantity(), item.getProductId(), tenantId, e.getMessage());
            }
        }
    }

    public OrderResponse getOrderById(Long id, String tenantId) {
        return mapToResponse(findForTenant(id, tenantId));
    }

    public List<OrderResponse> getAllOrders(String tenantId) {
        return orderRepository.findByTenantId(tenantId).stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    public OrderResponse getOrderByNumber(String orderNumber, String tenantId) {
        Order order = orderRepository.findByOrderNumberAndTenantId(orderNumber, tenantId)
                .orElseThrow(() -> new OrderNotFoundException("Order not found:" + orderNumber + " for tenant: " + tenantId));
        return mapToResponse(order);
    }

    public List<OrderResponse> getOrdersByCustomerId(Long customerId, String tenantId) {
        return orderRepository.findByCustomerIdAndTenantId(customerId, tenantId).stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public OrderResponse updateOrderStatus(Long id, String status, String tenantId) {
        OrderStatus newStatus;
        try {
            newStatus = OrderStatus.valueOf(status.toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Unknown order status: " + status);
        }
        if (newStatus == OrderStatus.CANCELLED) {
            cancelOrder(id, tenantId);
            return getOrderById(id, tenantId);
        }

        Order order = findForTenant(id, tenantId);
        if (order.getStatus() == newStatus) {
            return mapToResponse(order);
        }
        if (!TRANSITIONS.getOrDefault(order.getStatus(), Set.of()).contains(newStatus)) {
            throw new InvalidOrderStateException(
                    "Cannot change order " + order.getOrderNumber() + " from " + order.getStatus() + " to " + newStatus);
        }

        order.setStatus(newStatus);
        Order updatedOrder = orderRepository.save(order);
        eventProducer.publishOrderStatusChangedEvent(updatedOrder, toItemEvents(updatedOrder));
        return mapToResponse(updatedOrder);
    }

    /**
     * Cancels an order whose stock has not left the warehouse yet and gives its reservations back.
     * Cancelling twice is rejected, so stock can never be returned twice.
     */
    @Transactional
    public void cancelOrder(Long id, String tenantId) {
        Order order = findForTenant(id, tenantId);
        if (order.getStatus() != OrderStatus.PENDING && order.getStatus() != OrderStatus.CONFIRMED) {
            throw new InvalidOrderStateException("Cannot cancel order " + order.getOrderNumber()
                    + " in status " + order.getStatus() + (order.getStatus() == OrderStatus.PROCESSING
                    ? " (stock has already left the warehouse)" : ""));
        }

        if (order.getStatus() == OrderStatus.CONFIRMED) {
            returnReservations(order);
        }

        order.setStatus(OrderStatus.CANCELLED);
        orderRepository.save(order);

        eventProducer.publishOrderCancelledEvent(order.getId(), order.getOrderNumber(), tenantId, "Customer cancelled");
    }

    /**
     * Gives every line's reservation back. If inventory fails part-way, the lines already returned
     * are reserved again and the error is rethrown: the order stays CONFIRMED with its stock intact,
     * and the cancellation can simply be retried without returning anything twice.
     */
    private void returnReservations(Order order) {
        List<OrderItem> returned = new ArrayList<>();
        try {
            for (OrderItem item : order.getOrderItems()) {
                inventoryClient.cancelReservation(item.getProductId(), item.getQuantity(), order.getTenantId());
                returned.add(item);
            }
        } catch (RuntimeException e) {
            for (OrderItem item : returned) {
                try {
                    inventoryClient.reserveInventory(item.getProductId(), item.getQuantity(), order.getTenantId());
                } catch (RuntimeException again) {
                    log.error("RESERVATION LOST: order {} could not re-reserve {} x product {} after a failed cancel: {}",
                            order.getOrderNumber(), item.getQuantity(), item.getProductId(), again.getMessage());
                }
            }
            throw e;
        }
    }

    private Order findForTenant(Long id, String tenantId) {
        Order order = orderRepository.findById(id)
                .orElseThrow(() -> new OrderNotFoundException("Order not found with id: " + id));
        if (!order.getTenantId().equals(tenantId)) {
            throw new OrderNotFoundException("Order not found with id: " + id);
        }
        return order;
    }

    private List<OrderEventProducer.OrderItemEvent> toItemEvents(Order order) {
        return order.getOrderItems().stream()
                .map(item -> OrderEventProducer.OrderItemEvent.builder()
                        .productId(item.getProductId())
                        .productSku(item.getProductSku())
                        .quantity(item.getQuantity())
                        .build())
                .collect(Collectors.toList());
    }

    private String generateOrderNumber() {
        return "ORD-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    private OrderResponse mapToResponse(Order order) {
        return OrderResponse.builder()
                .id(order.getId())
                .orderNumber(order.getOrderNumber())
                .customerId(order.getCustomerId())
                .customerName(order.getCustomerName())
                .customerEmail(order.getCustomerEmail())
                .warehouseId(order.getWarehouseId())
                .priority(order.getPriority())
                .notes(order.getNotes())
                .status(order.getStatus().name())
                .totalAmount(order.getTotalAmount())
                .shippingAddress(order.getShippingAddress())
                .billingAddress(order.getBillingAddress())
                .createdAt(order.getCreatedAt())
                .updatedAt(order.getUpdatedAt())
                .items(order.getOrderItems().stream()
                        .map(this::mapItemToResponse)
                        .collect(Collectors.toList()))
                .build();
    }

    private OrderItemResponse mapItemToResponse(OrderItem item) {
        return OrderItemResponse.builder()
                .id(item.getId())
                .productId(item.getProductId())
                .productSku(item.getProductSku())
                .quantity(item.getQuantity())
                .unitPrice(item.getUnitPrice())
                .totalPrice(item.getTotalPrice())
                .build();
    }
}
