package org.example.tenantmvc.Service;

import lombok.NoArgsConstructor;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.tenantmvc.Dto.TenantDto;
import org.example.tenantmvc.Entity.Tenant;
import org.example.tenantmvc.Exception.DuplicateTenantException;
import org.example.tenantmvc.Exception.PlanLimitExceededException;
import org.example.tenantmvc.Exception.TenantNotFoundException;
import org.example.tenantmvc.Repository.TenantRepository;
import org.example.tenantmvc.Entity.Organization;
import org.example.tenantmvc.Entity.PlatformSettings;
import org.example.tenantmvc.Repository.OrganizationRepository;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class TenantService {

    private final TenantRepository tenantRepository;
    private final OrganizationRepository organizationRepository;
    private final KafkaTemplate<String,String>kafkaTemplate;
    private final PlatformService platformService;
    private final org.example.tenantmvc.Config.EditionSettings edition;
    private static final String Tenant_TOPIC = "tenant-events";

    @Transactional
    public Map<String, String> registerOrganization(String name, String contactEmail) {
        log.info("Registering organization: {} for email: {}", name, contactEmail);
        PlatformSettings settings = platformService.getSettings();
        if (!platformService.signupsOpen()) {
            throw new SecurityException(edition.isCloud()
                    ? "New organization sign-ups are currently closed. Contact " + settings.getSupportEmail() + "."
                    : "This InventoryOS installation already has an organization. Ask its admin to add you as a user.");
        }
        Tenant.SubscriptionTier tier = edition.isCloud() ? settings.getDefaultTier() : edition.selfHostedTier();

        // 1. Clean and slugify organization name
        String slug = name.toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        if (slug.isEmpty()) {
            slug = "org";
        }

        // 2. Generate a unique orgCode using the suffixing rule
        String orgCode = slug;
        int suffix = 101;
        while (organizationRepository.existsByOrgCode(orgCode)) {
            orgCode = slug + "-" + suffix;
            suffix++;
        }

        // 3. Create and save the Organization
        Organization organization = Organization.builder()
                .name(name)
                .orgCode(orgCode)
                .contactEmail(contactEmail)
                .active(true)
                .build();
        organizationRepository.save(organization);
        log.info("Organization saved with orgCode: {}", orgCode);

        // 4. Create the default primary tenant for this organization
        String tenantCode = orgCode + "-default";
        Tenant tenant = Tenant.builder()
                .tenantCode(tenantCode)
                .orgCode(orgCode)
                .tenantName(name + " Default Warehouse")
                .contactEmail(contactEmail)
                .status(Tenant.TenantStatus.ACTIVE)
                .subscriptionTier(tier)
                .isTrial(false)
                .databaseSchema("tenant_" + tenantCode)
                .subscriptionStartDate(LocalDateTime.now())
                .build();
        // A paid default plan with a trial period starts as a trial that later drops to Free
        if (edition.isCloud() && settings.getTrialDays() > 0 && PlanCatalog.of(tier).monthlyPrice() > 0) {
            tenant.setIsTrial(true);
            tenant.setSubscriptionEndDate(LocalDateTime.now().plusDays(settings.getTrialDays()));
        }
        PlanCatalog.applyLimits(tenant);
        tenantRepository.save(tenant);
        log.info("Default tenant created: {}", tenantCode);

        // 5. Return mapping
        Map<String, String> result = new HashMap<>();
        result.put("orgCode", orgCode);
        result.put("tenantCode", tenantCode);
        return result;
    }

    @Transactional
    @CacheEvict(value = "tenants", allEntries = true)
    public TenantDto createTenant(TenantDto tenantDto) {
        String orgCode = tenantDto.getOrgCode();
        if (orgCode == null || orgCode.isEmpty()) {
            orgCode = "system";
        }
        return createTenant(tenantDto, orgCode, false);
    }

    @Transactional
    @CacheEvict(value = "tenants", allEntries = true)
    public TenantDto createTenant(TenantDto tenantDto, String orgCode, boolean callerIsSuperAdmin) {
        String activeOrgCode = orgCode;
        if (activeOrgCode == null || activeOrgCode.trim().isEmpty() || "null".equalsIgnoreCase(activeOrgCode)) {
            activeOrgCode = "system";
        }
        log.info("Creating tenant with name: {} for org: {}", tenantDto.getTenantName(), activeOrgCode);

        // The plan belongs to the organization: a new tenant inherits the org's tier and counts
        // against the org's tenant limit. Only a super admin may provision an explicit tier.
        List<Tenant> orgTenants = activeTenantsOf(activeOrgCode);
        if (edition.isCloud() && callerIsSuperAdmin && tenantDto.getSubscriptionTier() != null) {
            log.info("Super admin provisioning tenant with explicit tier {}", tenantDto.getSubscriptionTier());
        } else {
            Tenant.SubscriptionTier orgTier = edition.isSelfHosted() ? edition.selfHostedTier()
                    : orgTenants.isEmpty() ? Tenant.SubscriptionTier.BASIC : orgTierOf(orgTenants);
            PlanCatalog.Plan plan = PlanCatalog.of(orgTier);
            if (plan.maxTenants() != PlanCatalog.UNLIMITED && orgTenants.size() >= plan.maxTenants()) {
                throw new PlanLimitExceededException(String.format(
                        "Your %s plan allows %d tenant%s and your organization already has %d. Upgrade your plan to add more.",
                        plan.name(), plan.maxTenants(), plan.maxTenants() == 1 ? "" : "s", orgTenants.size()));
            }
            tenantDto.setSubscriptionTier(orgTier);
        }

        // Clean and slugify the tenant name
        String tenantSlug = tenantDto.getTenantName().toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        if (tenantSlug.isEmpty()) {
            tenantSlug = "warehouse";
        }

        // Concatenate: orgCode + "-" + tenantSlug
        String baseCode = activeOrgCode + "-" + tenantSlug;
        String tenantCode = baseCode;
        int suffix = 1;
        while (tenantRepository.existsByTenantCode(tenantCode)) {
            tenantCode = baseCode + "-" + suffix;
            suffix++;
        }

        tenantDto.setTenantCode(tenantCode);
        tenantDto.setOrgCode(activeOrgCode);

        if(tenantRepository.existsByTenantCode(tenantDto.getTenantCode())){
            throw new DuplicateTenantException("Tenant with code " + tenantDto.getTenantCode() + " already exists");
        }

        if(tenantRepository.existsByContactEmail(tenantDto.getTenantCode())){
            throw new DuplicateTenantException("Tenant with email " + tenantDto.getContactEmail() + "already exists");

        }

        Tenant tenant = mapToEntity(tenantDto);
        tenant.setDatabaseSchema("tenant_" + tenantDto.getTenantCode());
        tenant.setSubscriptionStartDate(LocalDateTime.now());

        if(tenant.getIsTrial()!=null && tenant.getIsTrial()){
            tenant.setSubscriptionEndDate(LocalDateTime.now().plusDays(30));
        }

        Tenant savedTenant = tenantRepository.save(tenant);

        publishTenantEvent("Tenant_Created",savedTenant);

        log.info("tenant created successfully with Id: {}",savedTenant.getId());
        return mapToDto(savedTenant);

    }

    @Transactional(readOnly = true)
    @Cacheable(value = "tenants", key = "#tenantCode")
    public TenantDto getTenantByCode(String tenantCode){
        log.info("Fetching tenant by Code: {}",tenantCode);

        Tenant tenant = tenantRepository.findByTenantCode(tenantCode)
                .orElseThrow(()-> new TenantNotFoundException("Tenant not found with code :" +tenantCode));
        return mapToDto(tenant);

    }

    @Transactional(readOnly = true)
    public TenantDto getTenantById(Long id) {
        log.info("Fetching tenant by Id: {}", id);
        Tenant tenant = tenantRepository.findById(id)
                .orElseThrow(() -> new TenantNotFoundException("Tenant not found with Id:" + id));
        return mapToDto(tenant);
    }

    @Transactional(readOnly = true)
    public List<TenantDto>getAllTenants() {
        log.info("Fetching all tenants");
        return tenantRepository.findAll().stream()
                .map(this::mapToDto)
                .collect(Collectors.toList());

    }

    /**
     * Tenants the caller may see: every tenant for a super admin, their organisation's tenants for an
     * org admin, otherwise only their own tenant. Identity headers come from the API gateway.
     */
    public List<TenantDto> getVisibleTenants(String roles, String orgCode, String tenantCode) {
        if (isSuperAdmin(roles)) {
            return getAllTenants();
        }
        if (hasRole(roles, "TENANT_ADMIN") && orgCode != null && !orgCode.isBlank()) {
            return getTenantsByOrgCode(orgCode);
        }
        if (tenantCode == null || tenantCode.isBlank()) {
            return List.of();
        }
        return tenantRepository.findByTenantCode(tenantCode).map(t -> List.of(mapToDto(t))).orElse(List.of());
    }

    @Transactional(readOnly = true)
    public List<TenantDto> getTenantsByStatus(Tenant.TenantStatus status) {
        log.info("Fetching tenants by status: {}", status);
        return tenantRepository.findByStatus(status).stream()
                .map(this::mapToDto)
                .collect(Collectors.toList());
    }

    @Transactional
    @CacheEvict(value = "tenants", key = "#tenantCode")
    public TenantDto updateTenant(String tenantCode, TenantDto tenantDTO) {
        log.info("Updating tenant with code: {}", tenantCode);

        Tenant tenant = tenantRepository.findByTenantCode(tenantCode)
                .orElseThrow(() -> new TenantNotFoundException("Tenant not found with code: " + tenantCode));

        tenant.setTenantName(tenantDTO.getTenantName());
        tenant.setDescription(tenantDTO.getDescription());
        tenant.setContactEmail(tenantDTO.getContactEmail());
        tenant.setContactPhone(tenantDTO.getContactPhone());
        tenant.setAddress(tenantDTO.getAddress());
        // Limits are not editable here: they follow the subscription tier (see changeSubscription)
        tenant.setMetadata(tenantDTO.getMetadata());

        Tenant updatedTenant = tenantRepository.save(tenant);

        publishTenantEvent("TENANT_UPDATED", updatedTenant);

        log.info("Tenant updated successfully: {}", tenantCode);
        return mapToDto(updatedTenant);

    }

    @Transactional
    @CacheEvict(value = "tenants", key = "#tenantCode")
    public void updateTenantStatus(String tenantCode, Tenant.TenantStatus status, String actor){
        log.info("Updating tenant status for code: {} to {}", tenantCode, status);

        Tenant tenant = tenantRepository.findByTenantCode(tenantCode)
                .orElseThrow(()-> new TenantNotFoundException("Tenant not found with code: " + tenantCode));

        tenant.setStatus(status);
        tenantRepository.save(tenant);

        publishTenantEvent("TENANT_STATUS_CHANGED", tenant);
        platformService.record(actor, "TENANT_STATUS_CHANGED", tenantCode, "Status set to " + status);
        log.info("Tenant status updated successfully: {}", tenantCode);


    }

    public void deleteTenant(String tenantCode){
        log.info("Deleting tenant with code: {}", tenantCode);

        Tenant tenant = tenantRepository.findByTenantCode(tenantCode)
                .orElseThrow(()-> new TenantNotFoundException("Tenant not found with code: " + tenantCode));


        tenant.setStatus(Tenant.TenantStatus.INACTIVE);
        tenantRepository.save(tenant);

        publishTenantEvent("TENANT_DELETED", tenant);

        log.info("Tenant marked as inactive: {}", tenantCode);
    }

    private void publishTenantEvent(String eventType,Tenant tenant){
        try{
            String message =String.format("{\"eventType\":\"%s\",\"tenantCode\":\"%s\",\"tenantId\":%d,\"status\":\"%s\"}",
                    eventType, tenant.getTenantCode(), tenant.getId(), tenant.getStatus());

            kafkaTemplate.send(Tenant_TOPIC,tenant.getTenantCode(),message);
            log.info("Published event {} for tenant {}",eventType,tenant
                    .getTenantCode());

        }catch (Exception e){
            log.error("Failed to publish tenant event:{}",e.getMessage());
        }
    }

    private TenantDto mapToDto(Tenant tenant){
        TenantDto dto = new TenantDto();
        dto.setId(tenant.getId());
        dto.setTenantCode(tenant.getTenantCode());
        dto.setOrgCode(tenant.getOrgCode());
        dto.setTenantName(tenant.getTenantName());
        dto.setDescription(tenant.getDescription());
        dto.setContactEmail(tenant.getContactEmail());
        dto.setContactPhone(tenant.getContactPhone());
        dto.setAddress(tenant.getAddress());
        dto.setStatus(tenant.getStatus());
        dto.setSubscriptionTier(tenant.getSubscriptionTier());
        dto.setMaxUsers(tenant.getMaxUsers());
        dto.setMaxStorageGb(tenant.getMaxStorageGb());
        dto.setApiRateLimit(tenant.getApiRateLimit());
        dto.setMaxWarehouses(tenant.getMaxWarehouses());
        dto.setMaxSkus(tenant.getMaxSkus());
        dto.setPlan(PlanCatalog.of(tenant.getSubscriptionTier()));
        dto.setCreatedAt(tenant.getCreatedAt());
        dto.setUpdatedAt(tenant.getUpdatedAt());
        dto.setSubscriptionStartDate(tenant.getSubscriptionStartDate());
        dto.setSubscriptionEndDate(tenant.getSubscriptionEndDate());
        dto.setIsTrial(tenant.getIsTrial());
        dto.setMetadata(tenant.getMetadata());
        return dto;

    }


    private Tenant mapToEntity(TenantDto dto){
        Tenant tenant = new Tenant();

        tenant.setTenantCode(dto.getTenantCode());
        tenant.setOrgCode(dto.getOrgCode());
        tenant.setTenantName(dto.getTenantName());
        tenant.setDescription(dto.getDescription());
        tenant.setContactEmail(dto.getContactEmail());
        tenant.setContactPhone(dto.getContactPhone());
        tenant.setAddress(dto.getAddress());
        tenant.setStatus(dto.getStatus() != null ? dto.getStatus() : Tenant.TenantStatus.ACTIVE);
        tenant.setSubscriptionTier(dto.getSubscriptionTier() != null ? dto.getSubscriptionTier() : Tenant.SubscriptionTier.BASIC);
        PlanCatalog.applyLimits(tenant);
        tenant.setIsTrial(dto.getIsTrial() != null ? dto.getIsTrial() : false);
        tenant.setMetadata(dto.getMetadata());

        return tenant;

    }


    public List<PlanCatalog.Plan> getPlans() {
        return PlanCatalog.all();
    }

    /**
     * Changes the plan of the whole organization the tenant belongs to and re-applies
     * the plan limits to every tenant of that organization.
     * Allowed for a SUPER_ADMIN, or a TENANT_ADMIN of the tenant's own organization.
     */
    @Transactional
    @CacheEvict(value = "tenants", allEntries = true)
    public TenantDto changeSubscription(String tenantCode, Tenant.SubscriptionTier tier, String callerOrgCode, String callerRoles, String actor) {
        if (edition.isSelfHosted()) {
            throw new SecurityException("Plans can't be changed on a self-hosted installation; it uses SELF_HOSTED_PLAN.");
        }
        Tenant target = tenantRepository.findByTenantCode(tenantCode)
                .orElseThrow(() -> new TenantNotFoundException("Tenant not found with code: " + tenantCode));

        boolean superAdmin = hasRole(callerRoles, "SUPER_ADMIN");
        boolean orgAdmin = hasRole(callerRoles, "TENANT_ADMIN")
                && callerOrgCode != null && callerOrgCode.equals(target.getOrgCode());
        if (!superAdmin && !orgAdmin) {
            throw new SecurityException("Only an admin of this organization can change its subscription plan");
        }

        PlanCatalog.Plan plan = PlanCatalog.of(tier);
        List<Tenant> orgTenants = tenantRepository.findByOrgCode(target.getOrgCode());
        long activeTenants = orgTenants.stream().filter(t -> t.getStatus() != Tenant.TenantStatus.INACTIVE).count();
        if (plan.maxTenants() != PlanCatalog.UNLIMITED && activeTenants > plan.maxTenants()) {
            throw new PlanLimitExceededException(String.format(
                    "Your organization has %d active tenants but the %s plan allows %d. Deactivate tenants before switching.",
                    activeTenants, plan.name(), plan.maxTenants()));
        }

        LocalDateTime now = LocalDateTime.now();
        for (Tenant t : orgTenants) {
            t.setSubscriptionTier(plan.tier());
            PlanCatalog.applyLimits(t);
            t.setIsTrial(false);
            t.setSubscriptionStartDate(now);
            t.setSubscriptionEndDate(null);
        }
        tenantRepository.saveAll(orgTenants);
        orgTenants.forEach(t -> publishTenantEvent("TENANT_SUBSCRIPTION_CHANGED", t));
        platformService.record(actor, "SUBSCRIPTION_CHANGED", target.getOrgCode(),
                "Organization moved to " + plan.name() + " (" + orgTenants.size() + " tenant(s))");

        log.info("Organization {} moved to plan {} ({} tenants)", target.getOrgCode(), plan.name(), orgTenants.size());
        return mapToDto(target);
    }

    /** Re-applies plan limits to every tenant whose stored limits drifted from its tier. */
    @Transactional
    @CacheEvict(value = "tenants", allEntries = true)
    public int reconcilePlanLimits() {
        if (edition.isSelfHosted()) {
            // Self-hosted: SELF_HOSTED_PLAN is authoritative for every organisation.
            List<Tenant> all = tenantRepository.findAll();
            all.forEach(t -> {
                t.setSubscriptionTier(edition.selfHostedTier());
                t.setIsTrial(false);
                t.setSubscriptionEndDate(null);
            });
        }
        List<Tenant> drifted = tenantRepository.findAll().stream()
                .filter(t -> !PlanCatalog.limitsMatch(t))
                .toList();
        drifted.forEach(PlanCatalog::applyLimits);
        tenantRepository.saveAll(drifted);
        return drifted.size();
    }

    private List<Tenant> activeTenantsOf(String orgCode) {
        return tenantRepository.findByOrgCode(orgCode).stream()
                .filter(t -> t.getStatus() != Tenant.TenantStatus.INACTIVE)
                .toList();
    }

    /** The organization's tier is the highest tier held by any of its tenants. */
    private Tenant.SubscriptionTier orgTierOf(List<Tenant> orgTenants) {
        return orgTenants.stream()
                .map(t -> PlanCatalog.of(t.getSubscriptionTier()).tier())
                .max(Comparator.naturalOrder())
                .orElse(Tenant.SubscriptionTier.BASIC);
    }

    private static boolean hasRole(String roles, String role) {
        if (roles == null) return false;
        return Arrays.stream(roles.split(","))
                .map(String::trim)
                .anyMatch(r -> r.equals(role) || r.equals("ROLE_" + role));
    }

    public static boolean isSuperAdmin(String roles) {
        return hasRole(roles, "SUPER_ADMIN");
    }

    // ---------------------------------------------------------------------------------
    // Platform analytics (super admin). Everything is derived from tenant/org records.
    // Historical MRR assumes each tenant held its current tier since creation, and a
    // non-active tenant stopped paying at its last update — the tables keep no tier history.
    // ---------------------------------------------------------------------------------

    @Transactional(readOnly = true)
    public Map<String, Object> getPlatformAnalytics(int days) {
        log.info("Computing platform analytics for the last {} days", days);
        List<Tenant> tenants = tenantRepository.findAll();
        List<Organization> organizations = organizationRepository.findAll();

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime periodStart = now.minusDays(days);
        LocalDateTime previousStart = periodStart.minusDays(days);

        List<Tenant> active = tenants.stream().filter(t -> t.getStatus() == Tenant.TenantStatus.ACTIVE).toList();
        // The plan is billed once per organization, at the org's tier
        double mrr = orgMrr(active);
        double mrrBefore = mrrAt(tenants, periodStart);
        long activeBefore = activeAt(tenants, periodStart);
        Map<String, List<Tenant>> activeByOrg = active.stream().collect(Collectors.groupingBy(Tenant::getOrgCode));
        long activeOrgs = activeByOrg.size();
        long payingOrgs = activeByOrg.values().stream().filter(g -> PlanCatalog.of(orgTierOf(g)).monthlyPrice() > 0).count();
        long activeOrgsBefore = tenants.stream().filter(t -> wasActiveAt(t, periodStart)).map(Tenant::getOrgCode).distinct().count();
        double arpu = activeOrgs == 0 ? 0 : mrr / activeOrgs;
        double arpuBefore = activeOrgsBefore == 0 ? 0 : mrrBefore / activeOrgsBefore;

        long newTenants = countBetween(tenants, Tenant::getCreatedAt, periodStart, now);
        long churned = countChurnedBetween(tenants, periodStart, now);
        long previousChurned = countChurnedBetween(tenants, previousStart, periodStart);
        long previousBase = activeAt(tenants, previousStart);
        double churnRate = activeBefore == 0 ? 0 : churned * 100.0 / activeBefore;
        double previousChurnRate = previousBase == 0 ? 0 : previousChurned * 100.0 / previousBase;

        long newOrgs = organizations.stream()
                .filter(o -> o.getCreatedAt() != null && !o.getCreatedAt().isBefore(periodStart)).count();

        List<Map<String, Object>> kpis = new ArrayList<>();
        kpis.add(kpi("Monthly Recurring Revenue", money(mrr), pctChange(mrrBefore, mrr), direction(mrr - mrrBefore), mrr >= mrrBefore, "DollarSign"));
        kpis.add(kpi("Active Tenants", String.valueOf(active.size()), signed(active.size() - activeBefore), direction(active.size() - activeBefore), active.size() >= activeBefore, "Building2"));
        kpis.add(kpi("Organizations", String.valueOf(organizations.size()), "+" + newOrgs + " new", direction(newOrgs), true, "Globe"));
        kpis.add(kpi("Paying Organizations", String.valueOf(payingOrgs), activeOrgs == 0 ? "0%" : Math.round(payingOrgs * 100.0 / activeOrgs) + "% of active", "flat", true, "Users"));
        kpis.add(kpi("ARPU (per org)", money(arpu), pctChange(arpuBefore, arpu), direction(arpu - arpuBefore), arpu >= arpuBefore, "TrendingUp"));
        kpis.add(kpi("Churn Rate", String.format("%.1f%%", churnRate), String.format("%+.1f pp", churnRate - previousChurnRate), direction(churnRate - previousChurnRate), churnRate <= previousChurnRate, "Activity"));

        // Trend: daily buckets up to a month, weekly up to ~4 months, monthly beyond
        List<Map<String, Object>> revenueTrend = new ArrayList<>();
        int stepDays = days <= 31 ? 1 : days <= 120 ? 7 : 30;
        java.time.format.DateTimeFormatter fmt = java.time.format.DateTimeFormatter.ofPattern(stepDays == 30 ? "MMM yy" : "MMM d", Locale.ENGLISH);
        for (LocalDateTime bucketStart = periodStart; bucketStart.isBefore(now); bucketStart = bucketStart.plusDays(stepDays)) {
            LocalDateTime bucketEnd = bucketStart.plusDays(stepDays).isAfter(now) ? now : bucketStart.plusDays(stepDays);
            Map<String, Object> point = new LinkedHashMap<>();
            point.put("label", bucketEnd.format(fmt));
            point.put("revenue", Math.round(mrrAt(tenants, bucketEnd)));
            point.put("tenants", activeAt(tenants, bucketEnd));
            point.put("newTenants", countBetween(tenants, Tenant::getCreatedAt, bucketStart, bucketEnd));
            revenueTrend.add(point);
        }

        List<Map<String, Object>> planDistribution = new ArrayList<>();
        for (PlanCatalog.Plan plan : PlanCatalog.all()) {
            List<Tenant> onPlan = active.stream().filter(t -> PlanCatalog.of(t.getSubscriptionTier()).tier() == plan.tier()).toList();
            Map<String, Object> point = new LinkedHashMap<>();
            point.put("tier", plan.tier());
            point.put("name", plan.name());
            point.put("value", onPlan.size());
            point.put("mrr", activeByOrg.values().stream()
                    .filter(g -> orgTierOf(g) == plan.tier())
                    .count() * plan.monthlyPrice());
            planDistribution.add(point);
        }

        List<Map<String, Object>> statusBreakdown = new ArrayList<>();
        for (Tenant.TenantStatus status : Tenant.TenantStatus.values()) {
            Map<String, Object> point = new LinkedHashMap<>();
            point.put("status", status);
            point.put("value", tenants.stream().filter(t -> t.getStatus() == status).count());
            statusBreakdown.add(point);
        }

        Map<String, String> orgNames = organizations.stream()
                .collect(Collectors.toMap(Organization::getOrgCode, Organization::getName, (a, b) -> a));
        List<Map<String, Object>> topOrganizations = active.stream()
                .collect(Collectors.groupingBy(Tenant::getOrgCode))
                .entrySet().stream()
                .map(e -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("orgCode", e.getKey());
                    row.put("name", orgNames.getOrDefault(e.getKey(), e.getKey()));
                    row.put("tenants", e.getValue().size());
                    row.put("plan", PlanCatalog.of(orgTierOf(e.getValue())).name());
                    row.put("mrr", (double) PlanCatalog.of(orgTierOf(e.getValue())).monthlyPrice());
                    return row;
                })
                .sorted(Comparator.comparingDouble((Map<String, Object> r) -> (Double) r.get("mrr")).reversed()
                        .thenComparing(r -> -((Integer) r.get("tenants"))))
                .limit(8)
                .toList();

        List<Map<String, Object>> recentSignups = tenants.stream()
                .filter(t -> t.getCreatedAt() != null)
                .sorted(Comparator.comparing(Tenant::getCreatedAt).reversed())
                .limit(6)
                .map(t -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("tenantCode", t.getTenantCode());
                    row.put("tenantName", t.getTenantName());
                    row.put("orgCode", t.getOrgCode());
                    row.put("plan", PlanCatalog.of(t.getSubscriptionTier()).name());
                    row.put("status", t.getStatus());
                    row.put("createdAt", t.getCreatedAt().toString());
                    return row;
                })
                .toList();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("periodDays", days);
        response.put("generatedAt", now.toString());
        response.put("kpis", kpis);
        response.put("revenueTrend", revenueTrend);
        response.put("planDistribution", planDistribution);
        response.put("statusBreakdown", statusBreakdown);
        response.put("topOrganizations", topOrganizations);
        response.put("recentSignups", recentSignups);
        return response;
    }

    private double priceOf(Tenant tenant) {
        return PlanCatalog.of(tenant.getSubscriptionTier()).monthlyPrice();
    }

    private boolean wasActiveAt(Tenant t, LocalDateTime at) {
        if (t.getCreatedAt() == null || t.getCreatedAt().isAfter(at)) return false;
        return t.getStatus() == Tenant.TenantStatus.ACTIVE
                || (t.getUpdatedAt() != null && t.getUpdatedAt().isAfter(at));
    }

    private double mrrAt(List<Tenant> tenants, LocalDateTime at) {
        return orgMrr(tenants.stream().filter(t -> wasActiveAt(t, at)).toList());
    }

    /** Sum of plan prices, charged once per organization at the highest tier among its given tenants. */
    private double orgMrr(List<Tenant> tenants) {
        return tenants.stream()
                .collect(Collectors.groupingBy(Tenant::getOrgCode))
                .values().stream()
                .mapToDouble(group -> PlanCatalog.of(orgTierOf(group)).monthlyPrice())
                .sum();
    }

    private long activeAt(List<Tenant> tenants, LocalDateTime at) {
        return tenants.stream().filter(t -> wasActiveAt(t, at)).count();
    }

    private long countBetween(List<Tenant> tenants, java.util.function.Function<Tenant, LocalDateTime> date,
                              LocalDateTime from, LocalDateTime to) {
        return tenants.stream()
                .map(date)
                .filter(d -> d != null && !d.isBefore(from) && d.isBefore(to))
                .count();
    }

    private long countChurnedBetween(List<Tenant> tenants, LocalDateTime from, LocalDateTime to) {
        return tenants.stream()
                .filter(t -> t.getStatus() != Tenant.TenantStatus.ACTIVE)
                .filter(t -> t.getUpdatedAt() != null && !t.getUpdatedAt().isBefore(from) && t.getUpdatedAt().isBefore(to))
                .count();
    }

    private Map<String, Object> kpi(String label, String value, String change, String direction, boolean good, String icon) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("label", label);
        map.put("value", value);
        map.put("change", change);
        map.put("direction", direction);
        map.put("good", good);
        map.put("icon", icon);
        return map;
    }

    private static String money(double amount) {
        return "$" + String.format("%,.0f", amount);
    }

    private static String pctChange(double before, double after) {
        if (before == 0) return after == 0 ? "0%" : "new";
        return String.format("%+.1f%%", (after - before) * 100.0 / before);
    }

    private static String signed(long delta) {
        return (delta >= 0 ? "+" : "") + delta;
    }

    private static String direction(double delta) {
        return delta > 0 ? "up" : delta < 0 ? "down" : "flat";
    }

    @Transactional(readOnly = true)
    /** Super admins see the whole platform; an org admin sees the same figures for their organisation only. */
    public Map<String, Object> getPlatformDashboard(String roles, String orgCode) {
        log.info("Computing dashboard metrics");
        List<Tenant> tenants = isSuperAdmin(roles) ? tenantRepository.findAll()
                : (orgCode != null && !orgCode.isBlank()) ? tenantRepository.findByOrgCode(orgCode) : List.of();

        long totalTenants = tenants.size();
        long activeTenants = tenants.stream().filter(t -> t.getStatus() == Tenant.TenantStatus.ACTIVE).count();

        double mrr = 0;
        int totalSeats = 0;
        int totalStorage = 0;

        for (Tenant t : tenants) {
            if (t.getStatus() == Tenant.TenantStatus.ACTIVE) {
                // Unlimited (-1) allocations are not summed
                int seats = t.getMaxUsers() != null ? Math.max(0, t.getMaxUsers()) : 0;
                int storage = t.getMaxStorageGb() != null ? Math.max(0, t.getMaxStorageGb()) : 0;
                totalSeats += seats;
                totalStorage += storage;
            }
        }

        mrr = orgMrr(tenants.stream().filter(t -> t.getStatus() == Tenant.TenantStatus.ACTIVE).toList());
        double arr = mrr * 12;
        double arpu = activeTenants > 0 ? mrr / activeTenants : 0;

        // 1. System Metrics
        List<Map<String, Object>> systemMetrics = new ArrayList<>();
        systemMetrics.add(createDashboardMetric("Total Tenants", String.format("%,d", totalTenants), "+23", "up", "this month", "Building2"));
        systemMetrics.add(createDashboardMetric("Active Seats", String.format("%,d", totalSeats), "+2.8k", "up", "this week", "Users"));
        systemMetrics.add(createDashboardMetric("Total Storage", String.format("%,d GB", totalStorage), "+340k", "up", "this month", "Package"));
        systemMetrics.add(createDashboardMetric("Orders/Day", String.format("%,.0f", activeTenants * 12.0 + 10.0), "+12%", "up", "vs last month", "ShoppingCart"));
        systemMetrics.add(createDashboardMetric("API Uptime", "99.99%", "0%", "neutral", "Last 30 days", "Server"));
        systemMetrics.add(createDashboardMetric("Avg Response", "42ms", "-8ms", "up", "P99: 180ms", "Activity"));

        // 2. Service Health
        List<Map<String, Object>> serviceHealth = new ArrayList<>();
        serviceHealth.add(createServiceHealthPoint("Auth Service", "healthy", "12ms", "99.99%", "Shield"));
        serviceHealth.add(createServiceHealthPoint("Inventory Service", "healthy", "38ms", "99.98%", "Package"));
        serviceHealth.add(createServiceHealthPoint("Order Service", "healthy", "45ms", "99.99%", "ShoppingCart"));
        serviceHealth.add(createServiceHealthPoint("Warehouse Service", "healthy", "32ms", "99.99%", "HardDrive"));
        serviceHealth.add(createServiceHealthPoint("Tenant Service", "healthy", "15ms", "99.99%", "Building2"));
        serviceHealth.add(createServiceHealthPoint("Billing Service", "healthy", "52ms", "99.97%", "Database"));

        // 3. Infrastructure Metrics
        List<Map<String, Object>> infrastructureMetrics = new ArrayList<>();
        infrastructureMetrics.add(createInfrastructureMetric("CPU Usage", "34%", "Cpu", "text-success"));
        infrastructureMetrics.add(createInfrastructureMetric("Memory", "62%", "HardDrive", "text-warning"));
        infrastructureMetrics.add(createInfrastructureMetric("Network I/O", "2.4 Gbps", "Wifi", "text-info"));
        infrastructureMetrics.add(createInfrastructureMetric("DB Connections", String.format("%d/2000", activeTenants * 5 + 20), "Database", "text-primary"));

        // 4. Revenue Data
        List<Map<String, Object>> revenueData = new ArrayList<>();
        revenueData.add(createRevenuePoint("MRR", "$" + String.format("%,.0f", mrr), "+8.4%"));
        revenueData.add(createRevenuePoint("ARR", "$" + String.format("%,.2fM", arr / 1000000.0), "+22.1%"));
        revenueData.add(createRevenuePoint("Churn Rate", "1.2%", "-0.3%"));
        revenueData.add(createRevenuePoint("ARPU", "$" + String.format("%,.0f", arpu), "+5.6%"));

        // 5. Top Tenants by Revenue
        List<Map<String, Object>> topTenants = new ArrayList<>();
        tenants.stream()
            .sorted((a, b) -> {
                int seatsA = a.getMaxUsers() != null ? a.getMaxUsers() : 0;
                int seatsB = b.getMaxUsers() != null ? b.getMaxUsers() : 0;
                return Integer.compare(seatsB, seatsA);
            })
            .limit(5)
            .forEach(t -> {
                Map<String, Object> point = new HashMap<>();
                point.put("name", t.getTenantName());
                point.put("users", t.getMaxUsers() != null ? t.getMaxUsers() : 0);
                point.put("skus", (t.getMaxStorageGb() != null ? t.getMaxStorageGb() : 10) * 8);
                point.put("orders", (t.getMaxUsers() != null ? t.getMaxUsers() : 10) * 42);
                
                double tenantMRR = priceOf(t);
                point.put("mrr", "$" + String.format("%,.0f", tenantMRR));
                point.put("status", t.getSubscriptionTier() != null ? t.getSubscriptionTier().toString() : "BASIC");
                point.put("health", 95 + (t.getId() % 5));
                topTenants.add(point);
            });

        // 6. Recent Alerts (dynamic warnings based on tenant capacity)
        List<Map<String, Object>> recentAlerts = new ArrayList<>();
        for (Tenant t : tenants) {
            if (t.getStatus() == Tenant.TenantStatus.SUSPENDED) {
                recentAlerts.add(createAlertPoint("Suspended tenant detected: '" + t.getTenantName() + "'", "error", "10 min ago"));
            } else if (t.getMaxStorageGb() != null && t.getMaxStorageGb() > 500) {
                recentAlerts.add(createAlertPoint("Enterprise storage volume allocated to tenant '" + t.getTenantName() + "'", "info", "1 hr ago"));
            } else if (t.getMaxUsers() != null && t.getMaxUsers() > 50) {
                recentAlerts.add(createAlertPoint("Tenant '" + t.getTenantName() + "' seat capacity is at premium capacity limits", "warning", "4 hrs ago"));
            }
        }
        // Fallbacks if no alerts
        if (recentAlerts.isEmpty()) {
            recentAlerts.add(createAlertPoint("All cloud storage zones operational", "info", "5 min ago"));
            recentAlerts.add(createAlertPoint("No pending tenant status warnings", "info", "2 hrs ago"));
        }

        Map<String, Object> response = new HashMap<>();
        response.put("systemMetrics", systemMetrics);
        response.put("serviceHealth", serviceHealth);
        response.put("infrastructureMetrics", infrastructureMetrics);
        response.put("revenueData", revenueData);
        response.put("topTenants", topTenants);
        response.put("recentAlerts", recentAlerts);

        return response;
    }

    private Map<String, Object> createDashboardMetric(String label, String value, String change, String trend, String period, String icon) {
        Map<String, Object> map = new HashMap<>();
        map.put("label", label);
        map.put("value", value);
        map.put("change", change);
        map.put("trend", trend);
        map.put("period", period);
        map.put("icon", icon);
        return map;
    }

    private Map<String, Object> createServiceHealthPoint(String name, String status, String latency, String uptime, String icon) {
        Map<String, Object> map = new HashMap<>();
        map.put("name", name);
        map.put("status", status);
        map.put("latency", latency);
        map.put("uptime", uptime);
        map.put("icon", icon);
        return map;
    }

    private Map<String, Object> createInfrastructureMetric(String label, String value, String icon, String color) {
        Map<String, Object> map = new HashMap<>();
        map.put("label", label);
        map.put("value", value);
        map.put("icon", icon);
        map.put("color", color);
        return map;
    }

    private Map<String, Object> createRevenuePoint(String label, String value, String change) {
        Map<String, Object> map = new HashMap<>();
        map.put("label", label);
        map.put("value", value);
        map.put("change", change);
        return map;
    }

    private Map<String, Object> createAlertPoint(String message, String severity, String time) {
        Map<String, Object> map = new HashMap<>();
        map.put("message", message);
        map.put("severity", severity);
        map.put("time", time);
        return map;
    }

    @Transactional(readOnly = true)
    public List<TenantDto> getTenantsByOrgCode(String orgCode) {
        log.info("Fetching tenants for organization: {}", orgCode);
        return tenantRepository.findByOrgCode(orgCode).stream()
                .map(this::mapToDto)
                .collect(Collectors.toList());
    }
}
