package org.example.tenantmvc.Config;

import lombok.extern.slf4j.Slf4j;
import org.example.tenantmvc.Entity.Tenant;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Locale;

/**
 * Edition-specific behaviour (INVENTORYOS_EDITION):
 * <ul>
 *   <li><b>self-hosted</b> (default): no subscription billing. Every organisation is on the plan named by
 *       SELF_HOSTED_PLAN (default ENTERPRISE, i.e. no limits) and plans cannot be changed from the app.
 *       Only the first organisation can sign up unless ALLOW_SIGNUPS=true.</li>
 *   <li><b>cloud</b>: plans, trials and sign-ups follow the super-admin's System Settings.</li>
 * </ul>
 */
@Component
@Slf4j
public class EditionSettings {

    private final boolean cloud;
    private final Tenant.SubscriptionTier selfHostedTier;
    private final boolean openSignups;

    public EditionSettings(@Value("${INVENTORYOS_EDITION:self-hosted}") String edition,
                           @Value("${SELF_HOSTED_PLAN:ENTERPRISE}") String selfHostedPlan,
                           @Value("${ALLOW_SIGNUPS:false}") boolean openSignups) {
        String e = edition == null ? "" : edition.trim().toLowerCase(Locale.ROOT);
        if (!e.isEmpty() && !e.equals("cloud") && !e.equals("self-hosted") && !e.equals("selfhosted")) {
            throw new IllegalStateException("INVENTORYOS_EDITION must be 'self-hosted' or 'cloud', got '" + edition + "'");
        }
        this.cloud = e.equals("cloud");
        this.selfHostedTier = parseTier(selfHostedPlan);
        this.openSignups = openSignups;
        log.info("InventoryOS edition: {}{}", name(),
                cloud ? "" : " (plan " + selfHostedTier + ", open sign-ups " + openSignups + ")");
    }

    /** Accepts tier names (BASIC, STANDARD, PREMIUM, ENTERPRISE) or plan names (Free, Starter, Business, Enterprise). */
    static Tenant.SubscriptionTier parseTier(String value) {
        String v = value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
        return switch (v) {
            case "", "ENTERPRISE", "UNLIMITED" -> Tenant.SubscriptionTier.ENTERPRISE;
            case "BASIC", "FREE" -> Tenant.SubscriptionTier.BASIC;
            case "STANDARD", "STARTER" -> Tenant.SubscriptionTier.STANDARD;
            case "PREMIUM", "BUSINESS" -> Tenant.SubscriptionTier.PREMIUM;
            default -> throw new IllegalStateException(
                    "SELF_HOSTED_PLAN must be one of BASIC, STANDARD, PREMIUM, ENTERPRISE, got '" + value + "'");
        };
    }

    public boolean isCloud() {
        return cloud;
    }

    public boolean isSelfHosted() {
        return !cloud;
    }

    public String name() {
        return cloud ? "cloud" : "self-hosted";
    }

    /** The plan every organisation is on in a self-hosted installation. */
    public Tenant.SubscriptionTier selfHostedTier() {
        return selfHostedTier;
    }

    /** Self-hosted only: whether people other than the first organisation may sign up. */
    public boolean openSignups() {
        return openSignups;
    }
}
