package org.example.tenantmvc.Service;

import org.example.tenantmvc.Config.EditionSettings;
import org.example.tenantmvc.Entity.PlatformSettings;
import org.example.tenantmvc.Entity.Tenant;
import org.example.tenantmvc.Repository.OrganizationRepository;
import org.example.tenantmvc.Repository.TenantRepository;
import org.junit.jupiter.api.Test;
import org.springframework.kafka.core.KafkaTemplate;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.argThat;

class EditionRulesTest {

    private final TenantRepository tenants = mock(TenantRepository.class);
    private final OrganizationRepository orgs = mock(OrganizationRepository.class);
    @SuppressWarnings("unchecked")
    private final KafkaTemplate<String, String> kafka = mock(KafkaTemplate.class);
    private final PlatformService platform = mock(PlatformService.class);

    private TenantService service(EditionSettings edition) {
        when(platform.getSettings()).thenReturn(PlatformSettings.builder().id(1L).build());
        return new TenantService(tenants, orgs, kafka, platform, edition);
    }

    @Test
    void parsesEditionAndPlan() {
        assertThat(new EditionSettings("cloud", "", false).isCloud()).isTrue();
        assertThat(new EditionSettings("", "", false).isSelfHosted()).isTrue();
        assertThat(new EditionSettings("self-hosted", "", false).selfHostedTier()).isEqualTo(Tenant.SubscriptionTier.ENTERPRISE);
        assertThat(new EditionSettings("self-hosted", "starter", false).selfHostedTier()).isEqualTo(Tenant.SubscriptionTier.STANDARD);
        assertThatThrownBy(() -> new EditionSettings("saas", "", false)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new EditionSettings("self-hosted", "gold", false)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void selfHostedOrganisationsGetTheSelfHostedPlanWithoutATrial() {
        when(platform.signupsOpen()).thenReturn(true);
        when(tenants.save(any(Tenant.class))).thenAnswer(i -> i.getArgument(0));
        Map<String, String> org = service(new EditionSettings("self-hosted", "PREMIUM", false))
                .registerOrganization("Acme", "a@example.com");
        assertThat(org).containsEntry("orgCode", "acme").containsEntry("tenantCode", "acme-default");
        verify(tenants).save(argThat(t -> t.getSubscriptionTier() == Tenant.SubscriptionTier.PREMIUM
                && !Boolean.TRUE.equals(t.getIsTrial()) && t.getMaxWarehouses() == 10));
    }

    @Test
    void closedSignUpsAreRefused() {
        when(platform.signupsOpen()).thenReturn(false);
        assertThatThrownBy(() -> service(new EditionSettings("self-hosted", "", false)).registerOrganization("Acme", "a@example.com"))
                .isInstanceOf(SecurityException.class)
                .hasMessageContaining("already has an organization");
    }

    @Test
    void plansCannotBeChangedOnSelfHosted() {
        assertThatThrownBy(() -> service(new EditionSettings("self-hosted", "", false))
                .changeSubscription("acme-default", Tenant.SubscriptionTier.BASIC, "acme", "TENANT_ADMIN", "a@example.com"))
                .isInstanceOf(SecurityException.class);
    }

    @Test
    void tenantListIsScopedToTheCaller() {
        Tenant a = Tenant.builder().tenantCode("acme-default").orgCode("acme").tenantName("A").build();
        Tenant b = Tenant.builder().tenantCode("beta-default").orgCode("beta").tenantName("B").build();
        when(tenants.findAll()).thenReturn(List.of(a, b));
        when(tenants.findByOrgCode("acme")).thenReturn(List.of(a));
        when(tenants.findByTenantCode("acme-default")).thenReturn(Optional.of(a));
        TenantService svc = service(new EditionSettings("cloud", "", false));

        assertThat(svc.getVisibleTenants("SUPER_ADMIN", null, null)).hasSize(2);
        assertThat(svc.getVisibleTenants("TENANT_ADMIN", "acme", "acme-default")).extracting("tenantCode").containsExactly("acme-default");
        assertThat(svc.getVisibleTenants("STAFF", "acme", "acme-default")).extracting("tenantCode").containsExactly("acme-default");
        assertThat(svc.getVisibleTenants("STAFF", "", "")).isEmpty();
    }
}
