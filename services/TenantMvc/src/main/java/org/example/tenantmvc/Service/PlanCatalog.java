package org.example.tenantmvc.Service;

import org.example.tenantmvc.Entity.Tenant;

import java.io.Serializable;
import java.util.Arrays;
import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Single source of truth for subscription plans.
 * Every limit a tenant has is derived from its tier through this catalog —
 * changing a tenant's tier re-applies the limits automatically.
 * A limit of {@link #UNLIMITED} (-1) means the resource is not capped.
 * The values below are defaults; a super admin can edit plans at runtime
 * (persisted by PlatformService, which calls {@link #replace}).
 */
public final class PlanCatalog {

    public static final int UNLIMITED = -1;

    public record Plan(
            Tenant.SubscriptionTier tier,
            String name,
            int monthlyPrice,
            int maxUsers,
            int maxTenants,
            int maxWarehouses,
            int maxSkus,
            int maxStorageGb,
            int apiCallsPerDay,
            boolean apiAccess,
            boolean advancedAnalytics,
            boolean prioritySupport,
            boolean customIntegrations,
            List<String> features
    ) implements Serializable {}

    private static final Map<Tenant.SubscriptionTier, Plan> PLANS = Collections.synchronizedMap(new EnumMap<>(Tenant.SubscriptionTier.class));
    private static final Map<Tenant.SubscriptionTier, Plan> DEFAULTS;

    static {
        PLANS.put(Tenant.SubscriptionTier.BASIC, new Plan(
                Tenant.SubscriptionTier.BASIC, "Free", 0,
                1, 1, 1, 100, 5, 2_000,
                false, false, false, false,
                List.of("Up to 100 SKUs", "1 warehouse", "1 team member", "2,000 API calls/day", "Basic support")));

        PLANS.put(Tenant.SubscriptionTier.STANDARD, new Plan(
                Tenant.SubscriptionTier.STANDARD, "Starter", 99,
                5, 2, 3, 1_000, 25, 10_000,
                true, false, false, false,
                List.of("Up to 1,000 SKUs", "Up to 3 warehouses", "5 team members", "10,000 API calls/day", "API access", "Email support")));

        PLANS.put(Tenant.SubscriptionTier.PREMIUM, new Plan(
                Tenant.SubscriptionTier.PREMIUM, "Business", 299,
                10, 5, 10, UNLIMITED, 100, 50_000,
                true, true, true, true,
                List.of("Unlimited SKUs", "Up to 10 warehouses", "10 team members", "50,000 API calls/day", "API access", "Priority support", "Advanced analytics", "Custom integrations")));

        PLANS.put(Tenant.SubscriptionTier.ENTERPRISE, new Plan(
                Tenant.SubscriptionTier.ENTERPRISE, "Enterprise", 999,
                UNLIMITED, UNLIMITED, UNLIMITED, UNLIMITED, 1_000, UNLIMITED,
                true, true, true, true,
                List.of("Unlimited SKUs", "Unlimited warehouses", "Unlimited team members", "Unlimited API calls", "API access", "Dedicated support", "Advanced analytics", "Custom integrations")));
        DEFAULTS = Map.copyOf(PLANS);
    }

    private PlanCatalog() {}

    public static Plan of(Tenant.SubscriptionTier tier) {
        return PLANS.get(tier != null ? tier : Tenant.SubscriptionTier.BASIC);
    }

    public static List<Plan> all() {
        synchronized (PLANS) {
            return List.copyOf(PLANS.values());
        }
    }

    public static List<Plan> defaults() {
        return Arrays.stream(Tenant.SubscriptionTier.values()).map(DEFAULTS::get).toList();
    }

    public static void replace(Plan plan) {
        PLANS.put(plan.tier(), plan);
    }

    /** Overwrites every plan-derived limit on the tenant with the values of its tier. */
    public static void applyLimits(Tenant tenant) {
        Plan plan = of(tenant.getSubscriptionTier());
        tenant.setSubscriptionTier(plan.tier());
        tenant.setMaxUsers(plan.maxUsers());
        tenant.setMaxWarehouses(plan.maxWarehouses());
        tenant.setMaxSkus(plan.maxSkus());
        tenant.setMaxStorageGb(plan.maxStorageGb());
        tenant.setApiRateLimit(plan.apiCallsPerDay());
    }

    /** True when the tenant's stored limits already match its tier. */
    public static boolean limitsMatch(Tenant tenant) {
        Plan plan = of(tenant.getSubscriptionTier());
        return tenant.getSubscriptionTier() != null
                && equalsInt(tenant.getMaxUsers(), plan.maxUsers())
                && equalsInt(tenant.getMaxWarehouses(), plan.maxWarehouses())
                && equalsInt(tenant.getMaxSkus(), plan.maxSkus())
                && equalsInt(tenant.getMaxStorageGb(), plan.maxStorageGb())
                && equalsInt(tenant.getApiRateLimit(), plan.apiCallsPerDay());
    }

    private static boolean equalsInt(Integer actual, int expected) {
        return actual != null && actual == expected;
    }
}
