package com.example.microservice1.Dto.procurement;

import com.example.microservice1.model.Supplier;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

public final class SupplierDtos {

    private SupplierDtos() {
    }

    public record SupplierRequest(
            @NotBlank(message = "Supplier code is required") @Size(max = 50) String code,
            @NotBlank(message = "Supplier name is required") @Size(max = 255) String name,
            @Size(max = 255) String contactName,
            @Email(message = "Invalid email") @Size(max = 255) String email,
            @Size(max = 50) String phone,
            @Size(max = 500) String address,
            @Size(max = 50) String taxId,
            @Min(0) Integer paymentTermsDays,
            @Min(0) Integer leadTimeDays,
            @Size(max = 1000) String notes,
            Boolean active) {
    }

    public record SupplierResponse(
            Long id, String code, String name, String contactName, String email, String phone,
            String address, String taxId, Integer paymentTermsDays, Integer leadTimeDays, String notes,
            boolean active, LocalDateTime createdAt, LocalDateTime updatedAt) {

        public static SupplierResponse from(Supplier s) {
            return new SupplierResponse(s.getId(), s.getCode(), s.getName(), s.getContactName(), s.getEmail(),
                    s.getPhone(), s.getAddress(), s.getTaxId(), s.getPaymentTermsDays(), s.getLeadTimeDays(),
                    s.getNotes(), Boolean.TRUE.equals(s.getActive()), s.getCreatedAt(), s.getUpdatedAt());
        }
    }
}
