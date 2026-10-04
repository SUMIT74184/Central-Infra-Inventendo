package com.app.apigateways.filter;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

@Component
public class JwtFilter implements GlobalFilter, Ordered {

    private static final Logger log = LoggerFactory.getLogger(JwtFilter.class);
    private final ObjectMapper objectMapper = new ObjectMapper();

    public static final String ATTR_TENANT_ID = "auth.tenantId";
    public static final String ATTR_ROLES = "auth.roles";

    @Override
    public int getOrder() {
        return -1; // Run early
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        String path = exchange.getRequest().getURI().getPath();

        // 1. Exclude public auth, oauth2, and registration endpoints
        if (path.startsWith("/api/auth/") ||
            path.startsWith("/oauth2/") ||
            path.startsWith("/login/oauth2/") ||
            path.equals("/api/v1/tenants/organization/register") ||
            path.equals("/api/v1/tenants/platform/public-settings") ||
            path.startsWith("/actuator/")) {
            return chain.filter(exchange);
        }

        // 2. Extract Authorization Header
        String authHeader = exchange.getRequest().getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
            return exchange.getResponse().setComplete();
        }

        String token = authHeader.substring(7);

        try {
            // 3. Decode JWT Payload
            String[] parts = token.split("\\.");
            if (parts.length < 2) {
                exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                return exchange.getResponse().setComplete();
            }

            String payloadJson = new String(Base64.getUrlDecoder().decode(parts[1]));
            JsonNode payload = objectMapper.readTree(payloadJson);

            // Extract claims
            String orgId = payload.has("orgId") ? payload.get("orgId").asText() : null;
            String jwtTenantId = payload.has("tenantId") ? payload.get("tenantId").asText() : null;
            String email = payload.has("sub") ? payload.get("sub").asText() : "";

            List<String> roles = new ArrayList<>();
            if (payload.has("roles")) {
                JsonNode rolesNode = payload.get("roles");
                if (rolesNode.isArray()) {
                    for (JsonNode r : rolesNode) {
                        roles.add(r.asText());
                    }
                }
            }

            log.info("Path: {}, orgId: {}, tenantId: {}, roles: {}", path, orgId, jwtTenantId, roles);

            // 4. Extract incoming Tenant Header (check both X-Tenant-Id and X-Tenant-Code)
            String incomingTenantId = exchange.getRequest().getHeaders().getFirst("X-Tenant-Id");
            if (incomingTenantId == null) {
                incomingTenantId = exchange.getRequest().getHeaders().getFirst("X-Tenant-Code");
            }

            // 5. Enforce Boundary Checks if tenant-contextual resource is accessed
            if (incomingTenantId != null && !incomingTenantId.isEmpty()) {
                if (roles.contains("SUPER_ADMIN")) {
                    // Super Admin can access anything
                } else if (roles.contains("TENANT_ADMIN")) {
                    // Tenant Admin (Org Admin) must access a tenant belonging to their orgId
                    if (orgId != null && !orgId.trim().isEmpty()) {
                        if (!incomingTenantId.startsWith(orgId + "-") && !incomingTenantId.equals(jwtTenantId)) {
                            log.warn("Boundary violation: TENANT_ADMIN with orgId {} tried to access tenant {}", orgId, incomingTenantId);
                            exchange.getResponse().setStatusCode(HttpStatus.FORBIDDEN);
                            return exchange.getResponse().setComplete();
                        }
                    } else {
                        // Fallback for legacy admin without orgId: must match exact assigned tenantId
                        if (jwtTenantId == null || !incomingTenantId.equals(jwtTenantId)) {
                            log.warn("Boundary violation: Legacy TENANT_ADMIN without orgId (tenantId: {}) tried to access tenant {}", jwtTenantId, incomingTenantId);
                            exchange.getResponse().setStatusCode(HttpStatus.FORBIDDEN);
                            return exchange.getResponse().setComplete();
                        }
                    }
                } else {
                    // STAFF / MANAGER must match their assigned tenantId exactly
                    if (jwtTenantId == null || !incomingTenantId.equals(jwtTenantId)) {
                        log.warn("Boundary violation: Staff/Manager with tenantId {} tried to access tenant {}", jwtTenantId, incomingTenantId);
                        exchange.getResponse().setStatusCode(HttpStatus.FORBIDDEN);
                        return exchange.getResponse().setComplete();
                    }
                }
            }

            // Expose the resolved identity to later filters (plan quota)
            String effectiveTenantId = incomingTenantId != null && !incomingTenantId.isEmpty() ? incomingTenantId : jwtTenantId;
            if (effectiveTenantId != null) {
                exchange.getAttributes().put(ATTR_TENANT_ID, effectiveTenantId);
            }
            exchange.getAttributes().put(ATTR_ROLES, roles);

            // 6. Inject validated user headers downstream
            ServerHttpRequest modifiedRequest = exchange.getRequest().mutate()
                    .header("X-Org-Id", orgId != null ? orgId : "")
                    .header("X-User-Roles", String.join(",", roles))
                    .header("X-User-Email", email)
                    .build();

            return chain.filter(exchange.mutate().request(modifiedRequest).build());

        } catch (Exception e) {
            log.error("Failed to parse JWT token: {}", e.getMessage());
            exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
            return exchange.getResponse().setComplete();
        }
    }
}
