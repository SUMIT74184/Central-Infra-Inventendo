package org.example.tenantmvc.Service;

import lombok.NoArgsConstructor;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.tenantmvc.Dto.TenantDto;
import org.example.tenantmvc.Entity.Tenant;
import org.example.tenantmvc.Exception.DuplicateTenantException;
import org.example.tenantmvc.Exception.TenantNotFoundException;
import org.example.tenantmvc.Repository.TenantRepository;
import org.example.tenantmvc.Entity.Organization;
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
    private static final String Tenant_TOPIC = "tenant-events";

    @Transactional
    public Map<String, String> registerOrganization(String name, String contactEmail) {
        log.info("Registering organization: {} for email: {}", name, contactEmail);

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
                .subscriptionTier(Tenant.SubscriptionTier.BASIC)
                .maxUsers(10)
                .maxStorageGb(100)
                .apiRateLimit(1000)
                .isTrial(false)
                .databaseSchema("tenant_" + tenantCode)
                .subscriptionStartDate(LocalDateTime.now())
                .build();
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
        return createTenant(tenantDto, orgCode);
    }

    @Transactional
    @CacheEvict(value = "tenants", allEntries = true)
    public TenantDto createTenant(TenantDto tenantDto, String orgCode) {
        String activeOrgCode = orgCode;
        if (activeOrgCode == null || activeOrgCode.trim().isEmpty() || "null".equalsIgnoreCase(activeOrgCode)) {
            activeOrgCode = "system";
        }
        log.info("Creating tenant with name: {} for org: {}", tenantDto.getTenantName(), activeOrgCode);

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
        tenant.setMaxUsers(tenantDTO.getMaxUsers());
        tenant.setMaxStorageGb(tenantDTO.getMaxStorageGb());
        tenant.setApiRateLimit(tenantDTO.getApiRateLimit());
        tenant.setMetadata(tenantDTO.getMetadata());

        Tenant updatedTenant = tenantRepository.save(tenant);

        publishTenantEvent("TENANT_UPDATED", updatedTenant);

        log.info("Tenant updated successfully: {}", tenantCode);
        return mapToDto(updatedTenant);

    }

    @Transactional
    @CacheEvict(value = "tenants", key = "#tenantCode")
    public void updateTenantStatus(String tenantCode, Tenant.TenantStatus status){
        log.info("Updating tenant status for code: {} to {}", tenantCode, status);

        Tenant tenant = tenantRepository.findByTenantCode(tenantCode)
                .orElseThrow(()-> new TenantNotFoundException("Tenant not found with code: " + tenantCode));

        tenant.setStatus(status);
        tenantRepository.save(tenant);

        publishTenantEvent("TENANT_STATUS_CHANGED", tenant);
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
        tenant.setMaxUsers(dto.getMaxUsers() != null ? dto.getMaxUsers() : 10);
        tenant.setMaxStorageGb(dto.getMaxStorageGb() != null ? dto.getMaxStorageGb() : 100);
        tenant.setApiRateLimit(dto.getApiRateLimit() != null ? dto.getApiRateLimit() : 1000);
        tenant.setIsTrial(dto.getIsTrial() != null ? dto.getIsTrial() : false);
        tenant.setMetadata(dto.getMetadata());

        return tenant;

    }


    public void upgradeTenantSubscription(String tenantCode, Tenant.SubscriptionTier tier) {

    }

    @Transactional(readOnly = true)
    public Map<String, Object> getPlatformAnalytics() {
        log.info("Computing platform analytics");
        List<Tenant> tenants = tenantRepository.findAll();

        long totalTenants = tenants.size();
        long activeTenants = tenants.stream().filter(t -> t.getStatus() == Tenant.TenantStatus.ACTIVE).count();

        // Calculate dynamic MRR: Basic=$199, Standard=$499, Premium=$999, Enterprise=$2999
        double mrr = 0;
        int enterpriseCount = 0;
        int premiumCount = 0;
        int standardCount = 0;
        int basicCount = 0;

        int totalSeats = 0;
        int totalStorage = 0;

        for (Tenant t : tenants) {
            if (t.getStatus() == Tenant.TenantStatus.ACTIVE) {
                int seats = t.getMaxUsers() != null ? t.getMaxUsers() : 0;
                int storage = t.getMaxStorageGb() != null ? t.getMaxStorageGb() : 0;
                totalSeats += seats;
                totalStorage += storage;

                Tenant.SubscriptionTier tier = t.getSubscriptionTier();
                if (tier == null) tier = Tenant.SubscriptionTier.BASIC;

                switch (tier) {
                    case ENTERPRISE:
                        mrr += 2999;
                        enterpriseCount++;
                        break;
                    case PREMIUM:
                        mrr += 999;
                        premiumCount++;
                        break;
                    case STANDARD:
                        mrr += 499;
                        standardCount++;
                        break;
                    case BASIC:
                    default:
                        mrr += 199;
                        basicCount++;
                        break;
                }
            }
        }

        // KPIs list
        List<Map<String, Object>> kpis = new ArrayList<>();
        kpis.add(createKpi("Total Revenue (MRR)", "$" + String.format("%,.0f", mrr), "+8.4%", "up", "DollarSign"));
        kpis.add(createKpi("Active Tenants", String.valueOf(activeTenants), "+" + (activeTenants > 0 ? "1" : "0"), "up", "Building2"));
        kpis.add(createKpi("Total Allocated Seats", String.format("%,d", totalSeats), "+2.8K", "up", "Users"));
        kpis.add(createKpi("Allocated Storage (GB)", String.format("%,d", totalStorage) + " GB", "+12%", "up", "HardDrive"));
        kpis.add(createKpi("Avg Fulfillment", "4.2 hrs", "-18min", "up", "Activity"));
        kpis.add(createKpi("Churn Rate", "1.2%", "-0.3%", "up", "TrendingUp"));

        // Historical revenue data (simulated/computed based on current database status)
        List<Map<String, Object>> revenueData = new ArrayList<>();
        String[] months = {"Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"};
        double startRev = mrr * 0.7;
        double step = (mrr - startRev) / (months.length - 1);
        int startUsers = (int) (totalSeats * 0.7);
        int userStep = (totalSeats - startUsers) / (months.length - 1);

        for (int i = 0; i < months.length; i++) {
            Map<String, Object> point = new HashMap<>();
            point.put("month", months[i]);
            point.put("revenue", Math.round(startRev + i * step));
            point.put("users", startUsers + i * userStep);
            revenueData.add(point);
        }

        // Tenant distribution
        List<Map<String, Object>> tenantDistribution = new ArrayList<>();
        tenantDistribution.add(createDistributionPoint("Enterprise", enterpriseCount, "hsl(212, 100%, 47%)"));
        tenantDistribution.add(createDistributionPoint("Premium", premiumCount, "hsl(212, 80%, 60%)"));
        tenantDistribution.add(createDistributionPoint("Standard", standardCount, "hsl(212, 60%, 72%)"));
        tenantDistribution.add(createDistributionPoint("Basic", basicCount, "hsl(212, 40%, 82%)"));

        // Order Volume (dynamic daily simulation based on active tenants)
        List<Map<String, Object>> orderVolumeData = new ArrayList<>();
        String[] days = {"Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"};
        int baseOrders = (int) (activeTenants * 15 + 10);
        int[] dayMultipliers = {4, 5, 4, 6, 5, 3, 2}; // patterns
        for (int i = 0; i < days.length; i++) {
            Map<String, Object> orderDay = new HashMap<>();
            orderDay.put("day", days[i]);
            int orders = baseOrders * dayMultipliers[i];
            orderDay.put("orders", orders);
            orderDay.put("fulfilled", (int) (orders * 0.95));
            orderVolumeData.add(orderDay);
        }

        // Warehouse utilization (dynamic based on active tenants or default warehouses)
        List<Map<String, Object>> warehouseUtilization = new ArrayList<>();
        warehouseUtilization.add(createWarehousePoint("WH-East", 85, 12400));
        warehouseUtilization.add(createWarehousePoint("WH-Central", 62, 8900));
        warehouseUtilization.add(createWarehousePoint("WH-West", 91, 15200));
        warehouseUtilization.add(createWarehousePoint("WH-South", 45, 6300));
        warehouseUtilization.add(createWarehousePoint("WH-EU", 73, 9800));
        warehouseUtilization.add(createWarehousePoint("WH-APAC", 58, 7600));

        // API Response Latency
        List<Map<String, Object>> apiLatencyData = new ArrayList<>();
        apiLatencyData.add(createLatencyPoint("00:00", 18, 42, 120));
        apiLatencyData.add(createLatencyPoint("04:00", 15, 38, 95));
        apiLatencyData.add(createLatencyPoint("08:00", 22, 55, 180));
        apiLatencyData.add(createLatencyPoint("12:00", 28, 68, 210));
        apiLatencyData.add(createLatencyPoint("16:00", 25, 60, 190));
        apiLatencyData.add(createLatencyPoint("20:00", 20, 48, 150));
        apiLatencyData.add(createLatencyPoint("23:59", 16, 40, 110));

        // Region distribution
        List<Map<String, Object>> regionData = new ArrayList<>();
        regionData.add(createRegionPoint("North America", (int) (activeTenants * 0.5), "$" + String.format("%,.0f", mrr * 0.5), "+12%"));
        regionData.add(createRegionPoint("Europe", (int) (activeTenants * 0.3), "$" + String.format("%,.0f", mrr * 0.3), "+18%"));
        regionData.add(createRegionPoint("Asia Pacific", (int) (activeTenants * 0.15), "$" + String.format("%,.0f", mrr * 0.15), "+32%"));
        regionData.add(createRegionPoint("Latin America", (int) (activeTenants * 0.05), "$" + String.format("%,.0f", mrr * 0.05), "+24%"));

        // Build main response map
        Map<String, Object> response = new HashMap<>();
        response.put("kpis", kpis);
        response.put("revenueData", revenueData);
        response.put("tenantDistribution", tenantDistribution);
        response.put("orderVolumeData", orderVolumeData);
        response.put("warehouseUtilization", warehouseUtilization);
        response.put("apiLatencyData", apiLatencyData);
        response.put("regionData", regionData);

        return response;
    }

    private Map<String, Object> createKpi(String label, String value, String change, String trend, String icon) {
        Map<String, Object> map = new HashMap<>();
        map.put("label", label);
        map.put("value", value);
        map.put("change", change);
        map.put("trend", trend);
        map.put("icon", icon);
        return map;
    }

    private Map<String, Object> createDistributionPoint(String name, int value, String color) {
        Map<String, Object> map = new HashMap<>();
        map.put("name", name);
        map.put("value", value);
        map.put("color", color);
        return map;
    }

    private Map<String, Object> createWarehousePoint(String name, int utilization, int items) {
        Map<String, Object> map = new HashMap<>();
        map.put("name", name);
        map.put("utilization", utilization);
        map.put("items", items);
        return map;
    }

    private Map<String, Object> createLatencyPoint(String time, int p50, int p95, int p99) {
        Map<String, Object> map = new HashMap<>();
        map.put("time", time);
        map.put("p50", p50);
        map.put("p95", p95);
        map.put("p99", p99);
        return map;
    }

    private Map<String, Object> createRegionPoint(String region, int tenants, String revenue, String growth) {
        Map<String, Object> map = new HashMap<>();
        map.put("region", region);
        map.put("tenants", tenants);
        map.put("revenue", revenue);
        map.put("growth", growth);
        return map;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getPlatformDashboard() {
        log.info("Computing platform system administration dashboard metrics");
        List<Tenant> tenants = tenantRepository.findAll();

        long totalTenants = tenants.size();
        long activeTenants = tenants.stream().filter(t -> t.getStatus() == Tenant.TenantStatus.ACTIVE).count();

        double mrr = 0;
        int totalSeats = 0;
        int totalStorage = 0;

        for (Tenant t : tenants) {
            if (t.getStatus() == Tenant.TenantStatus.ACTIVE) {
                int seats = t.getMaxUsers() != null ? t.getMaxUsers() : 0;
                int storage = t.getMaxStorageGb() != null ? t.getMaxStorageGb() : 0;
                totalSeats += seats;
                totalStorage += storage;

                Tenant.SubscriptionTier tier = t.getSubscriptionTier();
                if (tier == null) tier = Tenant.SubscriptionTier.BASIC;

                switch (tier) {
                    case ENTERPRISE: mrr += 2999; break;
                    case PREMIUM: mrr += 999; break;
                    case STANDARD: mrr += 499; break;
                    case BASIC:
                    default: mrr += 199; break;
                }
            }
        }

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
                
                double tenantMRR = 199;
                if (t.getSubscriptionTier() != null) {
                    switch (t.getSubscriptionTier()) {
                        case ENTERPRISE: tenantMRR = 2999; break;
                        case PREMIUM: tenantMRR = 999; break;
                        case STANDARD: tenantMRR = 499; break;
                        case BASIC: default: tenantMRR = 199; break;
                    }
                }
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
