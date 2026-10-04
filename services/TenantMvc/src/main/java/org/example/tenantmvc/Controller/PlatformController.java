package org.example.tenantmvc.Controller;

import lombok.RequiredArgsConstructor;
import org.example.tenantmvc.Entity.AuditEvent;
import org.example.tenantmvc.Entity.PlatformSettings;
import org.example.tenantmvc.Entity.Tenant;
import org.example.tenantmvc.Service.PlanCatalog;
import org.example.tenantmvc.Service.PlatformService;
import org.example.tenantmvc.Service.TenantService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Super-admin control plane. Everything except public-settings requires the SUPER_ADMIN role. */
@RestController
@RequestMapping("/api/v1/tenants/platform")
@RequiredArgsConstructor
public class PlatformController {

    private final PlatformService platformService;

    /** Read by the gateway, the auth service and the login/signup pages — no sign-in needed. */
    @GetMapping("/public-settings")
    public ResponseEntity<Map<String, Object>> getPublicSettings() {
        return ResponseEntity.ok(platformService.getPublicSettings());
    }

    @GetMapping("/settings")
    public ResponseEntity<PlatformSettings> getSettings(@RequestHeader(value = "X-User-Roles", required = false) String roles) {
        requireSuperAdmin(roles);
        return ResponseEntity.ok(platformService.getSettings());
    }

    @PutMapping("/settings")
    public ResponseEntity<PlatformSettings> updateSettings(
            @RequestBody PlatformSettings settings,
            @RequestHeader(value = "X-User-Roles", required = false) String roles,
            @RequestHeader(value = "X-User-Email", required = false) String actor) {
        requireSuperAdmin(roles);
        return ResponseEntity.ok(platformService.updateSettings(settings, actor));
    }

    @PutMapping("/plans/{tier}")
    public ResponseEntity<PlanCatalog.Plan> updatePlan(
            @PathVariable Tenant.SubscriptionTier tier,
            @RequestBody PlanCatalog.Plan plan,
            @RequestHeader(value = "X-User-Roles", required = false) String roles,
            @RequestHeader(value = "X-User-Email", required = false) String actor) {
        requireSuperAdmin(roles);
        return ResponseEntity.ok(platformService.updatePlan(tier, plan, actor));
    }

    @PostMapping("/plans/{tier}/reset")
    public ResponseEntity<PlanCatalog.Plan> resetPlan(
            @PathVariable Tenant.SubscriptionTier tier,
            @RequestHeader(value = "X-User-Roles", required = false) String roles,
            @RequestHeader(value = "X-User-Email", required = false) String actor) {
        requireSuperAdmin(roles);
        return ResponseEntity.ok(platformService.resetPlan(tier, actor));
    }

    @GetMapping("/subscriptions")
    public ResponseEntity<List<Map<String, Object>>> getSubscriptions(@RequestHeader(value = "X-User-Roles", required = false) String roles) {
        requireSuperAdmin(roles);
        return ResponseEntity.ok(platformService.getSubscriptions());
    }

    @GetMapping("/audit")
    public ResponseEntity<List<AuditEvent>> getAudit(
            @RequestParam(defaultValue = "100") int limit,
            @RequestHeader(value = "X-User-Roles", required = false) String roles) {
        requireSuperAdmin(roles);
        return ResponseEntity.ok(platformService.recentAudit(limit));
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> getHealth(@RequestHeader(value = "X-User-Roles", required = false) String roles) {
        requireSuperAdmin(roles);
        return ResponseEntity.ok(platformService.getSystemHealth());
    }

    private static void requireSuperAdmin(String roles) {
        if (!TenantService.isSuperAdmin(roles)) {
            throw new SecurityException("This action is available to super admins only");
        }
    }
}
