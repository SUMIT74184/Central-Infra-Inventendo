package org.example.auth.Service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

/**
 * Reads a tenant's plan limits from the tenant service.
 * Fails open: if the tenant service is unreachable the limit is treated as unlimited,
 * so an outage there never blocks user management.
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

    /** Returns the tenant's limit for the given field (e.g. "maxUsers"), or UNLIMITED when unknown. */
    public int limitFor(String tenantCode, String field) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> tenant = restTemplate.getForObject(tenantServiceUrl + "/api/v1/tenants/{code}", Map.class, tenantCode);
            Object value = tenant != null ? tenant.get(field) : null;
            return value instanceof Number n ? n.intValue() : UNLIMITED;
        } catch (Exception e) {
            log.warn("Could not load plan limits for tenant {} ({}); not enforcing {}", tenantCode, e.getMessage(), field);
            return UNLIMITED;
        }
    }

    public record PasswordPolicy(int minLength, boolean requireComplexity) {}

    /** Password policy from System Settings; defaults to 8 characters when unavailable. */
    public PasswordPolicy passwordPolicy() {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> s = restTemplate.getForObject(tenantServiceUrl + "/api/v1/tenants/platform/public-settings", Map.class);
            if (s != null) {
                int min = s.get("passwordMinLength") instanceof Number n ? n.intValue() : 8;
                return new PasswordPolicy(min, Boolean.TRUE.equals(s.get("passwordRequireComplexity")));
            }
        } catch (Exception e) {
            log.warn("Could not load password policy ({}); using defaults", e.getMessage());
        }
        return new PasswordPolicy(8, false);
    }

    public String planName(String tenantCode) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> tenant = restTemplate.getForObject(tenantServiceUrl + "/api/v1/tenants/{code}", Map.class, tenantCode);
            if (tenant != null && tenant.get("plan") instanceof Map<?, ?> plan && plan.get("name") != null) {
                return plan.get("name").toString();
            }
        } catch (Exception ignored) {
            // name is only used in the error message
        }
        return "current";
    }
}
