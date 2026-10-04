package org.example.tenantmvc.Config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.tenantmvc.Service.PlatformService;
import org.example.tenantmvc.Service.TenantService;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * On startup, brings every tenant's stored limits in line with its subscription tier,
 * so plan rules also apply to tenants created before the plan catalog existed.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class PlanLimitReconciler implements ApplicationRunner {

    private final TenantService tenantService;
    private final PlatformService platformService;

    @Override
    public void run(ApplicationArguments args) {
        try {
            platformService.loadPlans();
            platformService.getSettings();
            int updated = tenantService.reconcilePlanLimits();
            log.info("Plan limits reconciled: {} tenant(s) updated", updated);
        } catch (Exception e) {
            log.error("Failed to reconcile plan limits: {}", e.getMessage(), e);
        }
    }
}
