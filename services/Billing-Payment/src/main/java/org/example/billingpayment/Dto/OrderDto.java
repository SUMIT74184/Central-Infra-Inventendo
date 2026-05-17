package org.example.billingpayment.Dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Mirrors OrderSvc's OrderResponse so the Feign client can deserialize
 * the full order with line items needed for invoice generation.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrderDto {
    private Long id;
    private String orderNumber;
    private Long customerId;
    private String customerName;
    private String customerEmail;
    private String status;
    private List<OrderItemDto> items;
    private Integer itemCount;
    private BigDecimal totalAmount;
    private String shippingAddress;
    private String billingAddress;
    private String warehouseId;
    private String priority;
    private String notes;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
