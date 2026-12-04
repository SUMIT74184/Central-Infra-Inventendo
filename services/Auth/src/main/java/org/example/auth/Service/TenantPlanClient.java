package org.example.auth.Service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

import org.springframework.web.client.HttpStatusCodeException;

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

    public record Organization(String orgCode, String tenantCode) {}

    /**
     * Creates an organisation and its first tenant in the tenant service. The tenant service decides
     * whether sign-ups are open (and, on self-hosted installs, which plan new organisations get).
     * Throws SecurityException with the tenant service's message when sign-ups are closed.
     */
    public Organization registerOrganization(String name, String contactEmail) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> res = restTemplate.postForObject(tenantServiceUrl + "/internal/organizations",
                    Map.of("name", name, "contactEmail", contactEmail), Map.class);
            if (res == null || res.get("orgCode") == null || res.get("tenantCode") == null) {
                throw new IllegalStateException("Tenant service returned no organization");
            }
            return new Organization(res.get("orgCode").toString(), res.get("tenantCode").toString());
        } catch (HttpStatusCodeException e) {
            String message = messageFrom(e.getResponseBodyAsString());
            if (e.getStatusCode().value() == 403) {
                throw new SecurityException(message != null ? message : "Sign-ups are closed");
            }
            throw new IllegalStateException("Could not create the organization: " + (message != null ? message : e.getStatusCode()));
        }
    }

    /**
     * The organisation a tenant belongs to, or null if there is no such tenant.
     * Throws if the tenant service cannot be reached (callers must not guess).
     */
    public String orgOf(String tenantCode) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> tenant = restTemplate.getForObject(tenantServiceUrl + "/api/v1/tenants/{code}", Map.class, tenantCode);
            return tenant != null && tenant.get("orgCode") != null ? tenant.get("orgCode").toString() : null;
        } catch (HttpStatusCodeException e) {
            if (e.getStatusCode().value() == 404) return null;
            throw new IllegalStateException("Could not check tenant " + tenantCode, e);
        }
    }

    /** Display name of a tenant, falling back to its code. Never throws. */
    public String tenantName(String tenantCode) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> tenant = restTemplate.getForObject(tenantServiceUrl + "/api/v1/tenants/{code}", Map.class, tenantCode);
            Object name = tenant != null ? tenant.get("tenantName") : null;
            return name != null ? name.toString() : tenantCode;
        } catch (Exception e) {
            return tenantCode;
        }
    }

    private static String messageFrom(String body) {
        if (body == null) return null;
        var m = java.util.regex.Pattern.compile("\"message\"\\s*:\\s*\"([^\"]*)\"").matcher(body);
        return m.find() ? m.group(1) : null;
    }
}
