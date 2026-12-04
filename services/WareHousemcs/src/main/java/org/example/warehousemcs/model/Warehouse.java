package org.example.warehousemcs.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.io.Serializable;
import java.time.LocalDateTime;


@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
@Entity
public class Warehouse implements Serializable {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Unique within the tenant (see V2 migration), not across the platform. */
    @Column(nullable = false)
    private String warehouseCode;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String location;

    @Column(nullable = false)
    private String status;

    private String address;

    private String city;

    private String state;

    private String country;

    private String zipCode;

    @Column(nullable = false)
    private String managerName;

    private String email;

    @Column(nullable = false)
    private Double capacity;

    @Column(nullable = false)
    private Double CurrentUtilization;

    @Column(length = 50)
    private String type; // distribution, fulfillment, cold-storage, cross-dock

    private Integer zonesCount;

    @OneToMany(mappedBy = "warehouse", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private java.util.List<Zone> zoneList = new java.util.ArrayList<>();

    private Integer staffCount;

    @Column(nullable = false)
    private String tenantId;

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    private LocalDateTime updatedAt;

    @Builder.Default
    @Column(nullable = false)
    private Boolean active = true;


    private String ContactNumber;



}
