package org.example.billingpayment.Dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StandaloneInvoiceRequest {

    @NotBlank(message = "Customer ID is required")
    private String customerId;

    @NotBlank(message = "Currency is required (e.g., USD, INR)")
    private String currency;

    @NotEmpty(message = "At least one line item is required")
    private List<StandaloneInvoiceItem> items;

    // Optional BaaS Branding Overrides
    private String companyName;
    private String companyAddress;
    private BigDecimal taxRate;
    private String taxName;
    private String logoUrl;
    private BigDecimal discountAmount;
    
    private LocalDateTime dueDate;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StandaloneInvoiceItem {
        private String productId;
        
        @NotBlank(message = "Product name is required")
        private String productName;
        
        @NotNull(message = "Quantity is required")
        private Integer quantity;
        
        @NotNull(message = "Unit price is required")
        @DecimalMin(value = "0.0", inclusive = true)
        private BigDecimal unitPrice;
    }
}
