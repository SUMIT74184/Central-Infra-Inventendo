package org.example.tenantmvc.Entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Persisted copy of a plan edited by a super admin; loaded into PlanCatalog on startup. */
@Entity
@Table(name = "subscription_plans")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SubscriptionPlanEntity {

    @Id
    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private Tenant.SubscriptionTier tier;

    private String name;
    private int monthlyPrice;
    private int maxUsers;
    private int maxTenants;
    private int maxWarehouses;
    private int maxSkus;
    private int maxStorageGb;
    private int apiCallsPerDay;
    private boolean apiAccess;
    private boolean advancedAnalytics;
    private boolean prioritySupport;
    private boolean customIntegrations;

    /** One feature per line. */
    @Column(columnDefinition = "TEXT")
    private String features;
}
