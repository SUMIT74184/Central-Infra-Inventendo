package com.app.apigateways.security;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class AccessPolicyTest {

    @Test
    void signInAndPublicSettingsArePublic() {
        assertThat(AccessPolicy.isPublic("/api/auth/login", Edition.SELF_HOSTED)).isTrue();
        assertThat(AccessPolicy.isPublic("/api/v1/tenants/platform/public-settings", Edition.SELF_HOSTED)).isTrue();
        assertThat(AccessPolicy.isPublic("/api/v1/inventory", Edition.SELF_HOSTED)).isFalse();
        assertThat(AccessPolicy.isPublic("/api/v1/tenants/platform/settings", Edition.CLOUD)).isFalse();
    }

    @Test
    void stripeWebhookIsPublicOnlyInCloud() {
        assertThat(AccessPolicy.isPublic("/api/billing/webhooks/stripe", Edition.CLOUD)).isTrue();
        assertThat(AccessPolicy.isPublic("/api/billing/webhooks/stripe", Edition.SELF_HOSTED)).isFalse();
    }

    @Test
    void billingAndPlatformConsoleAreCloudOnly() {
        assertThat(AccessPolicy.isCloudOnly("/api/billing/invoices")).isTrue();
        assertThat(AccessPolicy.isCloudOnly("/api/v1/tenants/platform/settings")).isTrue();
        assertThat(AccessPolicy.isCloudOnly("/api/v1/tenants/acme-default/subscription")).isTrue();
        assertThat(AccessPolicy.isCloudOnly("/api/v1/tenants/analytics")).isTrue();
        assertThat(AccessPolicy.isCloudOnly("/api/v1/tenants/platform/public-settings")).isFalse();
        assertThat(AccessPolicy.isCloudOnly("/api/v1/tenants/acme-default")).isFalse();
        assertThat(AccessPolicy.isCloudOnly("/api/v1/inventory")).isFalse();
    }

    @Test
    void organisationRegistrationIsInternal() {
        assertThat(AccessPolicy.isInternalOnly("/api/v1/tenants/organization/register")).isTrue();
        assertThat(AccessPolicy.isInternalOnly("/api/v1/tenants/org/acme")).isFalse();
    }

    @Test
    void platformEndpointsNeedSuperAdmin() {
        assertThat(AccessPolicy.requiresSuperAdmin("GET", "/api/v1/tenants/platform/audit")).isTrue();
        assertThat(AccessPolicy.requiresSuperAdmin("GET", "/api/v1/inventory/admin/stats")).isTrue();
        assertThat(AccessPolicy.requiresSuperAdmin("GET", "/api/orders/admin/stats")).isTrue();
        assertThat(AccessPolicy.requiresSuperAdmin("GET", "/api/billing/admin/payments")).isTrue();
        assertThat(AccessPolicy.requiresSuperAdmin("PATCH", "/api/v1/tenants/acme-default/status")).isTrue();
        assertThat(AccessPolicy.requiresSuperAdmin("GET", "/api/v1/tenants/status/ACTIVE")).isTrue();
        assertThat(AccessPolicy.requiresSuperAdmin("GET", "/api/v1/tenants")).isFalse();
        assertThat(AccessPolicy.requiresSuperAdmin("GET", "/api/v1/tenants/dashboard")).isFalse();
    }

    @Test
    void tenantChangesNeedOrgAdmin() {
        assertThat(AccessPolicy.requiresOrgAdmin("POST", "/api/v1/tenants")).isTrue();
        assertThat(AccessPolicy.requiresOrgAdmin("DELETE", "/api/v1/tenants/acme-default")).isTrue();
        assertThat(AccessPolicy.requiresOrgAdmin("GET", "/api/v1/tenants/acme-default")).isFalse();
        assertThat(AccessPolicy.requiresOrgAdmin("POST", "/api/v1/inventory")).isFalse();
    }

    @Test
    void findsTenantsNamedInThePath() {
        assertThat(AccessPolicy.tenantsInPath("/api/v1/tenants/acme-default")).containsExactly("acme-default");
        assertThat(AccessPolicy.tenantsInPath("/api/v1/tenants/acme-default/subscription")).containsExactly("acme-default");
        assertThat(AccessPolicy.tenantsInPath("/api/v1/alerts/tenant/acme-default/critical")).containsExactly("acme-default");
        assertThat(AccessPolicy.tenantsInPath("/api/v1/tenants/plans")).isEmpty();
        assertThat(AccessPolicy.tenantsInPath("/api/v1/tenants/org/acme")).isEmpty();
        assertThat(AccessPolicy.tenantsInPath("/api/v1/tenants")).isEmpty();
        assertThat(AccessPolicy.tenantsInPath("/api/v1/inventory")).isEqualTo(List.of());
        assertThat(AccessPolicy.orgInPath("/api/v1/tenants/org/acme")).isEqualTo("acme");
        assertThat(AccessPolicy.orgInPath("/api/v1/tenants/acme")).isNull();
    }
}
