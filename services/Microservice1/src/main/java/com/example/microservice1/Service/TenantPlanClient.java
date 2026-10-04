package com.example.microservice1.Service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

/**
 * Reads a tenant's plan limits from the tenant service.
 * Fails open: if the tenant service is unreachable the limit is treated as unlimited.
 */
@Component
@Slf4j
public class TenantPlanClient {

    public static final int UNLIMITED = -1;

    private final RestTemplate restTemplate;
    private final String tenantServiceUrl;

    public TenantPlanClient(@Value("${tenant.service.url:${TENANT_SERVICE_URL:http://tenant-service:8084}}") String tenantServiceUrl) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(2000);
        factory.setReadTimeout(3000);
        this.restTemplate = new RestTemplate(factory);
        this.tenantServiceUrl = tenantServiceUrl;
    }

    /**
     * Throws PlanLimitExceededException when the tenant already uses {@code current} of its
     * {@code field} limit (e.g. "maxWarehouses").
     */
    public void enforce(String tenantCode, String field, long current, String resourceLabel) {
        Map<String, Object> tenant = fetch(tenantCode);
        if (tenant == null) return;
        int limit = tenant.get(field) instanceof Number n ? n.intValue() : UNLIMITED;
        if (limit == UNLIMITED || current < limit) return;

        String planName = tenant.get("plan") instanceof Map<?, ?> plan && plan.get("name") != null
                ? plan.get("name").toString() : "current";
        String label = limit == 1 && resourceLabel.endsWith("s")
                ? resourceLabel.substring(0, resourceLabel.length() - 1) : resourceLabel;
        throw new PlanLimitExceededException(String.format(
                "Your %s plan allows %d %s and you already have %d. Upgrade your plan to add more.",
                planName, limit, label, current));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> fetch(String tenantCode) {
        try {
            return restTemplate.getForObject(tenantServiceUrl + "/api/v1/tenants/{code}", Map.class, tenantCode);
        } catch (Exception e) {
            log.warn("Could not load plan limits for tenant {} ({}); not enforcing", tenantCode, e.getMessage());
            return null;
        }
    }

    public static class PlanLimitExceededException extends RuntimeException {
        public PlanLimitExceededException(String message) {
            super(message);
        }
    }
}
