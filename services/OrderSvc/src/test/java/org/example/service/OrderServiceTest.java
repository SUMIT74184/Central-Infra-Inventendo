package org.example.service;

import feign.FeignException;
import feign.Request;
import org.example.dto.InventoryResponse;
import org.example.dto.OrderItemRequest;
import org.example.dto.OrderRequest;
import org.example.exception.InsufficientInventoryException;
import org.example.exception.InvalidOrderStateException;
import org.example.exception.InventoryUnavailableException;
import org.example.exception.ProductNotFoundException;
import org.example.model.Order;
import org.example.model.Order.OrderStatus;
import org.example.model.OrderItem;
import org.example.repository.OrderRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Order lifecycle and its effect on stock reservations, with the inventory service mocked. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class OrderServiceTest {

    static final String TENANT = "acme-1";

    @Mock OrderRepository orderRepository;
    @Mock InventoryClient inventoryClient;
    @Mock TenantClient tenantClient;
    @Mock OrderEventProducer eventProducer;

    OrderService service;
    final Map<Long, Order> db = new HashMap<>();
    final AtomicLong ids = new AtomicLong();

    @BeforeEach
    void setUp() {
        service = new OrderService(orderRepository, inventoryClient, tenantClient, eventProducer);
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> {
            Order o = inv.getArgument(0);
            if (o.getId() == null) o.setId(ids.incrementAndGet());
            db.put(o.getId(), o);
            return o;
        });
        when(orderRepository.findById(anyLong())).thenAnswer(inv -> Optional.ofNullable(db.get((Long) inv.getArgument(0))));
        product(1L, "RICE", 100);
        product(2L, "OIL", 100);
    }

    private void product(long id, String sku, int available) {
        when(inventoryClient.getInventory(eq(id), eq(TENANT))).thenReturn(InventoryResponse.builder()
                .productId(id).sku(sku).productName(sku).availableQuantity(available)
                .price(new BigDecimal("10.00")).inStock(available > 0).build());
    }

    private OrderRequest request(int riceQty, int oilQty) {
        return OrderRequest.builder()
                .customerId(7L).customerName("Customer").shippingAddress("Thane")
                .items(List.of(new OrderItemRequest(1L, riceQty, null), new OrderItemRequest(2L, oilQty, null)))
                .build();
    }

    private static FeignException status(int code) {
        Request req = Request.create(Request.HttpMethod.PUT, "/x", Map.of(), null, StandardCharsets.UTF_8, null);
        return FeignException.errorStatus("InventoryClient#reserveInventory",
                feign.Response.builder().status(code).reason("x").request(req).headers(Map.of()).build());
    }

    // ------------------------------------------------------------------ create

    @Test
    void createReservesEveryLineAndConfirms() {
        var response = service.createOrder(request(3, 4), TENANT);

        assertThat(response.getStatus()).isEqualTo("CONFIRMED");
        assertThat(response.getTotalAmount()).isEqualByComparingTo("70.00");
        verify(inventoryClient).reserveInventory(1L, 3, TENANT);
        verify(inventoryClient).reserveInventory(2L, 4, TENANT);
        verify(eventProducer).publishOrderCreatedEvent(any(Order.class), argThat(items -> items.size() == 2));
    }

    @Test
    void whenASecondLineCannotBeReservedTheFirstIsGivenBackAndTheOrderFails() {
        when(inventoryClient.reserveInventory(2L, 4, TENANT))
                .thenThrow(new InsufficientInventoryException("Insufficient stock for product 2"));

        assertThatThrownBy(() -> service.createOrder(request(3, 4), TENANT))
                .isInstanceOf(InsufficientInventoryException.class);

        verify(inventoryClient).cancelReservation(1L, 3, TENANT);
        verify(inventoryClient, never()).cancelReservation(eq(2L), anyInt(), anyString());
        assertThat(db.values()).singleElement().extracting(Order::getStatus).isEqualTo(OrderStatus.FAILED);
        verify(eventProducer, never()).publishOrderCreatedEvent(any(), any());
    }

    @Test
    void inventoryOutageFailsTheOrderInsteadOfConfirmingWithoutStock() {
        when(inventoryClient.reserveInventory(anyLong(), anyInt(), anyString()))
                .thenThrow(new InventoryUnavailableException("down"));

        assertThatThrownBy(() -> service.createOrder(request(1, 1), TENANT))
                .isInstanceOf(InventoryUnavailableException.class);
        assertThat(db.values()).singleElement().extracting(Order::getStatus).isEqualTo(OrderStatus.FAILED);
    }

    @Test
    void notEnoughAvailableStockIsRejectedBeforeSaving() {
        product(1L, "RICE", 2);
        assertThatThrownBy(() -> service.createOrder(request(3, 1), TENANT))
                .isInstanceOf(InsufficientInventoryException.class);
        verify(inventoryClient, never()).reserveInventory(anyLong(), anyInt(), anyString());
    }

    // ------------------------------------------------------------------ cancel

    private Order confirmedOrder() {
        Order order = Order.builder().orderNumber("ORD-1").customerId(7L).customerName("C")
                .status(OrderStatus.CONFIRMED).totalAmount(BigDecimal.TEN).tenantId(TENANT).build();
        order.getOrderItems().add(OrderItem.builder().productId(1L).productSku("RICE").productName("RICE")
                .quantity(3).unitPrice(BigDecimal.ONE).totalPrice(BigDecimal.ONE).order(order).build());
        order.getOrderItems().add(OrderItem.builder().productId(2L).productSku("OIL").productName("OIL")
                .quantity(4).unitPrice(BigDecimal.ONE).totalPrice(BigDecimal.ONE).order(order).build());
        return orderRepository.save(order);
    }

    @Test
    void cancelGivesReservationsBackOnlyOnce() {
        Order order = confirmedOrder();

        service.cancelOrder(order.getId(), TENANT);

        verify(inventoryClient).cancelReservation(1L, 3, TENANT);
        verify(inventoryClient).cancelReservation(2L, 4, TENANT);
        assertThat(order.getStatus()).isEqualTo(OrderStatus.CANCELLED);

        assertThatThrownBy(() -> service.cancelOrder(order.getId(), TENANT))
                .isInstanceOf(InvalidOrderStateException.class);
        verify(inventoryClient, times(2)).cancelReservation(anyLong(), anyInt(), anyString());
    }

    @Test
    void cancelDoesNotDeductStock() {
        Order order = confirmedOrder();
        service.cancelOrder(order.getId(), TENANT);
        // The old code called the "release" endpoint, which removed the units from on-hand stock.
        // Cancelling must only return reservations: nothing else may be called on inventory.
        verify(inventoryClient).cancelReservation(1L, 3, TENANT);
        verify(inventoryClient).cancelReservation(2L, 4, TENANT);
        verifyNoMoreInteractions(ignoreStubs(inventoryClient));
    }

    @Test
    void failedCancelReReservesWhatWasAlreadyReturnedAndKeepsOrderConfirmed() {
        Order order = confirmedOrder();
        doThrow(new InventoryUnavailableException("down")).when(inventoryClient).cancelReservation(2L, 4, TENANT);

        assertThatThrownBy(() -> service.cancelOrder(order.getId(), TENANT))
                .isInstanceOf(InventoryUnavailableException.class);

        InOrder inOrder = inOrder(inventoryClient);
        inOrder.verify(inventoryClient).cancelReservation(1L, 3, TENANT);
        inOrder.verify(inventoryClient).reserveInventory(1L, 3, TENANT);
        assertThat(order.getStatus()).isEqualTo(OrderStatus.CONFIRMED);
    }

    @Test
    void cannotCancelOnceStockHasLeft() {
        Order order = confirmedOrder();
        order.setStatus(OrderStatus.PROCESSING);
        assertThatThrownBy(() -> service.cancelOrder(order.getId(), TENANT))
                .isInstanceOf(InvalidOrderStateException.class).hasMessageContaining("already left");
        verify(inventoryClient, never()).cancelReservation(anyLong(), anyInt(), anyString());
    }

    @Test
    void ordersOfOtherTenantsAreInvisible() {
        Order order = confirmedOrder();
        assertThatThrownBy(() -> service.cancelOrder(order.getId(), "someone-else"))
                .isInstanceOf(org.example.exception.OrderNotFoundException.class);
    }

    // ------------------------------------------------------------------ status changes

    @Test
    void statusChangesFollowTheLifecycleAndUseTheirOwnTopic() {
        Order order = confirmedOrder();

        service.updateOrderStatus(order.getId(), "processing", TENANT);
        verify(eventProducer).publishOrderStatusChangedEvent(eq(order), argThat(items -> items.size() == 2));
        verify(eventProducer, never()).publishOrderCreatedEvent(any(), any());

        assertThatThrownBy(() -> service.updateOrderStatus(order.getId(), "CONFIRMED", TENANT))
                .isInstanceOf(InvalidOrderStateException.class);
        assertThatThrownBy(() -> service.updateOrderStatus(order.getId(), "BOGUS", TENANT))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void cancellingThroughTheStatusEndpointAlsoReturnsStock() {
        Order order = confirmedOrder();
        service.updateOrderStatus(order.getId(), "CANCELLED", TENANT);
        verify(inventoryClient).cancelReservation(1L, 3, TENANT);
        assertThat(order.getStatus()).isEqualTo(OrderStatus.CANCELLED);
    }

    // ------------------------------------------------------------------ fallback translation

    @Test
    void fallbackNeverPretendsToSucceed() {
        InventoryClient conflict = new InventoryClientFallbackFactory().create(status(409));
        InventoryClient missing = new InventoryClientFallbackFactory().create(status(404));
        InventoryClient down = new InventoryClientFallbackFactory().create(new java.net.ConnectException("refused"));

        assertThatThrownBy(() -> conflict.reserveInventory(1L, 1, TENANT)).isInstanceOf(InsufficientInventoryException.class);
        assertThatThrownBy(() -> missing.getInventory(1L, TENANT)).isInstanceOf(ProductNotFoundException.class);
        assertThatThrownBy(() -> down.reserveInventory(1L, 1, TENANT)).isInstanceOf(InventoryUnavailableException.class);
        assertThatThrownBy(() -> down.cancelReservation(1L, 1, TENANT)).isInstanceOf(InventoryUnavailableException.class);
        assertThat(down.checkAvailability("RICE", 1, null, TENANT)).isFalse();
    }
}
