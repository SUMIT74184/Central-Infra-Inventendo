package org.example.tenantmvc.Service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.tenantmvc.Entity.AuditEvent;
import org.example.tenantmvc.Entity.Organization;
import org.example.tenantmvc.Entity.PlatformSettings;
import org.example.tenantmvc.Entity.SubscriptionPlanEntity;
import org.example.tenantmvc.Entity.Tenant;
import org.example.tenantmvc.Repository.AuditEventRepository;
import org.example.tenantmvc.Repository.OrganizationRepository;
import org.example.tenantmvc.Repository.PlatformSettingsRepository;
import org.example.tenantmvc.Repository.SubscriptionPlanRepository;
import org.example.tenantmvc.Repository.TenantRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.lang.management.ManagementFactory;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;

/**
 * Platform control plane for super admins: settings, editable plans, audit log,
 * live service health, and trial expiry.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class PlatformService {

    private final PlatformSettingsRepository settingsRepository;
    private final SubscriptionPlanRepository planRepository;
    private final AuditEventRepository auditRepository;
    private final TenantRepository tenantRepository;
    private final OrganizationRepository organizationRepository;
    private final JdbcTemplate jdbcTemplate;
    private final org.example.tenantmvc.Config.EditionSettings edition;

    private final HttpClient httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();

    /** name → base URL; overridable through PLATFORM_SERVICES-style env vars per service. */
    @Value("${platform.services.auth:http://auth-service:8081}") private String authUrl;
    @Value("${platform.services.inventory:http://inventory-service:8081}") private String inventoryUrl;
    @Value("${platform.services.order:http://order-service:8082}") private String orderUrl;
    @Value("${platform.services.warehouse:http://warehouse-service:8080}") private String warehouseUrl;
    @Value("${platform.services.movement:http://movement-service:8082}") private String movementUrl;
    @Value("${platform.services.billing:http://billing-service:8086}") private String billingUrl;
    @Value("${platform.services.alert:http://alert-service:8087}") private String alertUrl;
    @Value("${platform.services.gateway:http://api-gateway:8080}") private String gatewayUrl;

    // ------------------------------------------------------------------ settings

    @Transactional
    public PlatformSettings getSettings() {
        return settingsRepository.findById(PlatformSettings.SINGLETON_ID)
                .orElseGet(() -> settingsRepository.save(PlatformSettings.builder().id(PlatformSettings.SINGLETON_ID).build()));
    }

    /** The subset every client (gateway, auth service, login page) may read without signing in. */
    @Transactional
    public Map<String, Object> getPublicSettings() {
        PlatformSettings s = getSettings();
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("platformName", s.getPlatformName());
        map.put("supportEmail", s.getSupportEmail());
        map.put("maintenanceMode", s.isMaintenanceMode());
        map.put("maintenanceMessage", s.getMaintenanceMessage());
        map.put("announcementEnabled", s.isAnnouncementEnabled());
        map.put("announcementMessage", s.getAnnouncementMessage());
        map.put("announcementLevel", s.getAnnouncementLevel());
        map.put("allowSignups", signupsOpen());
        map.put("edition", edition.name());
        map.put("billingEnabled", edition.isCloud());
        map.put("passwordMinLength", s.getPasswordMinLength());
        map.put("passwordRequireComplexity", s.isPasswordRequireComplexity());
        map.put("aiAssistantEnabled", s.isAiAssistantEnabled());
        return map;
    }

    /**
     * Cloud: the super-admin's "allow sign-ups" setting. Self-hosted: only the first organisation may
     * sign up (the person installing it), unless ALLOW_SIGNUPS=true.
     */
    public boolean signupsOpen() {
        if (edition.isCloud()) {
            return getSettings().isAllowSignups();
        }
        return edition.openSignups() || organizationRepository.count() == 0;
    }

    @Transactional
    public PlatformSettings updateSettings(PlatformSettings in, String actor) {
        if (in.getPasswordMinLength() < 6 || in.getPasswordMinLength() > 128) {
            throw new IllegalArgumentException("Password minimum length must be between 6 and 128");
        }
        if (in.getTrialDays() < 0 || in.getTrialDays() > 365) {
            throw new IllegalArgumentException("Trial length must be between 0 and 365 days");
        }
        if (!List.of("info", "warning", "critical").contains(in.getAnnouncementLevel())) {
            throw new IllegalArgumentException("Announcement level must be info, warning or critical");
        }
        if (in.isAnnouncementEnabled() && (in.getAnnouncementMessage() == null || in.getAnnouncementMessage().isBlank())) {
            throw new IllegalArgumentException("An enabled announcement needs a message");
        }

        PlatformSettings current = getSettings();
        List<String> changes = diff(current, in);

        current.setPlatformName(blankToDefault(in.getPlatformName(), "InventoryOS"));
        current.setSupportEmail(in.getSupportEmail());
        current.setMaintenanceMode(in.isMaintenanceMode());
        current.setMaintenanceMessage(blankToDefault(in.getMaintenanceMessage(), current.getMaintenanceMessage()));
        current.setAnnouncementEnabled(in.isAnnouncementEnabled());
        current.setAnnouncementMessage(in.getAnnouncementMessage());
        current.setAnnouncementLevel(in.getAnnouncementLevel());
        current.setAllowSignups(in.isAllowSignups());
        current.setDefaultTier(in.getDefaultTier() != null ? in.getDefaultTier() : Tenant.SubscriptionTier.BASIC);
        current.setTrialDays(in.getTrialDays());
        current.setPasswordMinLength(in.getPasswordMinLength());
        current.setPasswordRequireComplexity(in.isPasswordRequireComplexity());
        current.setAiAssistantEnabled(in.isAiAssistantEnabled());
        current.setUpdatedAt(LocalDateTime.now());
        current.setUpdatedBy(actor);
        PlatformSettings saved = settingsRepository.save(current);

        if (!changes.isEmpty()) {
            record(actor, "SETTINGS_UPDATED", "platform", String.join("; ", changes));
        }
        return saved;
    }

    private List<String> diff(PlatformSettings a, PlatformSettings b) {
        List<String> changes = new ArrayList<>();
        compare(changes, "platform name", a.getPlatformName(), b.getPlatformName());
        compare(changes, "support email", a.getSupportEmail(), b.getSupportEmail());
        compare(changes, "maintenance mode", a.isMaintenanceMode(), b.isMaintenanceMode());
        compare(changes, "maintenance message", a.getMaintenanceMessage(), b.getMaintenanceMessage());
        compare(changes, "announcement", a.isAnnouncementEnabled(), b.isAnnouncementEnabled());
        compare(changes, "announcement message", a.getAnnouncementMessage(), b.getAnnouncementMessage());
        compare(changes, "announcement level", a.getAnnouncementLevel(), b.getAnnouncementLevel());
        compare(changes, "signups", a.isAllowSignups(), b.isAllowSignups());
        compare(changes, "default plan", a.getDefaultTier(), b.getDefaultTier());
        compare(changes, "trial days", a.getTrialDays(), b.getTrialDays());
        compare(changes, "password min length", a.getPasswordMinLength(), b.getPasswordMinLength());
        compare(changes, "password complexity", a.isPasswordRequireComplexity(), b.isPasswordRequireComplexity());
        compare(changes, "AI assistant", a.isAiAssistantEnabled(), b.isAiAssistantEnabled());
        return changes;
    }

    private static void compare(List<String> changes, String label, Object before, Object after) {
        if (!Objects.equals(before, after)) {
            changes.add(label + ": " + before + " → " + after);
        }
    }

    private static String blankToDefault(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value.trim();
    }

    // ------------------------------------------------------------------ plans

    /** Seeds the plan table with catalog defaults, or loads persisted edits into the catalog. */
    @Transactional
    public void loadPlans() {
        if (planRepository.count() == 0) {
            planRepository.saveAll(PlanCatalog.all().stream().map(PlatformService::toEntity).toList());
            log.info("Seeded subscription plans with defaults");
            return;
        }
        planRepository.findAll().forEach(e -> PlanCatalog.replace(toPlan(e)));
        log.info("Loaded {} subscription plan(s) from the database", planRepository.count());
    }

    @Transactional
    @CacheEvict(value = "tenants", allEntries = true)
    public PlanCatalog.Plan updatePlan(Tenant.SubscriptionTier tier, PlanCatalog.Plan in, String actor) {
        validatePlan(in);
        PlanCatalog.Plan before = PlanCatalog.of(tier);
        PlanCatalog.Plan plan = new PlanCatalog.Plan(tier, in.name().trim(), in.monthlyPrice(),
                in.maxUsers(), in.maxTenants(), in.maxWarehouses(), in.maxSkus(), in.maxStorageGb(), in.apiCallsPerDay(),
                in.apiAccess(), in.advancedAnalytics(), in.prioritySupport(), in.customIntegrations(),
                in.features() == null ? List.of() : in.features().stream().map(String::trim).filter(f -> !f.isEmpty()).toList());
        planRepository.save(toEntity(plan));
        PlanCatalog.replace(plan);

        // Re-apply the new limits to every tenant on this plan
        List<Tenant> onPlan = tenantRepository.findBySubscriptionTier(tier);
        onPlan.forEach(PlanCatalog::applyLimits);
        tenantRepository.saveAll(onPlan);

        record(actor, "PLAN_UPDATED", tier.name(), describePlanChange(before, plan) + " — applied to " + onPlan.size() + " tenant(s)");
        return plan;
    }

    @Transactional
    @CacheEvict(value = "tenants", allEntries = true)
    public PlanCatalog.Plan resetPlan(Tenant.SubscriptionTier tier, String actor) {
        PlanCatalog.Plan defaults = PlanCatalog.defaults().stream().filter(p -> p.tier() == tier).findFirst().orElseThrow();
        return updatePlan(tier, defaults, actor);
    }

    private static void validatePlan(PlanCatalog.Plan p) {
        if (p.name() == null || p.name().isBlank()) throw new IllegalArgumentException("Plan name is required");
        if (p.monthlyPrice() < 0) throw new IllegalArgumentException("Price cannot be negative");
        Map<String, Integer> limits = new LinkedHashMap<>();
        limits.put("Team members", p.maxUsers());
        limits.put("Tenants", p.maxTenants());
        limits.put("Warehouses", p.maxWarehouses());
        limits.put("SKUs", p.maxSkus());
        limits.put("Storage", p.maxStorageGb());
        limits.put("API calls/day", p.apiCallsPerDay());
        limits.forEach((label, value) -> {
            if (value != PlanCatalog.UNLIMITED && value < 1) {
                throw new IllegalArgumentException(label + " must be at least 1, or -1 for unlimited");
            }
        });
    }

    private static String describePlanChange(PlanCatalog.Plan a, PlanCatalog.Plan b) {
        List<String> changes = new ArrayList<>();
        compare(changes, "name", a.name(), b.name());
        compare(changes, "price", a.monthlyPrice(), b.monthlyPrice());
        compare(changes, "users", a.maxUsers(), b.maxUsers());
        compare(changes, "tenants", a.maxTenants(), b.maxTenants());
        compare(changes, "warehouses", a.maxWarehouses(), b.maxWarehouses());
        compare(changes, "SKUs", a.maxSkus(), b.maxSkus());
        compare(changes, "storage", a.maxStorageGb(), b.maxStorageGb());
        compare(changes, "API/day", a.apiCallsPerDay(), b.apiCallsPerDay());
        compare(changes, "advanced analytics", a.advancedAnalytics(), b.advancedAnalytics());
        compare(changes, "API access", a.apiAccess(), b.apiAccess());
        compare(changes, "features", a.features(), b.features());
        return changes.isEmpty() ? "no changes" : String.join("; ", changes);
    }

    private static SubscriptionPlanEntity toEntity(PlanCatalog.Plan p) {
        return SubscriptionPlanEntity.builder()
                .tier(p.tier()).name(p.name()).monthlyPrice(p.monthlyPrice())
                .maxUsers(p.maxUsers()).maxTenants(p.maxTenants()).maxWarehouses(p.maxWarehouses())
                .maxSkus(p.maxSkus()).maxStorageGb(p.maxStorageGb()).apiCallsPerDay(p.apiCallsPerDay())
                .apiAccess(p.apiAccess()).advancedAnalytics(p.advancedAnalytics())
                .prioritySupport(p.prioritySupport()).customIntegrations(p.customIntegrations())
                .features(String.join("\n", p.features()))
                .build();
    }

    private static PlanCatalog.Plan toPlan(SubscriptionPlanEntity e) {
        List<String> features = e.getFeatures() == null || e.getFeatures().isBlank()
                ? List.of() : List.of(e.getFeatures().split("\n"));
        return new PlanCatalog.Plan(e.getTier(), e.getName(), e.getMonthlyPrice(),
                e.getMaxUsers(), e.getMaxTenants(), e.getMaxWarehouses(), e.getMaxSkus(), e.getMaxStorageGb(), e.getApiCallsPerDay(),
                e.isApiAccess(), e.isAdvancedAnalytics(), e.isPrioritySupport(), e.isCustomIntegrations(), features);
    }

    // ------------------------------------------------------------------ subscriptions (revenue)

    /** One row per organization: its plan, price and tenants. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getSubscriptions() {
        Map<String, Organization> orgs = organizationRepository.findAll().stream()
                .collect(Collectors.toMap(Organization::getOrgCode, o -> o, (a, b) -> a));
        return tenantRepository.findAll().stream()
                .collect(Collectors.groupingBy(Tenant::getOrgCode))
                .entrySet().stream()
                .map(e -> {
                    List<Tenant> tenants = e.getValue();
                    List<Tenant> active = tenants.stream().filter(t -> t.getStatus() == Tenant.TenantStatus.ACTIVE).toList();
                    PlanCatalog.Plan plan = PlanCatalog.of(active.isEmpty() ? highestTier(tenants) : highestTier(active));
                    Organization org = orgs.get(e.getKey());
                    Optional<Tenant> trial = tenants.stream().filter(t -> Boolean.TRUE.equals(t.getIsTrial())).findFirst();
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("orgCode", e.getKey());
                    row.put("name", org != null ? org.getName() : e.getKey());
                    row.put("contactEmail", org != null ? org.getContactEmail() : tenants.get(0).getContactEmail());
                    row.put("tier", plan.tier());
                    row.put("plan", plan.name());
                    row.put("mrr", active.isEmpty() ? 0 : plan.monthlyPrice());
                    row.put("tenants", tenants.size());
                    row.put("activeTenants", active.size());
                    row.put("status", active.isEmpty() ? "INACTIVE" : "ACTIVE");
                    row.put("trial", trial.isPresent());
                    row.put("trialEndsAt", trial.map(Tenant::getSubscriptionEndDate).map(Object::toString).orElse(null));
                    row.put("since", tenants.stream().map(Tenant::getSubscriptionStartDate).filter(Objects::nonNull)
                            .max(Comparator.naturalOrder()).map(Object::toString).orElse(null));
                    row.put("createdAt", tenants.stream().map(Tenant::getCreatedAt).filter(Objects::nonNull)
                            .min(Comparator.naturalOrder()).map(Object::toString).orElse(null));
                    return row;
                })
                .sorted(Comparator.comparing((Map<String, Object> r) -> (Integer) r.get("mrr")).reversed())
                .toList();
    }

    private static Tenant.SubscriptionTier highestTier(List<Tenant> tenants) {
        return tenants.stream().map(t -> PlanCatalog.of(t.getSubscriptionTier()).tier())
                .max(Comparator.naturalOrder()).orElse(Tenant.SubscriptionTier.BASIC);
    }

    // ------------------------------------------------------------------ trials

    /** Hourly: tenants whose trial has ended drop to the Free plan. */
    @Scheduled(cron = "0 0 * * * *")
    @Transactional
    @CacheEvict(value = "tenants", allEntries = true)
    public void expireTrials() {
        List<Tenant> expired = tenantRepository.findExpiredTrials();
        for (Tenant t : expired) {
            t.setIsTrial(false);
            t.setSubscriptionTier(Tenant.SubscriptionTier.BASIC);
            t.setSubscriptionEndDate(null);
            PlanCatalog.applyLimits(t);
            record("system", "TRIAL_EXPIRED", t.getTenantCode(), "Trial ended; moved to " + PlanCatalog.of(Tenant.SubscriptionTier.BASIC).name());
        }
        tenantRepository.saveAll(expired);
        if (!expired.isEmpty()) log.info("Expired {} trial tenant(s)", expired.size());
    }

    // ------------------------------------------------------------------ audit

    public void record(String actor, String action, String target, String details) {
        try {
            auditRepository.save(AuditEvent.builder()
                    .actor(actor == null || actor.isBlank() ? "unknown" : actor)
                    .action(action)
                    .target(target)
                    .details(details != null && details.length() > 2000 ? details.substring(0, 2000) : details)
                    .build());
        } catch (Exception e) {
            log.warn("Failed to record audit event {}: {}", action, e.getMessage());
        }
    }

    public List<AuditEvent> recentAudit(int limit) {
        return auditRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(0, Math.max(1, Math.min(limit, 500))));
    }

    // ------------------------------------------------------------------ health

    private record ServiceTarget(String key, String name, String url, String healthPath) {}

    /** Probes every service in parallel and reports database and host metrics. */
    public Map<String, Object> getSystemHealth() {
        List<ServiceTarget> targets = List.of(
                new ServiceTarget("gateway", "API Gateway", gatewayUrl, "/"),
                new ServiceTarget("auth", "Auth Service", authUrl, "/actuator/health"),
                new ServiceTarget("tenant", "Tenant Service", "self", null),
                new ServiceTarget("inventory", "Inventory Service", inventoryUrl, "/"),
                new ServiceTarget("order", "Order Service", orderUrl, "/actuator/health"),
                new ServiceTarget("warehouse", "Warehouse Service", warehouseUrl, "/"),
                new ServiceTarget("movement", "Movement Service", movementUrl, "/actuator/health"),
                new ServiceTarget("billing", "Billing Service", billingUrl, "/"),
                new ServiceTarget("alert", "Alert & Agent Service", alertUrl, "/actuator/health"));

        List<CompletableFuture<Map<String, Object>>> probes = targets.stream()
                .map(t -> CompletableFuture.supplyAsync(() -> probe(t)))
                .toList();
        List<Map<String, Object>> services = probes.stream().map(CompletableFuture::join).toList();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("checkedAt", LocalDateTime.now().toString());
        response.put("services", services);
        response.put("database", databaseStats());
        response.put("host", hostStats());
        return response;
    }

    private Map<String, Object> probe(ServiceTarget target) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("key", target.key());
        result.put("name", target.name());
        if ("self".equals(target.url())) {
            result.put("status", "healthy");
            result.put("latencyMs", 0);
            result.put("detail", "Responding (this service)");
            return result;
        }
        long start = System.nanoTime();
        try {
            HttpResponse<String> response = httpClient.send(
                    HttpRequest.newBuilder(URI.create(target.url() + target.healthPath()))
                            .timeout(Duration.ofSeconds(3)).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            long ms = (System.nanoTime() - start) / 1_000_000;
            String status;
            String detail;
            if (target.healthPath().startsWith("/actuator")) {
                boolean up = response.statusCode() == 200 && response.body().contains("\"UP\"");
                status = up ? (ms > 1000 ? "degraded" : "healthy") : "degraded";
                detail = up ? "Actuator reports UP" : "Actuator returned HTTP " + response.statusCode();
            } else {
                // No health endpoint: any HTTP answer (even 401/404) means the service is serving requests
                status = response.statusCode() >= 500 ? "degraded" : ms > 1000 ? "degraded" : "healthy";
                detail = "HTTP " + response.statusCode() + " on " + target.healthPath();
            }
            result.put("status", status);
            result.put("latencyMs", ms);
            result.put("detail", detail);
        } catch (Exception e) {
            result.put("status", "down");
            result.put("latencyMs", null);
            result.put("detail", e.getClass().getSimpleName() + (e.getMessage() != null ? ": " + e.getMessage() : ""));
        }
        return result;
    }

    private Map<String, Object> databaseStats() {
        Map<String, Object> db = new LinkedHashMap<>();
        try {
            db.put("connections", jdbcTemplate.queryForObject("SELECT count(*) FROM pg_stat_activity", Long.class));
            db.put("maxConnections", jdbcTemplate.queryForObject("SELECT setting::int FROM pg_settings WHERE name = 'max_connections'", Integer.class));
            db.put("version", jdbcTemplate.queryForObject("SHOW server_version", String.class));
            db.put("databases", jdbcTemplate.queryForList(
                    "SELECT datname AS name, pg_database_size(datname) AS bytes FROM pg_database " +
                    "WHERE NOT datistemplate AND datname <> 'postgres' ORDER BY pg_database_size(datname) DESC"));
        } catch (Exception e) {
            db.put("error", e.getMessage());
        }
        return db;
    }

    private Map<String, Object> hostStats() {
        Map<String, Object> host = new LinkedHashMap<>();
        var os = ManagementFactory.getOperatingSystemMXBean();
        host.put("processors", os.getAvailableProcessors());
        host.put("loadAverage", os.getSystemLoadAverage());
        if (os instanceof com.sun.management.OperatingSystemMXBean sun) {
            host.put("cpuLoad", Math.round(Math.max(0, sun.getCpuLoad()) * 1000) / 10.0);
            host.put("memoryTotalBytes", sun.getTotalMemorySize());
            host.put("memoryFreeBytes", sun.getFreeMemorySize());
        }
        Runtime rt = Runtime.getRuntime();
        host.put("jvmHeapUsedBytes", rt.totalMemory() - rt.freeMemory());
        host.put("jvmHeapMaxBytes", rt.maxMemory());
        host.put("uptimeSeconds", ManagementFactory.getRuntimeMXBean().getUptime() / 1000);
        return host;
    }
}
