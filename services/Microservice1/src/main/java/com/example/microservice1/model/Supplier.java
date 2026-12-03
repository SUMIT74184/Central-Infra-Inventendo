package com.example.microservice1.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "suppliers",
        uniqueConstraints = @UniqueConstraint(name = "uk_supplier_tenant_code", columnNames = {"tenant_id", "code"}))
@Getter
@Setter
@NoArgsConstructor
public class Supplier {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tenant_id", nullable = false)
    private String tenantId;

    /** Short business code, e.g. "SUP-ACME". Unique per tenant. */
    @Column(nullable = false, length = 50)
    private String code;

    @Column(nullable = false)
    private String name;

    private String contactName;

    private String email;

    @Column(length = 50)
    private String phone;

    @Column(length = 500)
    private String address;

    /** GSTIN / VAT number. */
    @Column(length = 50)
    private String taxId;

    private Integer paymentTermsDays;

    private Integer leadTimeDays;

    @Column(length = 1000)
    private String notes;

    @Column(nullable = false)
    private Boolean active = true;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        createdAt = updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
